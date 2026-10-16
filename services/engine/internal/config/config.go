// Package config loads and validates the environment once at startup (fail fast).
package config

import (
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
)

// Config is the validated runtime configuration.
type Config struct {
	Port            int
	LogLevel        string
	DatabaseURL     string // runtime: DML-only app role
	RedisURL        string
	StatsCacheTTL   time.Duration
	HandlerTimeout  time.Duration
	ShutdownTimeout time.Duration
	CORSOrigins     []string // browser origins allowed to call the engine (the Lab)
	RateLimitMax    int      // per-IP requests per window (same defaults as the gateway)
	RateLimitWindow time.Duration
	TrustProxy      int // X-Forwarded-For hops to trust (1 on Railway)
	// Nightly cleanup: the UTC hour it runs and how many days of visits to keep.
	NightlyHourUTC     int
	VisitRetentionDays int
	// Error tracking: empty DSN = off. Railway provides the deployed commit as the release.
	SentryDSN     string
	SentryRelease string
}

// Load reads configuration from getenv (os.Getenv in production; a map in tests).
// Errors name the offending keys but never echo their values (they may be secrets).
func Load(getenv func(string) string) (Config, error) {
	var problems []string
	str := func(key, def string) string {
		if v := strings.TrimSpace(getenv(key)); v != "" {
			return v
		}
		return def
	}
	integer := func(key string, def, lo, hi int) int {
		raw := str(key, strconv.Itoa(def))
		v, err := strconv.Atoi(raw)
		if err != nil || v < lo || v > hi {
			problems = append(problems, fmt.Sprintf("%s: must be an integer from %d to %d", key, lo, hi))
			return def
		}
		return v
	}

	cfg := Config{
		Port:               integer("ENGINE_PORT", 8080, 1, 65535),
		LogLevel:           strings.ToLower(str("LOG_LEVEL", "info")),
		DatabaseURL:        str("DATABASE_URL", ""),
		RedisURL:           str("REDIS_URL", ""),
		StatsCacheTTL:      time.Duration(integer("STATS_CACHE_TTL_SECONDS", 30, 1, 3600)) * time.Second,
		HandlerTimeout:     10 * time.Second,
		ShutdownTimeout:    10 * time.Second,
		RateLimitMax:       integer("RATE_LIMIT_MAX", 120, 1, 100_000),
		RateLimitWindow:    time.Duration(integer("RATE_LIMIT_WINDOW_SECONDS", 60, 1, 86_400)) * time.Second,
		TrustProxy:         integer("TRUST_PROXY", 0, 0, 10),
		NightlyHourUTC:     integer("NIGHTLY_CLEANUP_HOUR_UTC", 18, 0, 23),
		VisitRetentionDays: integer("VISIT_RETENTION_DAYS", 90, 31, 3650),
		SentryDSN:          str("SENTRY_DSN", ""),
		SentryRelease:      str("RAILWAY_GIT_COMMIT_SHA", ""),
	}
	for _, o := range strings.Split(str("CORS_ORIGINS", ""), ",") {
		if o = strings.TrimRight(strings.TrimSpace(o), "/"); o != "" {
			if !strings.HasPrefix(o, "http://") && !strings.HasPrefix(o, "https://") {
				problems = append(problems, "CORS_ORIGINS: each origin must start with http:// or https://")
				break
			}
			cfg.CORSOrigins = append(cfg.CORSOrigins, o)
		}
	}

	if !strings.HasPrefix(cfg.DatabaseURL, "postgres://") && !strings.HasPrefix(cfg.DatabaseURL, "postgresql://") {
		problems = append(problems, "DATABASE_URL: must be a postgres:// URL")
	}
	if !strings.HasPrefix(cfg.RedisURL, "redis://") && !strings.HasPrefix(cfg.RedisURL, "rediss://") {
		problems = append(problems, "REDIS_URL: must be a redis:// or rediss:// URL")
	}
	switch cfg.LogLevel {
	case "debug", "info", "warn", "error":
	default:
		problems = append(problems, "LOG_LEVEL: must be one of debug, info, warn, error")
	}

	if len(problems) > 0 {
		return Config{}, errors.New("invalid environment configuration:\n  - " + strings.Join(problems, "\n  - "))
	}
	return cfg, nil
}
