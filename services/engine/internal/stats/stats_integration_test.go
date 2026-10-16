package stats_test

// Integration tests against the compose Postgres/Redis. They are skipped unless DATABASE_URL,
// MIGRATOR_DATABASE_URL and REDIS_URL are set (make test-engine sets them).

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"io"
	"log/slog"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"

	"jasdev/engine/internal/dbmigrate"
	"jasdev/engine/internal/stats"
)

type env struct {
	app, migrator *pgxpool.Pool
	rdb           *redis.Client
	prefix        string // unique per test: visit paths and cache keys
	logger        *slog.Logger
}

func setup(t *testing.T) *env {
	t.Helper()
	appURL, migURL, redisURL := os.Getenv("DATABASE_URL"), os.Getenv("MIGRATOR_DATABASE_URL"), os.Getenv("REDIS_URL")
	if appURL == "" || migURL == "" || redisURL == "" {
		t.Skip("integration env not set (DATABASE_URL, MIGRATOR_DATABASE_URL, REDIS_URL)")
	}
	ctx := context.Background()
	if err := dbmigrate.Up(ctx, migURL); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	app, err := pgxpool.New(ctx, appURL)
	if err != nil {
		t.Fatal(err)
	}
	mig, err := pgxpool.New(ctx, migURL)
	if err != nil {
		t.Fatal(err)
	}
	opt, err := redis.ParseURL(redisURL)
	if err != nil {
		t.Fatal(err)
	}
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	e := &env{app: app, migrator: mig, rdb: redis.NewClient(opt), prefix: "it-" + hex.EncodeToString(b),
		logger: slog.New(slog.NewJSONHandler(io.Discard, nil))}
	t.Cleanup(func() {
		_, _ = e.app.Exec(ctx, `DELETE FROM visits WHERE path LIKE $1`, "/"+e.prefix+"%")
		_ = e.rdb.Del(ctx, e.prefix+":stats:visits").Err()
		e.app.Close()
		e.migrator.Close()
		_ = e.rdb.Close()
	})
	return e
}

func (e *env) store(rdb *redis.Client) *stats.Store {
	return stats.NewStore(e.app, rdb, 30*time.Second, e.prefix, e.logger)
}

func TestMigrationsAreIdempotentAndHistoryIsHidden(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	if err := dbmigrate.Up(ctx, os.Getenv("MIGRATOR_DATABASE_URL")); err != nil {
		t.Fatalf("second migrate run: %v", err)
	}

	var owner string
	if err := e.migrator.QueryRow(ctx,
		`SELECT tableowner FROM pg_tables WHERE schemaname='engine_meta' AND tablename='schema_migrations'`,
	).Scan(&owner); err != nil {
		t.Fatalf("history table not in engine_meta: %v", err)
	}

	tests := []struct {
		name, sql, wantErr string
	}{
		{"app cannot read migration history", `SELECT * FROM engine_meta.schema_migrations`, "permission denied for schema engine_meta"},
		{"app cannot drop visits", `DROP TABLE visits`, "must be owner"},
		{"app cannot alter visits", `ALTER TABLE visits ADD COLUMN x int`, "must be owner"},
		{"app cannot create tables", `CREATE TABLE engine_probe (id int)`, "permission denied for schema public"},
		{"path length is enforced by the database", `INSERT INTO visits (path) VALUES ('')`, "violates check constraint"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			_, err := e.app.Exec(ctx, tc.sql)
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("err = %v, want %q", err, tc.wantErr)
			}
		})
	}
}

func TestStatsAggregationCachingAndInvalidation(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	s := e.store(e.rdb)
	a, b := "/"+e.prefix+"/a", "/"+e.prefix+"/b"

	before, _, err := s.Visits(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range []string{a, a, a, b} {
		if err := s.RecordVisit(ctx, p); err != nil {
			t.Fatal(err)
		}
	}
	// A visit from 40 days ago counts in the total only (outside 24h, 30-day series and top paths).
	if _, err := e.app.Exec(ctx, `INSERT INTO visits (path, created_at) VALUES ($1, now() - interval '40 days')`, b); err != nil {
		t.Fatal(err)
	}
	_ = e.rdb.Del(ctx, s.CacheKey()).Err()

	after, hit, err := s.Visits(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if hit {
		t.Fatal("first read after invalidation should be a MISS")
	}
	if got := after.Total - before.Total; got != 5 {
		t.Errorf("total delta = %d, want 5", got)
	}
	if got := after.Last24h - before.Last24h; got != 4 {
		t.Errorf("last24h delta = %d, want 4", got)
	}
	if len(after.ByDay) != 30 {
		t.Fatalf("byDay has %d entries, want 30 (zero-filled)", len(after.ByDay))
	}
	today := time.Now().UTC().Format("2006-01-02")
	if last := after.ByDay[29]; last.Date != today {
		t.Errorf("last day = %s, want today %s", last.Date, today)
	}
	var sumBefore, sumAfter int64
	for i := range after.ByDay {
		sumAfter += after.ByDay[i].Count
		sumBefore += before.ByDay[i].Count
	}
	if sumAfter-sumBefore != 4 {
		t.Errorf("30-day series grew by %d, want 4", sumAfter-sumBefore)
	}
	counts := map[string]int64{}
	for _, p := range after.TopPaths {
		counts[p.Path] = p.Count
	}
	if counts[a] != 3 || counts[b] != 1 {
		t.Errorf("top paths %v: want %s=3, %s=1", after.TopPaths, a, b)
	}

	// Second read is served from Redis with a TTL...
	cached, hit, err := s.Visits(ctx)
	if err != nil || !hit || cached.Total != after.Total {
		t.Fatalf("second read: hit=%v total=%d err=%v", hit, cached.Total, err)
	}
	if ttl := e.rdb.TTL(ctx, s.CacheKey()).Val(); ttl <= 0 || ttl > 30*time.Second {
		t.Errorf("cache ttl = %v", ttl)
	}
	// ...and a new visit invalidates it.
	if err := s.RecordVisit(ctx, a); err != nil {
		t.Fatal(err)
	}
	fresh, hit, err := s.Visits(ctx)
	if err != nil || hit || fresh.Total != after.Total+1 {
		t.Fatalf("after new visit: hit=%v total=%d (want %d) err=%v", hit, fresh.Total, after.Total+1, err)
	}
}

func TestStatsWorkWhenRedisIsDown(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	down := redis.NewClient(&redis.Options{Addr: "127.0.0.1:1", DialTimeout: 200 * time.Millisecond, MaxRetries: -1})
	defer func() { _ = down.Close() }()
	s := e.store(down)

	if err := s.RecordVisit(ctx, "/"+e.prefix+"/down"); err != nil {
		t.Fatalf("record with redis down: %v", err)
	}
	v, hit, err := s.Visits(ctx)
	if err != nil || hit || v.Total < 1 {
		t.Fatalf("visits with redis down: hit=%v total=%d err=%v", hit, v.Total, err)
	}
}

func TestNightlyPurgesOldVisitsOncePerDay(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	oldPath, newPath := "/"+e.prefix+"-old", "/"+e.prefix+"-new"
	if _, err := e.app.Exec(ctx,
		`INSERT INTO visits (path, created_at) VALUES ($1, now() - interval '100 days'), ($2, now() - interval '5 days')`,
		oldPath, newPath); err != nil {
		t.Fatal(err)
	}
	lockPrefix := "lock:test:" + e.prefix
	t.Cleanup(func() { _ = e.rdb.Del(ctx, lockPrefix+":2026-10-16").Err() })

	at := func(ts string) func() time.Time {
		return func() time.Time { v, _ := time.Parse(time.RFC3339, ts); return v }
	}
	job := func(now func() time.Time) *stats.Nightly {
		return &stats.Nightly{Store: e.store(e.rdb), RDB: e.rdb, Logger: e.logger, HourUTC: 18,
			RetentionDays: 90, LockPrefix: lockPrefix, Now: now}
	}

	if job(at("2026-10-16T17:00:00Z")).Tick(ctx) {
		t.Fatal("ran before the configured hour")
	}
	if !job(at("2026-10-16T18:30:00Z")).Tick(ctx) {
		t.Fatal("did not run at the configured hour")
	}
	if job(at("2026-10-16T22:00:00Z")).Tick(ctx) {
		t.Fatal("ran twice on the same day")
	}

	count := func(path string) (n int) {
		_ = e.app.QueryRow(ctx, `SELECT count(*) FROM visits WHERE path = $1`, path).Scan(&n)
		return n
	}
	if count(oldPath) != 0 || count(newPath) != 1 {
		t.Fatalf("old=%d new=%d, want 0 and 1", count(oldPath), count(newPath))
	}
}
