package executor

import (
	"context"
	"sync"

	"github.com/loop-ramp/loop-ramp/engine/internal/metrics"
)

// WorkerFunc is the function signature for work executed by each virtual user iteration.
// It receives the context (for cancellation) and the metrics collector (for recording results).
// Implementations should:
// 1. Execute one iteration of the test scenario (one or more HTTP requests)
// 2. Record results via the collector
// 3. Return promptly when context is cancelled
type WorkerFunc func(ctx context.Context, collector *metrics.Collector)

// RequestContext holds reusable state for a single HTTP request execution.
// It is pooled via sync.Pool to minimize GC pressure at high request rates.
type RequestContext struct {
	// Headers to send with the request
	Headers map[string]string
	// Body buffer for request body
	Body []byte
	// ResponseBody buffer for reading response
	ResponseBody []byte
	// Variables extracted from previous responses
	Variables map[string]string
}

// requestContextPool provides object reuse for RequestContext instances.
// This prevents allocation of new RequestContext objects on every request,
// which would create significant GC pressure at 10,000+ RPS.
var requestContextPool = sync.Pool{
	New: func() interface{} {
		return &RequestContext{
			Headers:      make(map[string]string, 8),
			Body:         make([]byte, 0, 4096),
			ResponseBody: make([]byte, 0, 16384),
			Variables:    make(map[string]string, 8),
		}
	},
}

// AcquireRequestContext retrieves a RequestContext from the pool.
// The caller MUST call ReleaseRequestContext when done.
func AcquireRequestContext() *RequestContext {
	rc := requestContextPool.Get().(*RequestContext)
	return rc
}

// ReleaseRequestContext returns a RequestContext to the pool after clearing sensitive data.
// This is critical for security — we must not leak data between virtual users.
func ReleaseRequestContext(rc *RequestContext) {
	// Clear all headers (may contain auth tokens)
	for k := range rc.Headers {
		delete(rc.Headers, k)
	}
	// Clear body (may contain credentials)
	rc.Body = rc.Body[:0]
	// Clear response body
	rc.ResponseBody = rc.ResponseBody[:0]
	// Clear variables (may contain session tokens)
	for k := range rc.Variables {
		delete(rc.Variables, k)
	}
	requestContextPool.Put(rc)
}
