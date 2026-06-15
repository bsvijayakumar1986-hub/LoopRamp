import { useCallback, useState } from "react";
import { useRunStore } from "@/stores/runStore";
import { useTestStore } from "@/stores/testStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { type TestPlan } from "@/types/testPlan";
import { generateId } from "@/lib/utils";

/**
 * Whether we're running inside Tauri or in a browser (dev mode).
 */
const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

interface UseTestRunnerReturn {
  /** Start a test run with the given plan */
  startRun: (plan?: TestPlan) => Promise<void>;
  /** Stop the currently running test */
  stopRun: () => Promise<void>;
  /** Whether a start/stop operation is in progress */
  isTransitioning: boolean;
  /** Error from the last operation */
  error: string | null;
  /** Clear the error */
  clearError: () => void;
}

/**
 * Hook that manages the test run lifecycle.
 * Bridges the React UI to the Tauri backend (or runs in mock mode for browser dev).
 *
 * Flow:
 * 1. Serialize test plan to JSON
 * 2. Write to temp file via Tauri FS plugin
 * 3. Invoke start_engine Tauri command
 * 4. Engine spawns, SSE stream connects automatically via useMetricsStream
 * 5. On stop: invoke stop_engine, cleanup
 */
export function useTestRunner(): UseTestRunnerReturn {
  const { activePlan } = useTestStore();
  const { metricsPort } = useSettingsStore();
  const { setEngineStatus, clearMetrics } = useRunStore();

  const [isTransitioning, setIsTransitioning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startRun = useCallback(
    async (plan?: TestPlan) => {
      const testPlan = plan ?? activePlan;
      if (!testPlan) {
        setError("No test plan available. Create or load a test plan first.");
        return;
      }

      setIsTransitioning(true);
      setError(null);
      clearMetrics();

      try {
        if (isTauri) {
          // Production path: use Tauri IPC
          const { invoke } = await import("@tauri-apps/api/core");

          // Write the test plan to a temp file
          const planJson = JSON.stringify(testPlan, null, 2);
          const tempDir = await invoke<string>("plugin:path|temp_dir");
          const configPath = `${tempDir}loopramp-plan-${testPlan.id}.json`;

          // Write file via Tauri FS plugin
          const { writeTextFile } = await import("@tauri-apps/plugin-fs");
          await writeTextFile(configPath, planJson);

          // Start the engine
          const runId = await invoke<string>("start_engine", {
            configPath,
            metricsPort,
          });

          setEngineStatus({
            state: "running",
            runId,
            startedAt: Date.now(),
          });
        } else {
          // Development/browser mode: simulate engine start
          // The SSE hook will try to connect to localhost:7700
          // You can run the engine manually: ./engine/bin/loopramp run --config ...
          const runId = generateId();
          setEngineStatus({
            state: "running",
            runId,
            startedAt: Date.now(),
          });
          console.info(
            "[useTestRunner] Browser mode — start the engine manually:\n" +
              `  ./engine/bin/loopramp run --config <plan.json> --metrics-port ${metricsPort}`,
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        setEngineStatus({ state: "error", message });
      } finally {
        setIsTransitioning(false);
      }
    },
    [activePlan, metricsPort, setEngineStatus, clearMetrics],
  );

  const stopRun = useCallback(async () => {
    setIsTransitioning(true);
    setError(null);

    try {
      if (isTauri) {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("stop_engine");
      }

      setEngineStatus({ state: "stopped" });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      // Still mark as stopped even if kill failed — process may have already exited
      setEngineStatus({ state: "stopped" });
    } finally {
      setIsTransitioning(false);
    }
  }, [setEngineStatus]);

  const clearError = useCallback(() => setError(null), []);

  return {
    startRun,
    stopRun,
    isTransitioning,
    error,
    clearError,
  };
}
