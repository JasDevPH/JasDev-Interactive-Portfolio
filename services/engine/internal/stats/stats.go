// Package stats records page visits in Postgres and serves aggregated stats through a
// Redis cache-aside layer.
package stats

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

// DayCount is the number of visits on one UTC day.
type DayCount struct {
	Date  string `json:"date"`
	Count int64  `json:"count"`
}

// PathCount is the number of visits to one path.
type PathCount struct {
	Path  string `json:"path"`
	Count int64  `json:"count"`
}

// Visits is the GET /stats/visits response body.
type Visits struct {
	Total    int64       `json:"total"`
	Last24h  int64       `json:"last24h"`
	ByDay    []DayCount  `json:"byDay"`
	TopPaths []PathCount `json:"topPaths"`
}

// Store reads and writes visits. Redis failures never break reads (cache is skipped).
type Store struct {
	pool     *pgxpool.Pool
	rdb      *redis.Client
	ttl      time.Duration
	cacheKey string
	logger   *slog.Logger
}

// NewStore builds a Store. keyPrefix namespaces the Redis key (tests use a random prefix).
func NewStore(pool *pgxpool.Pool, rdb *redis.Client, ttl time.Duration, keyPrefix string, logger *slog.Logger) *Store {
	return &Store{pool: pool, rdb: rdb, ttl: ttl, cacheKey: keyPrefix + ":stats:visits", logger: logger}
}

// CacheKey exposes the Redis key (for tests and diagnostics).
func (s *Store) CacheKey() string { return s.cacheKey }

// RecordVisit stores one visit and drops the cached aggregate so the next read is fresh.
func (s *Store) RecordVisit(ctx context.Context, path string) error {
	if _, err := s.pool.Exec(ctx, `INSERT INTO visits (path) VALUES ($1)`, path); err != nil {
		return fmt.Errorf("insert visit: %w", err)
	}
	if err := s.rdb.Del(ctx, s.cacheKey).Err(); err != nil {
		s.logger.Warn("stats cache invalidation skipped", "err", err.Error())
	}
	return nil
}

// Visits returns aggregated stats and whether they came from the cache.
func (s *Store) Visits(ctx context.Context) (Visits, bool, error) {
	if raw, err := s.rdb.Get(ctx, s.cacheKey).Bytes(); err == nil {
		var v Visits
		if json.Unmarshal(raw, &v) == nil {
			return v, true, nil
		}
	} else if !errors.Is(err, redis.Nil) {
		s.logger.Warn("stats cache read skipped", "err", err.Error())
	}

	v, err := s.aggregate(ctx)
	if err != nil {
		return Visits{}, false, err
	}
	if raw, err := json.Marshal(v); err == nil {
		if err := s.rdb.Set(ctx, s.cacheKey, raw, s.ttl).Err(); err != nil {
			s.logger.Warn("stats cache write skipped", "err", err.Error())
		}
	}
	return v, false, nil
}

// aggregate runs all queries in one read-only snapshot so the numbers agree with each other.
func (s *Store) aggregate(ctx context.Context) (Visits, error) {
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return Visits{}, fmt.Errorf("begin: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var v Visits
	if err := tx.QueryRow(ctx, `
		SELECT count(*), count(*) FILTER (WHERE created_at > now() - interval '24 hours')
		FROM visits`).Scan(&v.Total, &v.Last24h); err != nil {
		return Visits{}, fmt.Errorf("totals: %w", err)
	}

	// Last 30 UTC days, zero-filled.
	rows, err := tx.Query(ctx, `
		SELECT to_char(d, 'YYYY-MM-DD'), count(v.id)
		FROM generate_series(
		       (now() AT TIME ZONE 'UTC')::date - 29,
		       (now() AT TIME ZONE 'UTC')::date,
		       interval '1 day') AS d
		LEFT JOIN visits v ON (v.created_at AT TIME ZONE 'UTC')::date = d::date
		GROUP BY d
		ORDER BY d`)
	if err != nil {
		return Visits{}, fmt.Errorf("by day: %w", err)
	}
	v.ByDay, err = pgx.CollectRows(rows, func(r pgx.CollectableRow) (DayCount, error) {
		var d DayCount
		return d, r.Scan(&d.Date, &d.Count)
	})
	if err != nil {
		return Visits{}, fmt.Errorf("by day scan: %w", err)
	}

	rows, err = tx.Query(ctx, `
		SELECT path, count(*)
		FROM visits
		WHERE created_at > now() - interval '30 days'
		GROUP BY path
		ORDER BY count(*) DESC, path ASC
		LIMIT 10`)
	if err != nil {
		return Visits{}, fmt.Errorf("top paths: %w", err)
	}
	v.TopPaths, err = pgx.CollectRows(rows, func(r pgx.CollectableRow) (PathCount, error) {
		var p PathCount
		return p, r.Scan(&p.Path, &p.Count)
	})
	if err != nil {
		return Visits{}, fmt.Errorf("top paths scan: %w", err)
	}
	return v, nil
}
