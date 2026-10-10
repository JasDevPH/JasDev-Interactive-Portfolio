package bench

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestRunCompletesEveryJob(t *testing.T) {
	tests := []struct{ workers, jobs int }{
		{1, 1}, {1, 10}, {4, 100}, {16, 7}, {64, 64}, {8, 1},
	}
	for _, tc := range tests {
		res, err := Run(context.Background(), tc.workers, tc.jobs)
		if err != nil {
			t.Fatalf("Run(%d,%d): %v", tc.workers, tc.jobs, err)
		}
		if res.Completed != tc.jobs || res.Jobs != tc.jobs || res.Workers != tc.workers {
			t.Errorf("Run(%d,%d) = %+v, want all %d jobs completed", tc.workers, tc.jobs, res, tc.jobs)
		}
		// Tiny runs can measure 0s on coarse clocks (Windows); only check measurable runs.
		if tc.jobs >= 10 && (res.Duration <= 0 || res.Throughput() <= 0) {
			t.Errorf("Run(%d,%d) has no duration/throughput: %+v", tc.workers, tc.jobs, res)
		}
	}
}

func TestRunStopsOnCancellation(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer cancel()
	start := time.Now()
	res, err := Run(ctx, 1, MaxJobs)
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("err = %v, want deadline exceeded", err)
	}
	if res.Completed >= MaxJobs {
		t.Errorf("completed all %d jobs despite cancellation", res.Completed)
	}
	// Workers finish their in-flight job and exit promptly (no goroutine leak, no long tail).
	if time.Since(start) > 2*time.Second {
		t.Errorf("cancellation took %v", time.Since(start))
	}
}

func TestThroughputZeroDuration(t *testing.T) {
	if got := (Result{Completed: 5}).Throughput(); got != 0 {
		t.Errorf("Throughput() = %v, want 0", got)
	}
}
