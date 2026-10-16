package observability_test

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"github.com/getsentry/sentry-go"

	"jasdev/engine/internal/httpx"
	"jasdev/engine/internal/observability"
)

type memTransport struct {
	mu     sync.Mutex
	events []*sentry.Event
}

func (m *memTransport) Configure(sentry.ClientOptions)        {}
func (m *memTransport) Flush(time.Duration) bool              { return true }
func (m *memTransport) FlushWithContext(context.Context) bool { return true }
func (m *memTransport) Close()                                {}
func (m *memTransport) SendEvent(e *sentry.Event) {
	m.mu.Lock()
	m.events = append(m.events, e)
	m.mu.Unlock()
}
func (m *memTransport) all() []*sentry.Event { m.mu.Lock(); defer m.mu.Unlock(); return m.events }

func TestOffWithoutDSN(t *testing.T) {
	if on, err := observability.Init("", "test", "", nil); on || err != nil {
		t.Fatalf("on=%v err=%v", on, err)
	}
}

func TestPanicIsReportedWithRequestIDAndNoRequestData(t *testing.T) {
	tr := &memTransport{}
	on, err := observability.Init("https://public@o0.ingest.sentry.io/0", "test", "abc123", tr)
	if !on || err != nil {
		t.Fatalf("init: on=%v err=%v", on, err)
	}
	httpx.ErrorReporter = observability.Report
	t.Cleanup(func() { httpx.ErrorReporter = func(string, error) {} })

	quiet := slog.New(slog.NewTextHandler(io.Discard, nil))
	h := httpx.Middleware(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		panic("kaboom")
	}), quiet, time.Second)
	r := httptest.NewRequest(http.MethodGet, "/bench/primes", nil)
	r.Header.Set("X-Request-Id", "req-sentry-1")
	r.Header.Set("Authorization", "Bearer secret-token")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("status %d", rec.Code)
	}
	observability.Flush()

	events := tr.all()
	if len(events) != 1 {
		t.Fatalf("got %d events", len(events))
	}
	e := events[0]
	if e.Tags["requestId"] != "req-sentry-1" || e.Tags["service"] != "engine" || e.Release != "abc123" {
		t.Fatalf("tags %v release %q", e.Tags, e.Release)
	}
	if len(e.Exception) == 0 || e.Exception[len(e.Exception)-1].Value != "panic: kaboom" {
		t.Fatalf("exception %+v", e.Exception)
	}
	if e.Request != nil {
		t.Fatal("request data attached to the event")
	}
}
