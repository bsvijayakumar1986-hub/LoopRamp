import { type TestRunSummary } from "@/types/metrics";
import { formatDuration, formatBytes } from "@/lib/utils";

/**
 * Generate a self-contained HTML report for a test run.
 * The report includes embedded SVG charts and requires no external dependencies.
 */
export function generateHtmlReport(run: TestRunSummary): string {
  const statusText = run.thresholdsPassed ? "PASSED" : "FAILED";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Loop Ramp Report — ${escapeHtml(run.planName)}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #e2e8f0; padding: 2rem; line-height: 1.6; }
    .container { max-width: 900px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 2rem; padding-bottom: 1.5rem; border-bottom: 1px solid #1e293b; }
    .header h1 { font-size: 1.5rem; font-weight: 700; }
    .header .meta { font-size: 0.75rem; color: #94a3b8; margin-top: 0.25rem; }
    .badge { display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; }
    .badge-pass { background: rgba(34,197,94,0.1); color: #22c55e; }
    .badge-fail { background: rgba(239,68,68,0.1); color: #ef4444; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
    .card { background: #1e293b; border-radius: 0.5rem; padding: 1rem; border: 1px solid #334155; }
    .card .label { font-size: 0.7rem; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; }
    .card .value { font-size: 1.5rem; font-weight: 700; margin-top: 0.25rem; }
    .card .value.success { color: #22c55e; }
    .card .value.danger { color: #ef4444; }
    .card .value.warning { color: #eab308; }
    .section { margin-bottom: 2rem; }
    .section h2 { font-size: 1rem; font-weight: 600; margin-bottom: 1rem; padding-bottom: 0.5rem; border-bottom: 1px solid #1e293b; }
    table { width: 100%; border-collapse: collapse; font-size: 0.8rem; }
    th, td { padding: 0.5rem 0.75rem; text-align: left; border-bottom: 1px solid #1e293b; }
    th { color: #94a3b8; font-weight: 500; font-size: 0.7rem; text-transform: uppercase; }
    .footer { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid #1e293b; font-size: 0.7rem; color: #64748b; text-align: center; }
    .percentile-bar { display: flex; align-items: center; gap: 0.5rem; margin: 0.25rem 0; }
    .percentile-bar .bar { height: 6px; border-radius: 3px; background: #3b82f6; }
    .percentile-bar .label { font-size: 0.7rem; color: #94a3b8; width: 3rem; }
    .percentile-bar .val { font-size: 0.75rem; font-weight: 500; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h1>${escapeHtml(run.planName)}</h1>
        <p class="meta">
          ${new Date(run.startedAt).toLocaleString()} · ${formatDuration(run.durationMs)} · ${run.targetVUsers} VUsers
        </p>
      </div>
      <span class="badge ${run.thresholdsPassed ? "badge-pass" : "badge-fail"}">${statusText}</span>
    </div>

    <!-- Summary Metrics -->
    <div class="grid">
      <div class="card">
        <div class="label">Total Requests</div>
        <div class="value">${run.totalRequests.toLocaleString()}</div>
      </div>
      <div class="card">
        <div class="label">Avg RPS</div>
        <div class="value">${run.avgRps.toFixed(1)}</div>
      </div>
      <div class="card">
        <div class="label">Peak RPS</div>
        <div class="value">${run.peakRps.toFixed(1)}</div>
      </div>
      <div class="card">
        <div class="label">Error Rate</div>
        <div class="value ${run.errorRate > 0.01 ? "danger" : "success"}">${(run.errorRate * 100).toFixed(2)}%</div>
      </div>
      <div class="card">
        <div class="label">P95 Latency</div>
        <div class="value ${run.latency.p95 > 2000 ? "warning" : ""}">${run.latency.p95.toFixed(0)}ms</div>
      </div>
      <div class="card">
        <div class="label">Data Transferred</div>
        <div class="value">${formatBytes(run.totalBytesReceived)}</div>
      </div>
    </div>

    <!-- Latency Distribution -->
    <div class="section">
      <h2>Latency Distribution</h2>
      ${generateLatencyBars(run)}
    </div>

    <!-- Threshold Results -->
    ${run.thresholdResults.length > 0 ? `
    <div class="section">
      <h2>Threshold Results</h2>
      <table>
        <thead>
          <tr><th>Metric</th><th>Expected</th><th>Actual</th><th>Result</th></tr>
        </thead>
        <tbody>
          ${run.thresholdResults.map((t) => `
            <tr>
              <td>${escapeHtml(t.metric)}</td>
              <td>${t.operator} ${t.expected}</td>
              <td>${t.actual.toFixed(2)}</td>
              <td><span class="badge ${t.passed ? "badge-pass" : "badge-fail"}">${t.passed ? "PASS" : "FAIL"}</span></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
    ` : ""}

    <!-- Error Breakdown -->
    ${run.errorBreakdown.length > 0 ? `
    <div class="section">
      <h2>Error Breakdown</h2>
      <table>
        <thead>
          <tr><th>Error Type</th><th>Count</th><th>Percentage</th></tr>
        </thead>
        <tbody>
          ${run.errorBreakdown.map((e) => `
            <tr>
              <td>${escapeHtml(e.type)}</td>
              <td>${e.count.toLocaleString()}</td>
              <td>${e.percentage.toFixed(1)}%</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
    ` : ""}

    <div class="footer">
      <p>Generated by Loop Ramp v0.1.0 · ${new Date().toISOString()}</p>
      <p style="margin-top:0.25rem">Enterprise Performance Testing · Zero Licensing Fees</p>
    </div>
  </div>
</body>
</html>`;
}

function generateLatencyBars(run: TestRunSummary): string {
  const maxLatency = run.latency.p999;
  const percentiles = [
    { label: "P50", value: run.latency.p50, color: "#22c55e" },
    { label: "P75", value: run.latency.p75, color: "#84cc16" },
    { label: "P90", value: run.latency.p90, color: "#eab308" },
    { label: "P95", value: run.latency.p95, color: "#f97316" },
    { label: "P99", value: run.latency.p99, color: "#ef4444" },
    { label: "P99.9", value: run.latency.p999, color: "#dc2626" },
  ];

  return percentiles
    .map(
      (p) => `
    <div class="percentile-bar">
      <span class="label">${p.label}</span>
      <div style="flex:1;background:#1e293b;border-radius:3px;overflow:hidden">
        <div class="bar" style="width:${maxLatency > 0 ? (p.value / maxLatency) * 100 : 0}%;background:${p.color}"></div>
      </div>
      <span class="val">${p.value.toFixed(0)}ms</span>
    </div>
  `,
    )
    .join("");
}

/**
 * Generate a CSV export of metrics time-series data.
 */
export function generateCsvExport(
  data: Array<{ timestampMs: number; rps: number; activeVUsers: number; errorRate: number; p50Ms: number; p95Ms: number; p99Ms: number }>,
): string {
  const header = "timestamp,rps,active_vusers,error_rate,p50_ms,p95_ms,p99_ms\n";
  const rows = data
    .map(
      (d) =>
        `${new Date(d.timestampMs).toISOString()},${d.rps.toFixed(2)},${d.activeVUsers},${d.errorRate.toFixed(4)},${d.p50Ms.toFixed(1)},${d.p95Ms.toFixed(1)},${d.p99Ms.toFixed(1)}`,
    )
    .join("\n");
  return header + rows;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
