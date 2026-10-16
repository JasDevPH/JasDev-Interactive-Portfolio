package ratelimit_test

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strconv"
	"testing"
	"time"

	"github.com/redis/go-redis/v9"

	"jasdev/engine/internal/httpx"
	"jasdev/engine/internal/ratelimit"
)

var quiet = slog.New(slog.NewTextHandler(io.Discard, nil))

func ok() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
}

func TestClientIP(t *testing.T) {
	cases := []struct {
		xff      string
		hops     int
		expected string
	}{
		{"", 1, "10.0.0.2"},                                    // no header: socket address
		{"198.51.100.7", 0, "10.0.0.2"},                        // proxy not trusted: ignored
		{"198.51.100.7", 1, "198.51.100.7"},                    // Railway: one hop
		{"6.6.6.6, 198.51.100.7", 1, "198.51.100.7"},           // spoofed left entry skipped
		{"6.6.6.6, 198.51.100.7, 10.1.1.1", 2, "198.51.100.7"}, // two trusted hops
		{"198.51.100.7", 3, "198.51.100.7"},                    // fewer hops than trusted
	}
	for _, c := range cases {
		r := httptest.NewRequest(http.MethodGet, "/bench/primes", nil)
		r.RemoteAddr = "10.0.0.2:5555"
		if c.xff != "" {
			r.Header.Set("X-Forwarded-For", c.xff)
		}
		if got := ratelimit.ClientIP(r, c.hops); got != c.expected {
			t.Errorf("ClientIP(%q, %d) = %q, want %q", c.xff, c.hops, got, c.expected)
		}
	}
}

func TestFailsOpenWhenRedisIsDown(t *testing.T) {
	rdb := redis.NewClient(&redis.Options{Addr: "127.0.0.1:1", DialTimeout: 200 * time.Millisecond})
	defer rdb.Close()
	l := &ratelimit.Limiter{RDB: rdb, Prefix: "x", Window: time.Minute, Max: 1, Logger: quiet}
	rec := httptest.NewRecorder()
	l.Middleware(ok()).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/bench/primes", nil))
	if rec.Code != http.StatusOK || rec.Header().Get("RateLimit-Limit") != "" {
		t.Fatalf("want pass-through without headers, got %d %v", rec.Code, rec.Header())
	}
}

// Against the compose Redis; skipped unless REDIS_URL is set (make test-engine sets it).
func TestLimitsPerIPWithHeaders(t *testing.T) {
	url := os.Getenv("REDIS_URL")
	if url == "" {
		t.Skip("REDIS_URL not set")
	}
	opt, err := redis.ParseURL(url)
	if err != nil {
		t.Fatal(err)
	}
	rdb := redis.NewClient(opt)
	defer rdb.Close()
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	prefix := "rl:engine-test:" + hex.EncodeToString(b)
	t.Cleanup(func() {
		keys, _ := rdb.Keys(t.Context(), prefix+":*").Result()
		if len(keys) > 0 {
			rdb.Del(t.Context(), keys...)
		}
	})

	const limit = 3
	l := &ratelimit.Limiter{RDB: rdb, Prefix: prefix, Window: time.Minute, Max: limit, TrustProxy: 1, Logger: quiet}
	h := httpx.Middleware(l.Middleware(ok()), quiet, time.Second)
	get := func(path, ip string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodGet, path, nil)
		r.Header.Set("X-Forwarded-For", ip)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, r)
		return rec
	}

	for i := range limit {
		rec := get("/bench/primes", "198.51.100.7")
		if rec.Code != http.StatusOK {
			t.Fatalf("request %d: status %d", i+1, rec.Code)
		}
		if got := rec.Header().Get("RateLimit-Remaining"); got != strconv.Itoa(limit-1-i) {
			t.Fatalf("request %d: remaining %q", i+1, got)
		}
	}
	blocked := get("/stats/visits", "198.51.100.7")
	if blocked.Code != http.StatusTooManyRequests {
		t.Fatalf("over the limit: status %d", blocked.Code)
	}
	var body struct {
		Error struct{ Code, RequestID string } `json:"error"`
	}
	if err := json.Unmarshal(blocked.Body.Bytes(), &body); err != nil || body.Error.Code != "RATE_LIMITED" {
		t.Fatalf("body %s", blocked.Body.String())
	}
	if ra, _ := strconv.Atoi(blocked.Header().Get("Retry-After")); ra < 1 || ra > 60 {
		t.Fatalf("Retry-After %q", blocked.Header().Get("Retry-After"))
	}
	if blocked.Header().Get("X-Request-Id") == "" {
		t.Fatal("429 without X-Request-Id")
	}

	// Another visitor has their own bucket; probes are never limited.
	if rec := get("/bench/primes", "203.0.113.9"); rec.Code != http.StatusOK {
		t.Fatalf("other IP: status %d", rec.Code)
	}
	for range limit + 2 {
		if rec := get("/ready", "198.51.100.7"); rec.Code != http.StatusOK {
			t.Fatalf("/ready limited: %d", rec.Code)
		}
	}
}
