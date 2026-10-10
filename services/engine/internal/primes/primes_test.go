package primes

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestCountTable(t *testing.T) {
	tests := []struct {
		n, want int
	}{
		{-5, 0}, {0, 0}, {1, 0}, {2, 1}, {3, 2}, {10, 4}, {11, 5}, {100, 25}, {1000, 168},
	}
	for _, tc := range tests {
		if got := Count(tc.n); got != tc.want {
			t.Errorf("Count(%d) = %d, want %d", tc.n, got, tc.want)
		}
	}
}

// The shared fixture in packages/contracts is the cross-service source of truth.
func TestCountMatchesSharedFixture(t *testing.T) {
	path := filepath.Join("..", "..", "..", "..", "packages", "contracts", "fixtures", "primes.json")
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read fixture: %v", err)
	}
	var fx struct {
		Cases []struct {
			N     int `json:"n"`
			Count int `json:"count"`
		} `json:"cases"`
	}
	if err := json.Unmarshal(raw, &fx); err != nil {
		t.Fatalf("parse fixture: %v", err)
	}
	if len(fx.Cases) == 0 {
		t.Fatal("fixture has no cases")
	}
	for _, c := range fx.Cases {
		t.Run("", func(t *testing.T) {
			if got := Count(c.N); got != c.Count {
				t.Errorf("Count(%d) = %d, fixture says %d", c.N, got, c.Count)
			}
		})
	}
}

func BenchmarkCountMax(b *testing.B) {
	for b.Loop() {
		Count(MaxN)
	}
}
