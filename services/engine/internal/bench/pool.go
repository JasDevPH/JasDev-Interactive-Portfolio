// Package bench implements the goroutine worker-pool demo behind GET /bench/concurrency.
package bench

import (
	"context"
	"sync"
	"time"

	"jasdev/engine/internal/primes"
)

const (
	MaxWorkers = 64
	MaxJobs    = 10_000
	// Each job is one CPU-bound unit of work: counting primes up to JobSize.
	JobSize = 20_000
)

// Result of a worker-pool run.
type Result struct {
	Workers   int
	Jobs      int
	Completed int
	Duration  time.Duration
}

// Throughput is completed jobs per second.
func (r Result) Throughput() float64 {
	if r.Duration <= 0 {
		return 0
	}
	return float64(r.Completed) / r.Duration.Seconds()
}

// Run pushes `jobs` units of work through a pool of `workers` goroutines and waits for them.
// Cancelling ctx stops the producer and workers promptly; the error is ctx.Err().
func Run(ctx context.Context, workers, jobs int) (Result, error) {
	start := time.Now()
	queue := make(chan struct{})
	var (
		wg        sync.WaitGroup
		mu        sync.Mutex
		completed int
	)

	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			done := 0
			for range queue {
				_ = primes.Count(JobSize)
				done++
			}
			mu.Lock()
			completed += done
			mu.Unlock()
		}()
	}

	var err error
produce:
	for i := 0; i < jobs; i++ {
		select {
		case queue <- struct{}{}:
		case <-ctx.Done():
			err = ctx.Err()
			break produce
		}
	}
	close(queue)
	wg.Wait()

	return Result{Workers: workers, Jobs: jobs, Completed: completed, Duration: time.Since(start)}, err
}
