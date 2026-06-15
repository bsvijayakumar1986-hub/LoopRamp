import { create } from "zustand";
import { type MetricsSnapshot, type EngineStatus, type TestRunSummary } from "@/types/metrics";

/** Maximum data points retained in the sliding window (5 min at 1s resolution) */
const MAX_DATAPOINTS = 300;

interface RunStoreState {
  /** Current engine status */
  engineStatus: EngineStatus;
  /** Real-time metrics sliding window */
  metricsHistory: MetricsSnapshot[];
  /** Latest single metrics snapshot */
  latestMetrics: MetricsSnapshot | null;
  /** Completed run summaries */
  runHistory: TestRunSummary[];
  /** Whether the SSE connection is active */
  isConnected: boolean;
  /** SSE connection error */
  connectionError: string | null;
}

interface RunStoreActions {
  /** Update engine status */
  setEngineStatus: (status: EngineStatus) => void;
  /** Append a new metrics snapshot (maintains sliding window) */
  appendMetrics: (snapshot: MetricsSnapshot) => void;
  /** Clear metrics history (on new run start) */
  clearMetrics: () => void;
  /** Set SSE connection state */
  setConnected: (connected: boolean) => void;
  /** Set connection error */
  setConnectionError: (error: string | null) => void;
  /** Add a completed run to history */
  addRunToHistory: (summary: TestRunSummary) => void;
  /** Load run history from storage */
  loadRunHistory: () => Promise<void>;
}

type RunStore = RunStoreState & RunStoreActions;

export const useRunStore = create<RunStore>((set, get) => ({
  engineStatus: { state: "not_started" },
  metricsHistory: [],
  latestMetrics: null,
  runHistory: [],
  isConnected: false,
  connectionError: null,

  setEngineStatus: (status) => {
    set({ engineStatus: status });
  },

  appendMetrics: (snapshot) => {
    const { metricsHistory } = get();
    // Mutate-then-replace: push is O(1), only create new ref for React
    metricsHistory.push(snapshot);
    if (metricsHistory.length > MAX_DATAPOINTS) {
      // Batch trim: remove 30 oldest items at once to avoid trimming every tick
      metricsHistory.splice(0, 30);
    }
    set({
      metricsHistory: metricsHistory.slice(), // New ref for React
      latestMetrics: snapshot,
    });
  },

  clearMetrics: () => {
    set({ metricsHistory: [], latestMetrics: null });
  },

  setConnected: (connected) => {
    set({ isConnected: connected, connectionError: connected ? null : get().connectionError });
  },

  setConnectionError: (error) => {
    set({ connectionError: error, isConnected: false });
  },

  addRunToHistory: (summary) => {
    set({ runHistory: [summary, ...get().runHistory] });
  },

  loadRunHistory: async () => {
    try {
      // TODO: Load from Tauri SQLite
      // const history = await invoke<TestRunSummary[]>("list_test_runs");
      // set({ runHistory: history });
    } catch {
      // Silently fail — history is non-critical
    }
  },
}));
