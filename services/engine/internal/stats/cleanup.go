package stats

import (
	"context"
	"fmt"
	"log/slog"
	"strconv"
	"time"

	"github.com/redis/go-redis/v9"
)

// PurgeVisits deletes visits older than retentionDays (the stats read at most 30 days, plus
// the all-time total, which then covers the retention window) and drops the cached aggregate.
func (s *Store) PurgeVisits(ctx context.Context, retentionDays int) (int64, error) {
	tag, err := s.pool.Exec(ctx,
		`DELETE FROM visits WHERE created_at < now() - make_interval(days => $1::int)`, retentionDays)
	if err != nil {
		return 0, fmt.Errorf("purge visits: %w", err)
	}
	if err := s.rdb.Del(ctx, s.cacheKey).Err(); err != nil {
		s.logger.Warn("stats cache invalidation skipped", "err", err.Error())
	}
	return tag.RowsAffected(), nil
}

// Nightly runs PurgeVisits once per UTC day at or after HourUTC. Each replica checks every
// CheckEvery; the first to SET NX the day's Redis lock runs it, so it happens exactly once
// per day across replicas and restarts. A failed run releases the lock to retry.
type Nightly struct {
	Store         *Store
	RDB           *redis.Client
	Logger        *slog.Logger
	HourUTC       int
	RetentionDays int
	LockPrefix    string
	CheckEvery    time.Duration
	Now           func() time.Time
}

// Tick runs the cleanup if it is due; it reports whether this call ran it.
func (n *Nightly) Tick(ctx context.Context) bool {
	now := time.Now
	if n.Now != nil {
		now = n.Now
	}
	at := now().UTC()
	if at.Hour() < n.HourUTC {
		return false
	}
	lock := n.LockPrefix + ":" + at.Format(time.DateOnly)
	got, err := n.RDB.SetNX(ctx, lock, strconv.Itoa(at.Second()), 48*time.Hour).Result()
	if err != nil {
		n.Logger.Warn("nightly cleanup: redis unavailable (will retry)", "err", err.Error())
		return false
	}
	if !got {
		return false
	}
	deleted, err := n.Store.PurgeVisits(ctx, n.RetentionDays)
	if err != nil {
		n.Logger.Error("nightly cleanup failed (will retry)", "err", err.Error())
		n.RDB.Del(ctx, lock)
		return false
	}
	n.Logger.Info("nightly cleanup complete", "visits", deleted, "retentionDays", n.RetentionDays)
	return true
}

// Run ticks every CheckEvery until ctx is done.
func (n *Nightly) Run(ctx context.Context) {
	every := n.CheckEvery
	if every == 0 {
		every = 15 * time.Minute
	}
	t := time.NewTicker(every)
	defer t.Stop()
	for {
		n.Tick(ctx)
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
	}
}
