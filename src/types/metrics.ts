/**
 * Real-time metrics snapshot emitted by the Go engine via SSE.
 * One snapshot per second during an active test run.
 */
export interface MetricsSnapshot {
  /** Unix timestamp in milliseconds */
  timestampMs: number;
  /** Currently active virtual users */
  activeVUsers: number;
  /** Requests per second in the last 1-second window */
  rps: number;
  /** Error rate as a fraction (0.0 to 1.0) */
  errorRate: number;
  /** 50th percentile latency in milliseconds */
  p50Ms: number;
  /** 75th percentile latency in milliseconds */
  p75Ms: number;
  /** 90th percentile latency in milliseconds */
  p90Ms: number;
  /** 95th percentile latency in milliseconds */
  p95Ms: number;
  /** 99th percentile latency in milliseconds */
  p99Ms: number;
  /** 99.9th percentile latency in milliseconds */
  p999Ms: number;
  /** Total requests sent since test start */
  totalRequests: number;
  /** Total errors since test start */
  totalErrors: number;
  /** Total bytes received since test start */
  totalBytesReceived: number;
}

/**
 * Individual request result for the live request log.
 */
export interface RequestLogEntry {
  /** Unique request identifier */
  id: string;
  /** Unix timestamp in milliseconds */
  timestampMs: number;
  /** HTTP method */
  method: string;
  /** Request URL path */
  path: string;
  /** HTTP status code */
  statusCode: number;
  /** Response latency in milliseconds */
  latencyMs: number;
  /** Response body size in bytes */
  responseBytes: number;
  /** Error message if request failed */
  error?: string;
  /** Whether all assertions passed */
  assertionsPassed: boolean;
}

/**
 * Aggregated summary of a completed test run.
 */
export interface TestRunSummary {
  /** Unique run identifier */
  runId: string;
  /** Associated test plan ID */
  planId: string;
  /** Test plan name */
  planName: string;
  /** Run status */
  status: "running" | "completed" | "aborted" | "failed";
  /** Unix timestamp when run started */
  startedAt: number;
  /** Unix timestamp when run completed (null if still running) */
  completedAt: number | null;
  /** Total duration in milliseconds */
  durationMs: number;
  /** Target VUser count */
  targetVUsers: number;
  /** Peak actual VUser count achieved */
  peakVUsers: number;
  /** Total requests sent */
  totalRequests: number;
  /** Total errors */
  totalErrors: number;
  /** Overall error rate */
  errorRate: number;
  /** Average RPS over the entire run */
  avgRps: number;
  /** Peak RPS achieved */
  peakRps: number;
  /** Latency percentiles in milliseconds */
  latency: {
    p50: number;
    p75: number;
    p90: number;
    p95: number;
    p99: number;
    p999: number;
    min: number;
    max: number;
    avg: number;
  };
  /** Total data transferred */
  totalBytesReceived: number;
  /** Whether all thresholds passed */
  thresholdsPassed: boolean;
  /** Individual threshold results */
  thresholdResults: ThresholdResult[];
  /** Error type breakdown */
  errorBreakdown: ErrorBreakdown[];
}

/**
 * Result of evaluating a single threshold.
 */
export interface ThresholdResult {
  metric: string;
  operator: string;
  expected: number;
  actual: number;
  passed: boolean;
}

/**
 * Error type breakdown for analysis.
 */
export interface ErrorBreakdown {
  type: string;
  count: number;
  percentage: number;
  firstOccurrence: number;
  lastOccurrence: number;
}

/**
 * Engine status reported by the Tauri bridge.
 */
export type EngineStatus =
  | { state: "not_started" }
  | { state: "starting" }
  | { state: "running"; runId: string; startedAt: number }
  | { state: "stopping" }
  | { state: "stopped" }
  | { state: "error"; message: string };
