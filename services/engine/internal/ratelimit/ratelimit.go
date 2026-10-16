// Package ratelimit is the per-IP limit: the gateway's sliding-window log, evaluated
// atomically in Redis, with the same RateLimit-* and Retry-After headers. It fails open:
// a Redis outage must not take the public endpoints down.
package ratelimit

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"

	"jasdev/engine/internal/httpx"
)

// slidingWindow uses the Redis server clock so every replica agrees on "now". Rejected
// requests are not recorded, so a blocked client recovers as the window slides.
// Returns {allowed (0|1), count in window, ms until the oldest entry expires}.
var slidingWindow = redis.NewScript(`
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local window = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
local count = redis.call('ZCARD', KEYS[1])
local allowed = 0
if count < limit then
  redis.call('ZADD', KEYS[1], now, now .. '-' .. ARGV[3])
  count = count + 1
  allowed = 1
end
redis.call('PEXPIRE', KEYS[1], window)
local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
local resetMs = window
if oldest[2] then resetMs = tonumber(oldest[2]) + window - now end
return { allowed, count, resetMs }
`)

// Limiter holds the bucket settings.
type Limiter struct {
	RDB        redis.Scripter
	Prefix     string
	Window     time.Duration
	Max        int
	TrustProxy int // X-Forwarded-For hops to trust (1 on Railway); 0 = socket address
	Logger     *slog.Logger
	// Timeout bounds the Redis call so a slow Redis cannot stall requests.
	Timeout time.Duration
}

// exempt: probes are polled constantly; preflights carry no work.
func exempt(r *http.Request) bool {
	return r.Method == http.MethodOptions || r.URL.Path == "/health" || r.URL.Path == "/ready"
}

// Middleware rejects a client over its limit with 429 RATE_LIMITED.
func (l *Limiter) Middleware(next http.Handler) http.Handler {
	timeout := l.Timeout
	if timeout == 0 {
		timeout = 500 * time.Millisecond
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if exempt(r) {
			next.ServeHTTP(w, r)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), timeout)
		defer cancel()
		key := l.Prefix + ":" + ClientIP(r, l.TrustProxy)
		res, err := slidingWindow.Run(ctx, l.RDB, []string{key},
			l.Window.Milliseconds(), l.Max, member()).Int64Slice()
		if err != nil || len(res) != 3 {
			l.Logger.Warn("rate limiter unavailable, allowing",
				"requestId", httpx.RequestID(r.Context()), "error", fmt.Sprint(err))
			next.ServeHTTP(w, r)
			return
		}

		allowed, count, resetMs := res[0] == 1, int(res[1]), res[2]
		reset := max(1, (resetMs+999)/1000)
		h := w.Header()
		h.Set("RateLimit-Limit", strconv.Itoa(l.Max))
		h.Set("RateLimit-Remaining", strconv.Itoa(max(0, l.Max-count)))
		h.Set("RateLimit-Reset", strconv.FormatInt(reset, 10))
		if allowed {
			next.ServeHTTP(w, r)
			return
		}
		h.Set("Retry-After", strconv.FormatInt(reset, 10))
		httpx.WriteError(w, r, httpx.CodeRateLimited, fmt.Sprintf("Too many requests, retry in %ds", reset))
	})
}

// ClientIP works like Express `trust proxy = N`: skip N trusted hops from the right of
// X-Forwarded-For. With N = 0 the header is ignored (anyone can spoof it).
func ClientIP(r *http.Request, trustProxy int) string {
	direct := r.RemoteAddr
	if host, _, err := net.SplitHostPort(direct); err == nil {
		direct = host
	}
	if trustProxy <= 0 {
		return direct
	}
	var hops []string
	for _, h := range strings.Split(r.Header.Get("X-Forwarded-For"), ",") {
		if h = strings.TrimSpace(h); h != "" {
			hops = append(hops, h)
		}
	}
	if len(hops) == 0 {
		return direct
	}
	return hops[max(0, len(hops)-trustProxy)]
}

func member() string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
