import { useEffect, useRef } from "react";
import { useRunStore } from "@/stores/runStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { type MetricsSnapshot } from "@/types/metrics";

/**
 * Maximum time (ms) to wait before showing a disconnection warning.
 */
const DISCONNECT_THRESHOLD_MS = 10_000;

/**
 * Base delay for exponential backoff reconnection (ms).
 */
const BASE_RECONNECT_DELAY_MS = 1_000;

/**
 * Maximum reconnection delay (ms).
 */
const MAX_RECONNECT_DELAY_MS = 30_000;

/**
 * Hook that subscribes to the Go engine's SSE metrics stream.
 * Implements auto-reconnect with exponential backoff.
 * Maintains a sliding window of metrics in the run store.
 */
export function useMetricsStream(): void {
  const { metricsPort } = useSettingsStore();
  const { engineStatus, setConnected, setConnectionError, appendMetrics } = useRunStore();

  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoDetectAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    // Connect when engine is running OR when we detect the SSE server is available
    if (engineStatus.state === "running") {
      connect();
      return () => cleanup();
    }

    // Auto-detect: try connecting even if status is not "running"
    // This handles the case where the engine was started manually (CLI)
    tryAutoDetect();

    return () => cleanup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineStatus.state, metricsPort]);

  function tryAutoDetect() {
    // Abort any previous auto-detect attempt
    if (autoDetectAbortRef.current) {
      autoDetectAbortRef.current.abort();
    }
    const controller = new AbortController();
    autoDetectAbortRef.current = controller;

    // Probe the health endpoint to see if engine is already running
    fetch(`http://localhost:${metricsPort}/health`, { signal: controller.signal })
      .then((res) => {
        if (res.ok && !controller.signal.aborted) {
          // Engine is running externally — update status and connect
          const { setEngineStatus } = useRunStore.getState();
          setEngineStatus({ state: "running", runId: "external", startedAt: Date.now() });
          connect();
        }
      })
      .catch(() => {
        // Engine not running or request aborted — that's fine
      });
  }

  function connect() {
    // Prevent duplicate connections
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    const url = `http://localhost:${metricsPort}/metrics/stream`;

    try {
      const eventSource = new EventSource(url);
      eventSourceRef.current = eventSource;

      eventSource.onopen = () => {
        reconnectAttemptRef.current = 0;
        setConnected(true);
        setConnectionError(null);
        clearDisconnectTimer();
      };

      eventSource.onmessage = (event: MessageEvent) => {
        try {
          const snapshot = JSON.parse(event.data as string) as MetricsSnapshot;

          // Basic validation — reject obviously malformed data
          if (
            typeof snapshot.timestampMs !== "number" ||
            typeof snapshot.rps !== "number" ||
            typeof snapshot.activeVUsers !== "number"
          ) {
            return;
          }

          appendMetrics(snapshot);
        } catch {
          // Silently ignore malformed SSE messages
        }
      };

      eventSource.onerror = () => {
        eventSource.close();
        eventSourceRef.current = null;
        setConnected(false);

        // Start disconnect warning timer
        startDisconnectTimer();

        // Attempt reconnection with exponential backoff
        scheduleReconnect();
      };
    } catch {
      setConnectionError("Failed to create SSE connection");
    }
  }

  function scheduleReconnect() {
    const attempt = reconnectAttemptRef.current;
    const delay = Math.min(BASE_RECONNECT_DELAY_MS * Math.pow(2, attempt), MAX_RECONNECT_DELAY_MS);

    reconnectTimeoutRef.current = setTimeout(() => {
      reconnectAttemptRef.current += 1;
      connect();
    }, delay);
  }

  function startDisconnectTimer() {
    if (disconnectTimerRef.current) return;

    disconnectTimerRef.current = setTimeout(() => {
      setConnectionError("Engine disconnected for more than 10 seconds");
    }, DISCONNECT_THRESHOLD_MS);
  }

  function clearDisconnectTimer() {
    if (disconnectTimerRef.current) {
      clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }
  }

  function cleanup() {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (autoDetectAbortRef.current) {
      autoDetectAbortRef.current.abort();
      autoDetectAbortRef.current = null;
    }
    clearDisconnectTimer();
    setConnected(false);
  }
}
