// Package server wires routes and handlers for the engine service.
package server

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"sync"
	"time"

	"jasdev/engine/internal/bench"
	"jasdev/engine/internal/httpx"
	"jasdev/engine/internal/primes"
	"jasdev/engine/internal/stats"
)

// StatsStore is the subset of stats.Store the handlers need (a fake in unit tests).
type StatsStore interface {
	RecordVisit(ctx context.Context, path string) error
	Visits(ctx context.Context) (stats.Visits, bool, error)
}

// Deps are the server's injected dependencies.
type Deps struct {
	Logger      *slog.Logger
	Stats       StatsStore
	PingDB      func(context.Context) error
	PingRedis   func(context.Context) error
	Timeout     time.Duration
	CORSOrigins []string
	// RateLimit wraps the routes (per-IP limit); nil = no limit (unit tests).
	RateLimit func(http.Handler) http.Handler
}

const (
	checkTimeout = time.Second
	maxVisitBody = 16 << 10
)

var (
	digits6   = regexp.MustCompile(`^\d{1,6}$`)
	digits5   = regexp.MustCompile(`^\d{1,5}$`)
	visitPath = regexp.MustCompile(`^/[A-Za-z0-9/_\-]*$`)
)

// New returns the fully wrapped HTTP handler.
func New(d Deps) http.Handler {
	if d.Timeout == 0 {
		d.Timeout = 10 * time.Second
	}
	mux := http.NewServeMux()
	s := &handlers{d}
	mux.HandleFunc("GET /health", s.health)
	mux.HandleFunc("GET /ready", s.ready)
	mux.HandleFunc("GET /bench/primes", s.benchPrimes)
	mux.HandleFunc("GET /bench/concurrency", s.benchConcurrency)
	mux.HandleFunc("POST /stats/visit", s.recordVisit)
	mux.HandleFunc("GET /stats/visits", s.visits)
	var routes http.Handler = httpx.JSONNotFound(mux)
	if d.RateLimit != nil {
		routes = d.RateLimit(routes) // inside Middleware: 429s get a request id and are logged
	}
	// CORS is outermost so preflights never hit routing and every response carries the headers.
	return httpx.CORS(httpx.Middleware(routes, d.Logger, d.Timeout), d.CORSOrigins)
}

type handlers struct{ Deps }

// strictQuery rejects unknown and repeated parameters, matching the zod contracts.
func strictQuery(r *http.Request, allowed ...string) (map[string]string, error) {
	values, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil {
		return nil, errors.New("query: malformed query string")
	}
	ok := map[string]bool{}
	for _, a := range allowed {
		ok[a] = true
	}
	out := map[string]string{}
	for k, v := range values {
		if !ok[k] {
			return nil, fmt.Errorf("query: unknown parameter '%s'", k)
		}
		if len(v) != 1 {
			return nil, fmt.Errorf("%s: must be given once", k)
		}
		out[k] = v[0]
	}
	return out, nil
}

func boundedInt(raw string, re *regexp.Regexp, lo, hi int) (int, bool) {
	if !re.MatchString(raw) {
		return 0, false
	}
	n, err := strconv.Atoi(raw)
	return n, err == nil && n >= lo && n <= hi
}

func round3(ms float64) float64 { return math.Round(ms*1000) / 1000 }

func (s *handlers) health(w http.ResponseWriter, _ *http.Request) {
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok", "service": "engine"})
}

func (s *handlers) ready(w http.ResponseWriter, r *http.Request) {
	check := func(ping func(context.Context) error) string {
		ctx, cancel := context.WithTimeout(r.Context(), checkTimeout)
		defer cancel()
		if ping == nil || ping(ctx) != nil {
			return "fail"
		}
		return "ok"
	}
	var pg, rd string
	var wg sync.WaitGroup
	wg.Add(2)
	go func() { defer wg.Done(); pg = check(s.PingDB) }()
	go func() { defer wg.Done(); rd = check(s.PingRedis) }()
	wg.Wait()

	status, code := "ok", http.StatusOK
	if pg != "ok" || rd != "ok" {
		status, code = "unavailable", http.StatusServiceUnavailable
	}
	httpx.WriteJSON(w, code, map[string]any{
		"status": status, "service": "engine", "checks": map[string]string{"postgres": pg, "redis": rd},
	})
}

func (s *handlers) benchPrimes(w http.ResponseWriter, r *http.Request) {
	q, err := strictQuery(r, "n")
	if err != nil {
		httpx.WriteError(w, r, httpx.CodeValidation, err.Error())
		return
	}
	n, ok := boundedInt(q["n"], digits6, 0, primes.MaxN)
	if !ok {
		httpx.WriteError(w, r, httpx.CodeValidation, fmt.Sprintf("n: must be an integer from 0 to %d", primes.MaxN))
		return
	}
	start := time.Now()
	count := primes.Count(n)
	ms := float64(time.Since(start).Nanoseconds()) / 1e6
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"service": "engine", "n": n, "count": count, "durationMs": round3(ms),
	})
}

func (s *handlers) benchConcurrency(w http.ResponseWriter, r *http.Request) {
	q, err := strictQuery(r, "workers", "jobs")
	if err != nil {
		httpx.WriteError(w, r, httpx.CodeValidation, err.Error())
		return
	}
	workers, ok := boundedInt(q["workers"], digits5, 1, bench.MaxWorkers)
	if !ok {
		httpx.WriteError(w, r, httpx.CodeValidation, fmt.Sprintf("workers: must be an integer from 1 to %d", bench.MaxWorkers))
		return
	}
	jobs, ok := boundedInt(q["jobs"], digits5, 1, bench.MaxJobs)
	if !ok {
		httpx.WriteError(w, r, httpx.CodeValidation, fmt.Sprintf("jobs: must be an integer from 1 to %d", bench.MaxJobs))
		return
	}
	res, err := bench.Run(r.Context(), workers, jobs)
	if err != nil {
		httpx.WriteError(w, r, httpx.CodeUnavailable, "benchmark exceeded the time limit")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"service":          "engine",
		"workers":          res.Workers,
		"jobs":             res.Jobs,
		"durationMs":       round3(float64(res.Duration.Nanoseconds()) / 1e6),
		"throughputPerSec": math.Round(res.Throughput()*100) / 100,
	})
}

func (s *handlers) recordVisit(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxVisitBody)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	var body struct {
		Path *string `json:"path"`
	}
	if err := dec.Decode(&body); err != nil {
		var tooBig *http.MaxBytesError
		switch {
		case errors.As(err, &tooBig):
			httpx.WriteError(w, r, httpx.CodeTooLarge, "Request body too large")
		case errors.Is(err, io.EOF):
			httpx.WriteError(w, r, httpx.CodeValidation, "body: required")
		default:
			var syn *json.SyntaxError
			if errors.As(err, &syn) || errors.Is(err, io.ErrUnexpectedEOF) {
				httpx.WriteError(w, r, httpx.CodeBadRequest, "Malformed JSON body")
				return
			}
			httpx.WriteError(w, r, httpx.CodeValidation, "body: "+err.Error())
		}
		return
	}
	if dec.More() {
		httpx.WriteError(w, r, httpx.CodeBadRequest, "Malformed JSON body")
		return
	}
	if body.Path == nil || len(*body.Path) > 200 || !visitPath.MatchString(*body.Path) {
		httpx.WriteError(w, r, httpx.CodeValidation, "path: must be a URL path like /projects (max 200 chars)")
		return
	}
	if err := s.Stats.RecordVisit(r.Context(), *body.Path); err != nil {
		s.Logger.Error("record visit failed", "requestId", httpx.RequestID(r.Context()), "err", err.Error())
		httpx.Report(r, err)
		httpx.WriteError(w, r, httpx.CodeUnavailable, "Could not record visit")
		return
	}
	w.WriteHeader(http.StatusAccepted)
}

func (s *handlers) visits(w http.ResponseWriter, r *http.Request) {
	if _, err := strictQuery(r); err != nil {
		httpx.WriteError(w, r, httpx.CodeValidation, err.Error())
		return
	}
	v, hit, err := s.Stats.Visits(r.Context())
	if err != nil {
		s.Logger.Error("visit stats failed", "requestId", httpx.RequestID(r.Context()), "err", err.Error())
		httpx.Report(r, err)
		httpx.WriteError(w, r, httpx.CodeUnavailable, "Stats temporarily unavailable")
		return
	}
	if hit {
		w.Header().Set("X-Cache", "HIT")
	} else {
		w.Header().Set("X-Cache", "MISS")
	}
	httpx.WriteJSON(w, http.StatusOK, v)
}
