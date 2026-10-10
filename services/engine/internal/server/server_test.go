package server

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"jasdev/engine/internal/stats"
)

type fakeStats struct {
	mu      sync.Mutex
	paths   []string
	failErr error
}

func (f *fakeStats) RecordVisit(_ context.Context, path string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.failErr != nil {
		return f.failErr
	}
	f.paths = append(f.paths, path)
	return nil
}

func (f *fakeStats) Visits(context.Context) (stats.Visits, bool, error) {
	if f.failErr != nil {
		return stats.Visits{}, false, f.failErr
	}
	return stats.Visits{Total: int64(len(f.paths)), ByDay: []stats.DayCount{}, TopPaths: []stats.PathCount{}}, false, nil
}

var ok = func(context.Context) error { return nil }

func newTestServer(fs *fakeStats) http.Handler {
	return New(Deps{
		Logger:    slog.New(slog.NewJSONHandler(io.Discard, nil)),
		Stats:     fs,
		PingDB:    ok,
		PingRedis: ok,
		Timeout:   5 * time.Second,
	})
}

func do(h http.Handler, method, target string, body string) *httptest.ResponseRecorder {
	var r io.Reader
	if body != "" {
		r = strings.NewReader(body)
	}
	req := httptest.NewRequest(method, target, r)
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func decode(t *testing.T, rec *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var m map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &m); err != nil {
		t.Fatalf("invalid JSON %q: %v", rec.Body.String(), err)
	}
	return m
}

func assertError(t *testing.T, rec *httptest.ResponseRecorder, status int, code string) {
	t.Helper()
	if rec.Code != status {
		t.Fatalf("status = %d, want %d (body %s)", rec.Code, status, rec.Body.String())
	}
	e, _ := decode(t, rec)["error"].(map[string]any)
	if e == nil || e["code"] != code || e["message"] == "" || e["requestId"] != rec.Header().Get("X-Request-Id") {
		t.Fatalf("bad error body: %s", rec.Body.String())
	}
	if len(e) != 3 {
		t.Fatalf("error body has extra fields: %v", e)
	}
}

func TestHealthAndStandardHeaders(t *testing.T) {
	rec := do(newTestServer(&fakeStats{}), "GET", "/health", "")
	if rec.Code != 200 || strings.TrimSpace(rec.Body.String()) != `{"service":"engine","status":"ok"}` {
		t.Fatalf("got %d %s", rec.Code, rec.Body.String())
	}
	h := rec.Header()
	if h.Get("X-Service") != "engine" || h.Get("X-Content-Type-Options") != "nosniff" {
		t.Errorf("missing standard headers: %v", h)
	}
	if !regexp.MustCompile(`^[0-9a-f-]{36}$`).MatchString(h.Get("X-Request-Id")) {
		t.Errorf("bad request id %q", h.Get("X-Request-Id"))
	}
	if !regexp.MustCompile(`^\d+\.\d{2}ms$`).MatchString(h.Get("X-Response-Time")) {
		t.Errorf("bad response time %q", h.Get("X-Response-Time"))
	}
}

func TestRequestIDEchoAndSanitising(t *testing.T) {
	h := newTestServer(&fakeStats{})
	tests := []struct {
		in   string
		echo bool
	}{
		{"trace-abc_123", true}, {"<script>", false}, {strings.Repeat("a", 200), false}, {"with space", false},
	}
	for _, tc := range tests {
		req := httptest.NewRequest("GET", "/health", nil)
		req.Header.Set("X-Request-Id", tc.in)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if got := rec.Header().Get("X-Request-Id"); (got == tc.in) != tc.echo {
			t.Errorf("in %q -> %q (echo=%v)", tc.in, got, tc.echo)
		}
	}
}

func TestReady(t *testing.T) {
	fail := func(context.Context) error { return errors.New("down") }
	slow := func(ctx context.Context) error { <-ctx.Done(); return ctx.Err() }
	tests := []struct {
		name       string
		db, redis  func(context.Context) error
		wantStatus int
		wantChecks map[string]any
	}{
		{"all ok", ok, ok, 200, map[string]any{"postgres": "ok", "redis": "ok"}},
		{"redis down", ok, fail, 503, map[string]any{"postgres": "ok", "redis": "fail"}},
		{"postgres down", fail, ok, 503, map[string]any{"postgres": "fail", "redis": "ok"}},
		{"postgres hangs (timeout)", slow, ok, 503, map[string]any{"postgres": "fail", "redis": "ok"}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			h := New(Deps{Logger: slog.New(slog.NewJSONHandler(io.Discard, nil)), Stats: &fakeStats{}, PingDB: tc.db, PingRedis: tc.redis})
			rec := do(h, "GET", "/ready", "")
			if rec.Code != tc.wantStatus {
				t.Fatalf("status %d, want %d", rec.Code, tc.wantStatus)
			}
			checks, _ := decode(t, rec)["checks"].(map[string]any)
			for k, v := range tc.wantChecks {
				if checks[k] != v {
					t.Errorf("checks = %v, want %v", checks, tc.wantChecks)
				}
			}
		})
	}
}

func TestBenchPrimesContract(t *testing.T) {
	h := newTestServer(&fakeStats{})
	tests := []struct{ n, count int }{{0, 0}, {10, 4}, {1000, 168}, {200000, 17984}}
	for _, tc := range tests {
		rec := do(h, "GET", "/bench/primes?n="+strconv.Itoa(tc.n), "")
		if rec.Code != 200 {
			t.Fatalf("n=%d: %d %s", tc.n, rec.Code, rec.Body.String())
		}
		m := decode(t, rec)
		if len(m) != 4 || m["service"] != "engine" || m["n"] != float64(tc.n) || m["count"] != float64(tc.count) {
			t.Errorf("n=%d: body %v", tc.n, m)
		}
		if d, _ := m["durationMs"].(float64); d < 0 {
			t.Errorf("negative duration %v", d)
		}
	}
}

// Same invalid inputs the gateway and catalog reject: identical behaviour across services.
func TestBenchPrimesRejectsInvalidInput(t *testing.T) {
	h := newTestServer(&fakeStats{})
	for _, qs := range []string{"n=200001", "n=-5", "n=10.5", "n=1e3", "n=abc", "", "n=1&n=2", "n=10&debug=1", "n=", "n=%2010", "n=%zz"} {
		t.Run(qs, func(t *testing.T) {
			assertError(t, do(h, "GET", "/bench/primes?"+qs, ""), 400, "VALIDATION_ERROR")
		})
	}
}

func TestBenchConcurrency(t *testing.T) {
	h := newTestServer(&fakeStats{})
	rec := do(h, "GET", "/bench/concurrency?workers=4&jobs=40", "")
	if rec.Code != 200 {
		t.Fatalf("%d %s", rec.Code, rec.Body.String())
	}
	m := decode(t, rec)
	if m["workers"] != float64(4) || m["jobs"] != float64(40) || m["service"] != "engine" {
		t.Errorf("body %v", m)
	}
	if tp, _ := m["throughputPerSec"].(float64); tp <= 0 {
		t.Errorf("throughput %v", m["throughputPerSec"])
	}
	for _, qs := range []string{"workers=0&jobs=1", "workers=65&jobs=1", "workers=1&jobs=0", "workers=1&jobs=10001", "workers=1", "jobs=1", "workers=1&jobs=1&x=1", "workers=a&jobs=1"} {
		assertError(t, do(h, "GET", "/bench/concurrency?"+qs, ""), 400, "VALIDATION_ERROR")
	}
}

func TestBenchConcurrencyTimeout(t *testing.T) {
	h := New(Deps{Logger: slog.New(slog.NewJSONHandler(io.Discard, nil)), Stats: &fakeStats{}, PingDB: ok, PingRedis: ok, Timeout: 30 * time.Millisecond})
	assertError(t, do(h, "GET", "/bench/concurrency?workers=1&jobs=10000", ""), 503, "SERVICE_UNAVAILABLE")
}

func TestRecordVisit(t *testing.T) {
	fs := &fakeStats{}
	h := newTestServer(fs)
	rec := do(h, "POST", "/stats/visit", `{"path":"/projects/synvora"}`)
	if rec.Code != 202 || rec.Body.Len() != 0 {
		t.Fatalf("%d %q", rec.Code, rec.Body.String())
	}
	if len(fs.paths) != 1 || fs.paths[0] != "/projects/synvora" {
		t.Fatalf("recorded %v", fs.paths)
	}

	tests := []struct {
		name, body string
		status     int
		code       string
	}{
		{"no leading slash", `{"path":"projects"}`, 400, "VALIDATION_ERROR"},
		{"query string", `{"path":"/p?x=1"}`, 400, "VALIDATION_ERROR"},
		{"script", `{"path":"/<script>"}`, 400, "VALIDATION_ERROR"},
		{"too long", `{"path":"/` + strings.Repeat("a", 200) + `"}`, 400, "VALIDATION_ERROR"},
		{"missing path", `{}`, 400, "VALIDATION_ERROR"},
		{"unknown field", `{"path":"/a","ua":"x"}`, 400, "VALIDATION_ERROR"},
		{"wrong type", `{"path":1}`, 400, "VALIDATION_ERROR"},
		{"malformed", `{"path":`, 400, "BAD_REQUEST"},
		{"trailing data", `{"path":"/a"}{"path":"/b"}`, 400, "BAD_REQUEST"},
		{"too large", `{"path":"/a","pad":"` + strings.Repeat("x", 20<<10) + `"}`, 413, "PAYLOAD_TOO_LARGE"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			assertError(t, do(h, "POST", "/stats/visit", tc.body), tc.status, tc.code)
		})
	}
	if len(fs.paths) != 1 {
		t.Errorf("invalid requests were recorded: %v", fs.paths)
	}
}

func TestStoreFailuresAre503WithoutLeakingDetails(t *testing.T) {
	h := newTestServer(&fakeStats{failErr: errors.New("pq: password authentication failed for user secret")})
	rec := do(h, "GET", "/stats/visits", "")
	assertError(t, rec, 503, "SERVICE_UNAVAILABLE")
	if strings.Contains(rec.Body.String(), "secret") {
		t.Fatal("internal error leaked")
	}
	assertError(t, do(h, "POST", "/stats/visit", `{"path":"/a"}`), 503, "SERVICE_UNAVAILABLE")
}

func TestUnknownRouteOrMethodIs404JSON(t *testing.T) {
	h := newTestServer(&fakeStats{})
	for _, tc := range []struct{ method, path string }{
		{"GET", "/nope"}, {"DELETE", "/stats/visits"}, {"POST", "/health"}, {"GET", "/stats/visit"},
	} {
		assertError(t, do(h, tc.method, tc.path, ""), 404, "NOT_FOUND")
	}
}

func TestPanicIsRecoveredAs500(t *testing.T) {
	h := New(Deps{Logger: slog.New(slog.NewJSONHandler(io.Discard, nil)), Stats: panicStats{}, PingDB: ok, PingRedis: ok})
	rec := do(h, "GET", "/stats/visits", "")
	assertError(t, rec, 500, "INTERNAL_ERROR")
	if strings.Contains(rec.Body.String(), "boom") {
		t.Fatal("panic value leaked")
	}
}

type panicStats struct{}

func (panicStats) RecordVisit(context.Context, string) error { panic("boom") }
func (panicStats) Visits(context.Context) (stats.Visits, bool, error) {
	panic("boom")
}

func TestCORS(t *testing.T) {
	h := New(Deps{
		Logger: slog.New(slog.NewJSONHandler(io.Discard, nil)), Stats: &fakeStats{},
		PingDB: ok, PingRedis: ok, CORSOrigins: []string{"http://localhost:3000"},
	})
	send := func(method, origin, reqMethod string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, "/bench/primes?n=10", nil)
		if origin != "" {
			req.Header.Set("Origin", origin)
		}
		if reqMethod != "" {
			req.Header.Set("Access-Control-Request-Method", reqMethod)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec
	}

	allowed := send("GET", "http://localhost:3000", "")
	if allowed.Header().Get("Access-Control-Allow-Origin") != "http://localhost:3000" {
		t.Errorf("allowed origin not echoed: %v", allowed.Header())
	}
	if !strings.Contains(allowed.Header().Get("Access-Control-Expose-Headers"), "X-Response-Time") {
		t.Errorf("timing header not exposed")
	}
	if allowed.Code != 200 {
		t.Errorf("status %d", allowed.Code)
	}

	pre := send("OPTIONS", "http://localhost:3000", "GET")
	if pre.Code != 204 || !strings.Contains(pre.Header().Get("Access-Control-Allow-Methods"), "GET") {
		t.Errorf("preflight: %d %v", pre.Code, pre.Header())
	}

	evil := send("GET", "https://evil.example", "")
	if evil.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Errorf("disallowed origin got CORS headers")
	}
	evilPre := send("OPTIONS", "https://evil.example", "GET")
	if evilPre.Header().Get("Access-Control-Allow-Methods") != "" || evilPre.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Errorf("disallowed preflight got CORS headers")
	}

	none := send("GET", "", "")
	if none.Code != 200 || none.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Errorf("no-origin request: %d %v", none.Code, none.Header())
	}
}
