// Command engine is the Go engine service.
//
//	engine            serve HTTP (default)
//	engine migrate    apply migrations as the migrator role (MIGRATOR_DATABASE_URL)
//	engine healthcheck GET /health on localhost (for the distroless image's HEALTHCHECK)
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"

	"jasdev/engine/internal/config"
	"jasdev/engine/internal/dbmigrate"
	"jasdev/engine/internal/httpx"
	"jasdev/engine/internal/observability"
	"jasdev/engine/internal/ratelimit"
	"jasdev/engine/internal/server"
	"jasdev/engine/internal/stats"
)

func main() {
	cmd := "serve"
	if len(os.Args) > 1 {
		cmd = os.Args[1]
	}
	var err error
	switch cmd {
	case "serve":
		err = serve()
	case "migrate":
		err = runMigrate()
	case "healthcheck":
		err = healthcheck()
	default:
		err = fmt.Errorf("unknown command %q (want serve, migrate or healthcheck)", cmd)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func newLogger(level string) *slog.Logger {
	var lv slog.Level
	_ = lv.UnmarshalText([]byte(level))
	return slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: lv})).
		With("service", "engine")
}

// OpenPool connects to Postgres with bounded pool size and statement timeout.
func OpenPool(ctx context.Context, url string) (*pgxpool.Pool, error) {
	pc, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, errors.New("DATABASE_URL: invalid")
	}
	pc.MaxConns = 10
	pc.ConnConfig.RuntimeParams["application_name"] = "engine"
	pc.ConnConfig.RuntimeParams["statement_timeout"] = "5000"
	return pgxpool.NewWithConfig(ctx, pc)
}

// OpenRedis connects with short timeouts so outages surface quickly.
func OpenRedis(url string) (*redis.Client, error) {
	opt, err := redis.ParseURL(url)
	if err != nil {
		return nil, errors.New("REDIS_URL: invalid")
	}
	opt.DialTimeout, opt.ReadTimeout, opt.WriteTimeout = 2*time.Second, time.Second, time.Second
	opt.MaxRetries = 1
	return redis.NewClient(opt), nil
}

func serve() error {
	cfg, err := config.Load(os.Getenv)
	if err != nil {
		return err
	}
	logger := newLogger(cfg.LogLevel)
	env := "production"
	if os.Getenv("RAILWAY_ENVIRONMENT_NAME") == "" {
		env = "development"
	}
	if on, err := observability.Init(cfg.SentryDSN, env, cfg.SentryRelease, nil); err != nil {
		logger.Warn("sentry init failed", "err", err.Error())
	} else if on {
		httpx.ErrorReporter = observability.Report
		defer observability.Flush()
		logger.Info("sentry error tracking on")
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	pool, err := OpenPool(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	rdb, err := OpenRedis(cfg.RedisURL)
	if err != nil {
		return err
	}
	defer func() { _ = rdb.Close() }()

	store := stats.NewStore(pool, rdb, cfg.StatsCacheTTL, "engine", logger)
	go (&stats.Nightly{
		Store:         store,
		RDB:           rdb,
		Logger:        logger,
		HourUTC:       cfg.NightlyHourUTC,
		RetentionDays: cfg.VisitRetentionDays,
		LockPrefix:    "lock:engine:nightly",
	}).Run(ctx)

	handler := server.New(server.Deps{
		Logger:      logger,
		Stats:       store,
		PingDB:      pool.Ping,
		PingRedis:   func(ctx context.Context) error { return rdb.Ping(ctx).Err() },
		Timeout:     cfg.HandlerTimeout,
		CORSOrigins: cfg.CORSOrigins,
		RateLimit: (&ratelimit.Limiter{
			RDB:        rdb,
			Prefix:     "rl:engine",
			Window:     cfg.RateLimitWindow,
			Max:        cfg.RateLimitMax,
			TrustProxy: cfg.TrustProxy,
			Logger:     logger,
		}).Middleware,
	})
	srv := &http.Server{
		Addr:              ":" + strconv.Itoa(cfg.Port),
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      cfg.HandlerTimeout + 5*time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    16 << 10,
	}

	errc := make(chan error, 1)
	go func() {
		logger.Info("engine listening", "port", cfg.Port)
		errc <- srv.ListenAndServe()
	}()

	select {
	case err := <-errc:
		return err
	case <-ctx.Done():
	}
	logger.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
	defer cancel()
	// Stop accepting connections and wait for in-flight requests; then the deferred
	// pool/redis closes run.
	if err := srv.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("graceful shutdown: %w", err)
	}
	logger.Info("shutdown complete")
	return nil
}

func runMigrate() error {
	url := os.Getenv("MIGRATOR_DATABASE_URL")
	if url == "" {
		return errors.New("MIGRATOR_DATABASE_URL is required")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	if err := dbmigrate.Up(ctx, url); err != nil {
		return err
	}
	fmt.Println("migrations applied")
	return nil
}

func healthcheck() error {
	port := os.Getenv("ENGINE_PORT")
	if port == "" {
		port = "8080"
	}
	client := &http.Client{Timeout: 2 * time.Second}
	res, err := client.Get("http://127.0.0.1:" + port + "/health")
	if err != nil {
		return err
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("health returned %d", res.StatusCode)
	}
	return nil
}
