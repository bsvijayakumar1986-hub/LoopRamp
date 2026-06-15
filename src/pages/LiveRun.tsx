import { useRunStore } from "@/stores/runStore";
import { useMetricsStream } from "@/hooks/useMetricsStream";
import { useTestRunner } from "@/hooks/useTestRunner";
import { formatDuration, formatBytes } from "@/lib/utils";
import { RpsChart } from "@/components/dashboard/RpsChart";
import { LatencyPercentilesChart } from "@/components/dashboard/LatencyPercentilesChart";
import { VUserChart } from "@/components/dashboard/VUserChart";
import { ErrorRateChart } from "@/components/dashboard/ErrorRateChart";
import { MetricCard } from "@/components/dashboard/MetricCard";

export function LiveRun() {
  const { engineStatus, latestMetrics, metricsHistory, isConnected, connectionError } =
    useRunStore();
  const { startRun, stopRun, isTransitioning, error: runnerError } = useTestRunner();

  useMetricsStream();

  const isRunning = engineStatus.state === "running";
  const isStopped =
    engineStatus.state === "not_started" || engineStatus.state === "stopped";
  const elapsed =
    engineStatus.state === "running" ? Date.now() - engineStatus.startedAt : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between pt-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Live Run</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isRunning
              ? `Running · ${formatDuration(elapsed)}`
              : isConnected
                ? "Connected to engine"
                : "Ready"}
          </p>
        </div>

        <div className="flex items-center gap-4">
          {/* Live indicator */}
          <div className="flex items-center gap-2">
            <div
              className={`h-2.5 w-2.5 rounded-full ${
                isConnected ? "bg-success live-pulse" : "bg-muted-foreground/30"
              }`}
            />
            <span className="text-xs font-medium text-muted-foreground">
              {isConnected ? "Live" : "Offline"}
            </span>
          </div>

          {/* Controls */}
          {isStopped && (
            <button onClick={() => startRun()} disabled={isTransitioning} className="btn-primary">
              {isTransitioning ? "Starting…" : "Start Test"}
            </button>
          )}
          {isRunning && (
            <button onClick={stopRun} disabled={isTransitioning} className="btn-secondary border-destructive/30 text-destructive hover:bg-destructive/5">
              {isTransitioning ? "Stopping…" : "Stop"}
            </button>
          )}
        </div>
      </div>

      {/* Errors */}
      {(connectionError || runnerError) && (
        <div className="glass-card border-destructive/30 bg-destructive/5 px-5 py-3 text-sm text-destructive" role="alert">
          {connectionError || runnerError}
        </div>
      )}

      {/* Dashboard content */}
      {latestMetrics ? (
        <>
          {/* Key metrics */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <MetricCard label="Throughput" value={`${latestMetrics.rps.toFixed(0)}`} subtitle="req/s" />
            <MetricCard label="VUsers" value={latestMetrics.activeVUsers.toLocaleString()} />
            <MetricCard
              label="P95"
              value={`${latestMetrics.p95Ms.toFixed(0)}`}
              subtitle="ms"
              status={latestMetrics.p95Ms > 2000 ? "warning" : "default"}
            />
            <MetricCard
              label="Errors"
              value={`${(latestMetrics.errorRate * 100).toFixed(1)}%`}
              status={latestMetrics.errorRate > 0.05 ? "danger" : latestMetrics.errorRate > 0.01 ? "warning" : "success"}
            />
            <MetricCard label="Total" value={latestMetrics.totalRequests.toLocaleString()} subtitle={formatBytes(latestMetrics.totalBytesReceived)} />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <RpsChart data={metricsHistory} />
            <LatencyPercentilesChart data={metricsHistory} />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <VUserChart data={metricsHistory} />
            <ErrorRateChart data={metricsHistory} />
          </div>

          {/* Percentile breakdown */}
          <div className="glass-card p-5">
            <h3 className="section-title mb-4">Latency Distribution</h3>
            <div className="grid grid-cols-3 gap-6 lg:grid-cols-6">
              {[
                { label: "P50", value: latestMetrics.p50Ms, color: "text-emerald-400" },
                { label: "P75", value: latestMetrics.p75Ms, color: "text-emerald-300" },
                { label: "P90", value: latestMetrics.p90Ms, color: "text-amber-400" },
                { label: "P95", value: latestMetrics.p95Ms, color: "text-orange-400" },
                { label: "P99", value: latestMetrics.p99Ms, color: "text-red-400" },
                { label: "P99.9", value: latestMetrics.p999Ms, color: "text-red-500" },
              ].map(({ label, value, color }) => (
                <div key={label} className="text-center">
                  <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
                  <p className={`mt-1 text-xl font-semibold tabular-nums ${color}`}>
                    {value.toFixed(0)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">ms</p>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        /* Empty state — Apple-style centered hero */
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="hsl(var(--primary))" strokeWidth="1.5" strokeLinecap="round">
              <polygon points="6,3 20,12 6,21" />
            </svg>
          </div>
          <h2 className="mt-6 text-xl font-semibold text-foreground">No Active Test</h2>
          <p className="mt-2 max-w-xs text-sm text-muted-foreground leading-relaxed">
            Start a test to see real-time performance metrics, latency percentiles, and throughput charts.
          </p>
          {isStopped && (
            <button onClick={() => startRun()} disabled={isTransitioning} className="btn-primary mt-6">
              Start Test
            </button>
          )}
        </div>
      )}
    </div>
  );
}
