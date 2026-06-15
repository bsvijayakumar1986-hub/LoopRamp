import { describe, it, expect, beforeEach } from "vitest";
import { useRunStore } from "./runStore";
import { type MetricsSnapshot } from "@/types/metrics";

describe("runStore", () => {
  beforeEach(() => {
    // Reset store state between tests
    useRunStore.setState({
      engineStatus: { state: "not_started" },
      metricsHistory: [],
      latestMetrics: null,
      runHistory: [],
      isConnected: false,
      connectionError: null,
    });
  });

  describe("setEngineStatus", () => {
    it("updates engine status", () => {
      useRunStore.getState().setEngineStatus({ state: "running", runId: "test-1", startedAt: 1000 });
      expect(useRunStore.getState().engineStatus).toEqual({
        state: "running",
        runId: "test-1",
        startedAt: 1000,
      });
    });
  });

  describe("appendMetrics", () => {
    it("appends a metrics snapshot", () => {
      const snapshot = createSnapshot(1);
      useRunStore.getState().appendMetrics(snapshot);

      expect(useRunStore.getState().metricsHistory).toHaveLength(1);
      expect(useRunStore.getState().latestMetrics).toEqual(snapshot);
    });

    it("maintains sliding window with batch trimming", () => {
      const store = useRunStore.getState();

      // Add 310 snapshots
      for (let i = 0; i < 310; i++) {
        store.appendMetrics(createSnapshot(i));
      }

      const state = useRunStore.getState();
      // Batch trim removes 30 when exceeding 300, so: 310 - 30 = 280
      expect(state.metricsHistory.length).toBeLessThanOrEqual(300);
      expect(state.metricsHistory.length).toBeGreaterThan(250);
      // Last item should be the most recent snapshot
      expect(state.latestMetrics?.timestampMs).toBe(309);
      // First item should NOT be 0 (oldest items were trimmed)
      expect(state.metricsHistory[0]?.timestampMs).toBeGreaterThan(0);
    });
  });

  describe("clearMetrics", () => {
    it("clears all metrics data", () => {
      useRunStore.getState().appendMetrics(createSnapshot(1));
      useRunStore.getState().appendMetrics(createSnapshot(2));

      useRunStore.getState().clearMetrics();

      expect(useRunStore.getState().metricsHistory).toHaveLength(0);
      expect(useRunStore.getState().latestMetrics).toBeNull();
    });
  });

  describe("setConnected", () => {
    it("sets connected state and clears error on connect", () => {
      useRunStore.setState({ connectionError: "some error" });
      useRunStore.getState().setConnected(true);

      expect(useRunStore.getState().isConnected).toBe(true);
      expect(useRunStore.getState().connectionError).toBeNull();
    });
  });

  describe("setConnectionError", () => {
    it("sets error and marks disconnected", () => {
      useRunStore.setState({ isConnected: true });
      useRunStore.getState().setConnectionError("timeout");

      expect(useRunStore.getState().isConnected).toBe(false);
      expect(useRunStore.getState().connectionError).toBe("timeout");
    });
  });
});

function createSnapshot(index: number): MetricsSnapshot {
  return {
    timestampMs: index,
    activeVUsers: 10,
    rps: 100 + index,
    errorRate: 0.01,
    p50Ms: 50,
    p75Ms: 75,
    p90Ms: 90,
    p95Ms: 95,
    p99Ms: 99,
    p999Ms: 150,
    totalRequests: index * 100,
    totalErrors: index,
    totalBytesReceived: index * 1024,
  };
}
