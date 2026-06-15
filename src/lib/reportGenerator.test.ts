import { describe, it, expect } from "vitest";
import { generateHtmlReport, generateCsvExport } from "./reportGenerator";
import { type TestRunSummary } from "@/types/metrics";

const mockRun: TestRunSummary = {
  runId: "test-run-001",
  planId: "plan-001",
  planName: "API Load Test",
  status: "completed",
  startedAt: 1700000000000,
  completedAt: 1700000300000,
  durationMs: 300000,
  targetVUsers: 100,
  peakVUsers: 100,
  totalRequests: 15000,
  totalErrors: 50,
  errorRate: 0.0033,
  avgRps: 50,
  peakRps: 75,
  latency: {
    p50: 120,
    p75: 180,
    p90: 250,
    p95: 350,
    p99: 800,
    p999: 1500,
    min: 10,
    max: 2000,
    avg: 150,
  },
  totalBytesReceived: 15000000,
  thresholdsPassed: true,
  thresholdResults: [
    { metric: "errorRate", operator: "lt", expected: 0.01, actual: 0.0033, passed: true },
    { metric: "p95ResponseTime", operator: "lt", expected: 2000, actual: 350, passed: true },
  ],
  errorBreakdown: [
    { type: "timeout", count: 30, percentage: 60, firstOccurrence: 1700000100000, lastOccurrence: 1700000250000 },
    { type: "http_503", count: 20, percentage: 40, firstOccurrence: 1700000150000, lastOccurrence: 1700000280000 },
  ],
};

describe("generateHtmlReport", () => {
  it("generates valid HTML", () => {
    const html = generateHtmlReport(mockRun);
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("</html>");
  });

  it("includes test name", () => {
    const html = generateHtmlReport(mockRun);
    expect(html).toContain("API Load Test");
  });

  it("includes metrics", () => {
    const html = generateHtmlReport(mockRun);
    expect(html).toContain("15,000");
    expect(html).toContain("50.0");
    expect(html).toContain("0.33%");
  });

  it("includes latency percentiles", () => {
    const html = generateHtmlReport(mockRun);
    expect(html).toContain("P50");
    expect(html).toContain("P95");
    expect(html).toContain("P99");
  });

  it("shows PASSED status for passing run", () => {
    const html = generateHtmlReport(mockRun);
    expect(html).toContain("PASSED");
  });

  it("shows FAILED status for failing run", () => {
    const failedRun = { ...mockRun, thresholdsPassed: false };
    const html = generateHtmlReport(failedRun);
    expect(html).toContain("FAILED");
  });

  it("escapes HTML in test name", () => {
    const xssRun = { ...mockRun, planName: '<script>alert("xss")</script>' };
    const html = generateHtmlReport(xssRun);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("includes Loop Ramp branding", () => {
    const html = generateHtmlReport(mockRun);
    expect(html).toContain("Loop Ramp");
  });
});

describe("generateCsvExport", () => {
  it("generates CSV with header", () => {
    const data = [
      { timestampMs: 1000, rps: 50, activeVUsers: 10, errorRate: 0.01, p50Ms: 100, p95Ms: 200, p99Ms: 500 },
      { timestampMs: 2000, rps: 60, activeVUsers: 20, errorRate: 0.02, p50Ms: 110, p95Ms: 220, p99Ms: 550 },
    ];

    const csv = generateCsvExport(data);
    const lines = csv.split("\n");

    expect(lines[0]).toBe("timestamp,rps,active_vusers,error_rate,p50_ms,p95_ms,p99_ms");
    expect(lines).toHaveLength(3); // header + 2 rows
  });

  it("formats numbers correctly", () => {
    const data = [
      { timestampMs: 1000, rps: 50.123, activeVUsers: 10, errorRate: 0.0156, p50Ms: 100.5, p95Ms: 200.7, p99Ms: 500.9 },
    ];

    const csv = generateCsvExport(data);
    expect(csv).toContain("50.12");
    expect(csv).toContain("0.0156");
    expect(csv).toContain("100.5");
  });
});
