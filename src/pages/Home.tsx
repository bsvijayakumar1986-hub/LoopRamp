import { type PageId } from "@/app/App";
import { useRunStore } from "@/stores/runStore";
import { useTestStore } from "@/stores/testStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { useEffect } from "react";

interface HomeProps {
  onNavigate: (page: PageId) => void;
}

export function Home({ onNavigate }: HomeProps) {
  const { runHistory } = useRunStore();
  const { plans } = useTestStore();
  const { ollamaAvailable, checkOllamaStatus } = useSettingsStore();

  useEffect(() => {
    checkOllamaStatus();
  }, [checkOllamaStatus]);

  return (
    <div className="mx-auto max-w-4xl space-y-10 animate-fade-in">
      {/* Hero */}
      <div className="pt-8 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-foreground">
          Loop Ramp
        </h1>
        <p className="mt-3 text-lg text-muted-foreground">
          Enterprise performance testing. Zero compromise.
        </p>
      </div>

      {/* Quick Actions — Apple-style cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <button
          onClick={() => onNavigate("test-builder")}
          className="glass-card group p-6 text-left transition-all duration-300 hover:scale-[1.02] hover:glow-primary"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary transition-transform duration-300 group-hover:scale-110">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </div>
          <h3 className="mt-4 text-sm font-semibold text-foreground">New Test</h3>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            Design a performance test visually or with AI
          </p>
        </button>

        <button
          onClick={() => onNavigate("live-run")}
          className="glass-card group p-6 text-left transition-all duration-300 hover:scale-[1.02] hover:glow-primary"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-success/10 text-success transition-transform duration-300 group-hover:scale-110">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" opacity="0.8">
              <polygon points="6,3 20,12 6,21" />
            </svg>
          </div>
          <h3 className="mt-4 text-sm font-semibold text-foreground">Run Test</h3>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            Execute and monitor in real-time
          </p>
        </button>

        <button
          onClick={() => onNavigate("results")}
          className="glass-card group p-6 text-left transition-all duration-300 hover:scale-[1.02] hover:glow-primary"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-warning/10 text-warning transition-transform duration-300 group-hover:scale-110">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M3 20h18M6 16v-4M10 16V8M14 16v-6M18 16V6" />
            </svg>
          </div>
          <h3 className="mt-4 text-sm font-semibold text-foreground">Results</h3>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            Analyse and compare past runs
          </p>
        </button>
      </div>

      {/* Stats row */}
      <div className="glass-card grid grid-cols-3 divide-x divide-border/50 p-0">
        <div className="p-5 text-center">
          <p className="metric-value text-foreground">{plans.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">Test Plans</p>
        </div>
        <div className="p-5 text-center">
          <p className="metric-value text-foreground">{runHistory.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">Total Runs</p>
        </div>
        <div className="p-5 text-center">
          <p className={`metric-value ${ollamaAvailable ? "text-success" : "text-muted-foreground"}`}>
            {ollamaAvailable ? "On" : "Off"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">AI Status</p>
        </div>
      </div>

      {/* Recent Runs */}
      {runHistory.length > 0 && (
        <div>
          <h2 className="section-title mb-4">Recent Activity</h2>
          <div className="space-y-2">
            {runHistory.slice(0, 5).map((run) => (
              <div
                key={run.runId}
                className="glass-card flex items-center justify-between px-5 py-4"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`h-2 w-2 rounded-full ${
                      run.thresholdsPassed ? "bg-success" : "bg-destructive"
                    }`}
                  />
                  <div>
                    <p className="text-sm font-medium text-foreground">{run.planName}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(run.startedAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium tabular-nums text-foreground">
                    {run.latency.p95.toFixed(0)}ms
                  </p>
                  <p className="text-xs text-muted-foreground">P95</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
