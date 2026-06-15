package metrics

// Snapshot represents a point-in-time view of all metrics.
// This struct is serialized to JSON and sent via SSE to the frontend.
type Snapshot struct {
	// TimestampMs is the Unix timestamp in milliseconds when this snapshot was taken.
	TimestampMs int64 `json:"timestampMs"`
	// ActiveVUsers is the current number of active virtual users.
	ActiveVUsers int32 `json:"activeVUsers"`
	// RPS is the requests per second in the current measurement window.
	RPS float64 `json:"rps"`
	// ErrorRate is the fraction of requests that failed (0.0 to 1.0).
	ErrorRate float64 `json:"errorRate"`
	// P50Ms is the 50th percentile latency in milliseconds.
	P50Ms float64 `json:"p50Ms"`
	// P75Ms is the 75th percentile latency in milliseconds.
	P75Ms float64 `json:"p75Ms"`
	// P90Ms is the 90th percentile latency in milliseconds.
	P90Ms float64 `json:"p90Ms"`
	// P95Ms is the 95th percentile latency in milliseconds.
	P95Ms float64 `json:"p95Ms"`
	// P99Ms is the 99th percentile latency in milliseconds.
	P99Ms float64 `json:"p99Ms"`
	// P999Ms is the 99.9th percentile latency in milliseconds.
	P999Ms float64 `json:"p999Ms"`
	// TotalRequests is the total number of requests sent since test start.
	TotalRequests int64 `json:"totalRequests"`
	// TotalErrors is the total number of failed requests since test start.
	TotalErrors int64 `json:"totalErrors"`
	// TotalBytesReceived is the total response data received in bytes.
	TotalBytesReceived int64 `json:"totalBytesReceived"`
}
