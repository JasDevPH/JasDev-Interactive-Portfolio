// Package observability wires error tracking (Sentry free tier). Off unless SENTRY_DSN is
// set: errors only (no tracing), no default PII, request data never attached.
package observability

import (
	"errors"
	"time"

	"github.com/getsentry/sentry-go"
)

// Init starts the Sentry client; it reports whether error tracking is on.
func Init(dsn, environment, release string, transport sentry.Transport) (bool, error) {
	if dsn == "" {
		return false, nil
	}
	// No DataCollection and no (deprecated) SendDefaultPII: the SDK's legacy no-PII defaults.
	err := sentry.Init(sentry.ClientOptions{
		Dsn:              dsn,
		Environment:      environment,
		Release:          release,
		EnableTracing:    false,
		AttachStacktrace: true,
		Transport:        transport, // nil = the default HTTP transport; tests pass a fake
		BeforeSend: func(event *sentry.Event, _ *sentry.EventHint) *sentry.Event {
			event.Request = nil // never ship headers or cookies
			return event
		},
	})
	if err != nil {
		return false, err
	}
	sentry.ConfigureScope(func(s *sentry.Scope) { s.SetTag("service", "engine") })
	return true, nil
}

// Report sends an unexpected error with its request id (a no-op when Sentry is off).
func Report(requestID string, err error) {
	if err == nil {
		err = errors.New("unknown error")
	}
	sentry.WithScope(func(s *sentry.Scope) {
		s.SetTag("requestId", requestID)
		sentry.CaptureException(err)
	})
}

// Flush waits for queued events before exit.
func Flush() { sentry.Flush(2 * time.Second) }
