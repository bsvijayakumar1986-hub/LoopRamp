import { useState } from "react";
import { useRunStore } from "@/stores/runStore";
import { formatDuration, formatBytes } from "@/lib/utils";
import { generateHtmlReport, generateCsvExport } from "@/lib/reportGenerator";
import { AnalysisPanel } from "@/components/ai/AnalysisPanel";
import { type TestRunSummary } from "@/types/metrics";

export function Results() {
  const { runHistory, metricsHistory } = useRunStore();
  const [selectedRun, setSelectedRun] = useState<TestRunSummary | null>(null);

  const handleExportHtml = (run: TestRunSummary) => {
    const html = generateHtmlReport(run);
    downloadFile(`loopramp-report-${run.runId.slice(0, 8)}.html`, html, "text/html");
  };

  const handleExportCsv = () => {
    if (metricsHistory.length === 0) return;
    const csv = generateCsvExport(metricsHistory);
    downloadFile("loopramp-metrics.csv", csv, "text/csv");
  };

  const handleExportJson = (run: TestRunSummary) => {
    const json = JSON.stringify(run, null, 2);
    downloadFile(`loopramp-results-${run.runId.slice(0, 8)}.json`, json, "application/json");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Results</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            View, compare, and export past test runs
          </p>
        </div>
        {metricsHistory.length > 0 && (
          <button
            onClick={handleExportCsv}
            className="rounded-md border border-input px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            Export CSV (Last Run)
          </button>
        )}
      </div>

      {/* Selected run detail view */}
      {selectedRun && (
        <RunDetailView
          run={selectedRun}
          onClose={() => setSelectedRun(null)}
          onExportHtml={() => handleExportHtml(selectedRun)}
          onExportJson={() => handleExportJson(selectedRun)}
        />
      )}

      {/* Results List */}
      {runHistory.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-12 text-center">
          <div className="text-4xl">📊</div>
          <h3 className="mt-4 text-lg font-semibold text-foreground">No Test Runs Yet</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Create and run a test to see results here. Each run is saved with full metrics history.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {runHistory.map((run) => (
            <button
              key={run.runId}
              onClick={() => setSelectedRun(run)}
              className="w-full rounded-lg border border-border bg-card p-4 text-left transition-colors hover:bg-accent/50"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-medium text-foreground">{run.planName}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {new Date(run.startedAt).toLocaleString()} ·{" "}
                    {formatDuration(run.durationMs)} · {run.targetVUsers} VUsers
                  </p>
                </div>
                <div className="text-right">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                      run.status === "completed" && run.thresholdsPassed
                        ? "bg-green-500/10 text-green-500"
                        : run.status === "completed"
                          ? "bg-red-500/10 text-red-500"
                          : run.status === "aborted"
                            ? "bg-yellow-500/10 text-yellow-500"
                            : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {run.status === "completed"
                      ? run.thresholdsPassed
                        ? "Passed"
                        : "Failed"
                      : run.status}
                  </span>
                </div>
              </div>

              {/* Metrics Summary */}
              <div className="mt-3 grid grid-cols-4 gap-4 border-t border-border pt-3">
                <div>
                  <p className="text-xs text-muted-foreground">Avg RPS</p>
                  <p className="text-sm font-medium text-foreground">
                    {run.avgRps.toFixed(1)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">P95</p>
                  <p className="text-sm font-medium text-foreground">
                    {run.latency.p95.toFixed(0)}ms
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Error Rate</p>
                  <p
                    className={`text-sm font-medium ${
                      run.errorRate > 0.01 ? "text-red-500" : "text-foreground"
                    }`}
                  >
                    {(run.errorRate * 100).toFixed(2)}%
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Requests</p>
                  <p className="text-sm font-medium text-foreground">
                    {run.totalRequests.toLocaleString()}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Run Detail View ────────────────────────────────────────────────────────

interface RunDetailViewProps {
  run: TestRunSummary;
  onClose: () => void;
  onExportHtml: () => void;
  onExportJson: () => void;
}

function RunDetailView({ run, onClose, onExportHtml, onExportJson }: RunDetailViewProps) {
  return (
    <div className="rounded-lg border border-border bg-card p-6 space-y-6">
      {/* Detail header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">{run.planName}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Run ID: {run.runId.slice(0, 8)} · {new Date(run.startedAt).toLocaleString()}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onExportHtml}
            className="rounded-md border border-input px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            title="Download HTML report"
          >
            HTML Report
          </button>
          <button
            onClick={onExportJson}
            className="rounded-md border border-input px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            title="Download JSON results"
          >
            JSON
          </button>
          <button
            onClick={onClose}
            className="rounded-md border border-input px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            Close
          </button>
        </div>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-md bg-background p-3">
          <p className="text-xs text-muted-foreground">Duration</p>
          <p className="text-lg font-bold text-foreground">{formatDuration(run.durationMs)}</p>
        </div>
        <div className="rounded-md bg-background p-3">
          <p className="text-xs text-muted-foreground">Peak VUsers</p>
          <p className="text-lg font-bold text-foreground">{run.peakVUsers}</p>
        </div>
        <div className="rounded-md bg-background p-3">
          <p className="text-xs text-muted-foreground">Total Requests</p>
          <p className="text-lg font-bold text-foreground">{run.totalRequests.toLocaleString()}</p>
        </div>
        <div className="rounded-md bg-background p-3">
          <p className="text-xs text-muted-foreground">Data Transferred</p>
          <p className="text-lg font-bold text-foreground">{formatBytes(run.totalBytesReceived)}</p>
        </div>
      </div>

      {/* Latency table */}
      <div>
        <h3 className="text-sm font-semibold text-foreground mb-2">Latency Percentiles</h3>
        <div className="grid grid-cols-4 gap-2 lg:grid-cols-8">
          {[
            { label: "Min", value: run.latency.min },
            { label: "Avg", value: run.latency.avg },
            { label: "P50", value: run.latency.p50 },
            { label: "P75", value: run.latency.p75 },
            { label: "P90", value: run.latency.p90 },
            { label: "P95", value: run.latency.p95 },
            { label: "P99", value: run.latency.p99 },
            { label: "Max", value: run.latency.max },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-md bg-background p-2 text-center">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-sm font-bold text-foreground">{value.toFixed(0)}ms</p>
            </div>
          ))}
        </div>
      </div>

      {/* Threshold results */}
      {run.thresholdResults.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-foreground mb-2">Thresholds</h3>
          <div className="space-y-1">
            {run.thresholdResults.map((t, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-md bg-background px-3 py-2"
              >
                <span className="text-xs text-foreground">{t.metric}</span>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground">
                    {t.operator} {t.expected} → actual: {t.actual.toFixed(2)}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      t.passed
                        ? "bg-green-500/10 text-green-500"
                        : "bg-red-500/10 text-red-500"
                    }`}
                  >
                    {t.passed ? "PASS" : "FAIL"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error breakdown */}
      {run.errorBreakdown.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-foreground mb-2">Error Breakdown</h3>
          <div className="space-y-1">
            {run.errorBreakdown.map((e, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-md bg-background px-3 py-2"
              >
                <span className="text-xs font-mono text-foreground">{e.type}</span>
                <span className="text-xs text-muted-foreground">
                  {e.count.toLocaleString()} ({e.percentage.toFixed(1)}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI Analysis */}
      <AnalysisPanel runSummary={run} />
    </div>
  );
}

// ─── Utility ────────────────────────────────────────────────────────────────

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
