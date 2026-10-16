// Package httpx holds the HTTP plumbing shared by every handler: the standard error shape,
// request ids, timing headers, panic recovery, per-request timeouts and access logs.
package httpx

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"regexp"
	"time"
)

// Error codes and their HTTP status, mirroring ERROR_STATUS in packages/contracts.
const (
	CodeValidation  = "VALIDATION_ERROR"
	CodeBadRequest  = "BAD_REQUEST"
	CodeNotFound    = "NOT_FOUND"
	CodeTooLarge    = "PAYLOAD_TOO_LARGE"
	CodeRateLimited = "RATE_LIMITED"
	CodeInternal    = "INTERNAL_ERROR"
	CodeUnavailable = "SERVICE_UNAVAILABLE"
)

var statusFor = map[string]int{
	CodeValidation:  http.StatusBadRequest,
	CodeBadRequest:  http.StatusBadRequest,
	CodeNotFound:    http.StatusNotFound,
	CodeRateLimited: http.StatusTooManyRequests,
	CodeTooLarge:    http.StatusRequestEntityTooLarge,
	CodeInternal:    http.StatusInternalServerError,
	CodeUnavailable: http.StatusServiceUnavailable,
}

type ctxKey struct{}

var safeRequestID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,128}$`)

// RequestID returns the id assigned to the request by the middleware.
func RequestID(ctx context.Context) string {
	if id, ok := ctx.Value(ctxKey{}).(string); ok {
		return id
	}
	return "unknown"
}

// WriteJSON writes v as a JSON response.
func WriteJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// WriteError writes the standard {"error":{code,message,requestId}} body.
func WriteError(w http.ResponseWriter, r *http.Request, code, message string) {
	status, ok := statusFor[code]
	if !ok {
		status = http.StatusInternalServerError
	}
	WriteJSON(w, status, map[string]any{
		"error": map[string]string{"code": code, "message": message, "requestId": RequestID(r.Context())},
	})
}

func newRequestID() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return fmt.Sprintf("%s-%s-%s-%s-%s",
		hex.EncodeToString(b[0:4]), hex.EncodeToString(b[4:6]), hex.EncodeToString(b[6:8]),
		hex.EncodeToString(b[8:10]), hex.EncodeToString(b[10:16]))
}

// statusRecorder captures the status code and sets X-Response-Time just before headers flush.
type statusRecorder struct {
	http.ResponseWriter
	status  int
	start   time.Time
	written bool
}

func (s *statusRecorder) WriteHeader(code int) {
	if s.written {
		return
	}
	s.written = true
	s.status = code
	ms := float64(time.Since(s.start).Microseconds()) / 1000
	s.Header().Set("X-Response-Time", fmt.Sprintf("%.2fms", ms))
	s.ResponseWriter.WriteHeader(code)
}

func (s *statusRecorder) Write(b []byte) (int, error) {
	if !s.written {
		s.WriteHeader(http.StatusOK)
	}
	return s.ResponseWriter.Write(b)
}

// ErrorReporter receives unexpected errors (panics, failed dependencies) for error tracking.
// main sets it when Sentry is on; the default discards them.
var ErrorReporter = func(requestID string, err error) {}

// Report forwards an unexpected error for this request to ErrorReporter.
func Report(r *http.Request, err error) { ErrorReporter(RequestID(r.Context()), err) }

// Middleware wraps a handler with request id, timing, standard headers, a per-request
// timeout, panic recovery and a JSON access log.
func Middleware(next http.Handler, logger *slog.Logger, timeout time.Duration) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := r.Header.Get("X-Request-Id")
		if !safeRequestID.MatchString(id) {
			id = newRequestID()
		}
		ctx, cancel := context.WithTimeout(context.WithValue(r.Context(), ctxKey{}, id), timeout)
		defer cancel()
		r = r.WithContext(ctx)

		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK, start: time.Now()}
		h := rec.Header()
		h.Set("X-Request-Id", id)
		h.Set("X-Service", "engine")
		h.Set("X-Content-Type-Options", "nosniff")

		defer func() {
			if p := recover(); p != nil {
				logger.Error("panic recovered", "requestId", id, "panic", fmt.Sprint(p))
				ErrorReporter(id, fmt.Errorf("panic: %v", p))
				if !rec.written {
					WriteError(rec, r, CodeInternal, "Internal server error")
				}
			}
			if r.URL.Path != "/health" {
				logger.Info("request",
					"requestId", id, "method", r.Method, "path", r.URL.Path,
					"status", rec.status, "durationMs", time.Since(rec.start).Milliseconds())
			}
		}()
		next.ServeHTTP(rec, r)
	})
}

// JSONNotFound replaces ServeMux's plain-text 404/405 responses with the standard JSON 404,
// matching the gateway and catalog (unknown route or method => NOT_FOUND).
func JSONNotFound(mux *http.ServeMux) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, pattern := mux.Handler(r); pattern == "" {
			WriteError(w, r, CodeNotFound, fmt.Sprintf("Route %s %s not found", r.Method, r.URL.Path))
			return
		}
		mux.ServeHTTP(w, r)
	})
}

// CORS allows the listed browser origins (the web Lab) to call the engine directly.
// Disallowed origins get no CORS headers, so browsers block the response. Preflights from
// allowed origins are answered here (204) without reaching the routes.
func CORS(next http.Handler, allowedOrigins []string) http.Handler {
	allowed := map[string]bool{}
	for _, o := range allowedOrigins {
		allowed[o] = true
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		ok := origin != "" && allowed[origin]
		if origin != "" {
			w.Header().Add("Vary", "Origin")
		}
		if ok {
			h := w.Header()
			h.Set("Access-Control-Allow-Origin", origin)
			h.Set("Access-Control-Expose-Headers", "X-Request-Id, X-Response-Time, X-Service, X-Cache")
		}
		if r.Method == http.MethodOptions && r.Header.Get("Access-Control-Request-Method") != "" {
			if ok {
				h := w.Header()
				h.Set("Access-Control-Allow-Methods", "GET, POST")
				h.Set("Access-Control-Allow-Headers", "Content-Type, X-Request-Id")
				h.Set("Access-Control-Max-Age", "600")
			}
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
