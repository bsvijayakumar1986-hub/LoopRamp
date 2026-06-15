import { useState } from "react";
import { useOllama } from "@/hooks/useOllama";
import { useSettingsStore } from "@/stores/settingsStore";
import { buildAnalysisPrompt } from "@/lib/prompts/generateTestPlan";
import { type TestRunSummary } from "@/types/metrics";

interface AnalysisPanelProps {
  /** The completed test run to analyse */
  runSummary: TestRunSummary | null;
}

/**
 * AI-powered post-run analysis panel.
 * Sends metrics summary to Ollama and streams the analysis response.
 * Gracefully handles Ollama being unavailable.
 */
export function AnalysisPanel({ runSummary }: AnalysisPanelProps) {
  const { isAvailable, isGenerating, output, error, generate, abort, reset } = useOllama();
  const { aiModelAnalysis } = useSettingsStore();
  const [hasAnalysed, setHasAnalysed] = useState(false);

  const handleAnalyse = async () => {
    if (!runSummary) return;

    reset();
    setHasAnalysed(true);

    const { system, prompt } = buildAnalysisPrompt({
      totalRequests: runSummary.totalRequests,
      totalErrors: runSummary.totalErrors,
      errorRate: runSummary.errorRate,
      avgRps: runSummary.avgRps,
      peakRps: runSummary.peakRps,
      durationMs: runSummary.durationMs,
      targetVUsers: runSummary.targetVUsers,
      peakVUsers: runSummary.peakVUsers,
      p50: runSummary.latency.p50,
      p90: runSummary.latency.p90,
      p95: runSummary.latency.p95,
      p99: runSummary.latency.p99,
      p999: runSummary.latency.p999,
      errorBreakdown: runSummary.errorBreakdown.map((e) => ({
        type: e.type,
        count: e.count,
      })),
      thresholdResults: runSummary.thresholdResults.map((t) => ({
        metric: t.metric,
        passed: t.passed,
        expected: t.expected,
        actual: t.actual,
      })),
    });

    await generate(prompt, {
      system,
      model: aiModelAnalysis,
      temperature: 0.3,
      timeoutMs: 90_000,
    });
  };

  // Ollama not available state
  if (!isAvailable) {
    return (
      <div className="rounded-lg border border-border bg-card p-6">
        <div className="flex items-start gap-3">
          <div className="text-2xl opacity-50">🤖</div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">AI Analysis Unavailable</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Ollama is not detected. Install and start Ollama to enable AI-powered root cause
              analysis. All processing runs locally — no data leaves your machine.
            </p>
            <a
              href="https://ollama.ai"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-xs text-primary hover:underline"
            >
              Install Ollama →
            </a>
          </div>
        </div>
      </div>
    );
  }

  // No run data state
  if (!runSummary) {
    return (
      <div className="rounded-lg border border-border bg-card p-6">
        <h3 className="text-sm font-semibold text-foreground">AI Analysis</h3>
        <p className="mt-2 text-xs text-muted-foreground">
          Complete a test run to enable AI-powered analysis.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">AI Analysis</h3>
        <div className="flex items-center gap-2">
          {isGenerating && (
            <button
              onClick={abort}
              className="rounded-md border border-input px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent"
            >
              Cancel
            </button>
          )}
          <button
            onClick={handleAnalyse}
            disabled={isGenerating}
            className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {isGenerating ? "Analysing..." : hasAnalysed ? "Re-analyse" : "Analyse Results"}
          </button>
        </div>
      </div>

      {/* Model info */}
      <p className="mt-1 text-xs text-muted-foreground">
        Using {aiModelAnalysis} · All processing runs locally
      </p>

      {/* Error state */}
      {error && (
        <div className="mt-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      )}

      {/* Streaming output */}
      {output && (
        <div className="mt-4 max-h-96 overflow-y-auto rounded-md bg-background p-4">
          <div className="prose prose-sm prose-invert max-w-none">
            <pre className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">
              {output}
            </pre>
          </div>
          {isGenerating && (
            <span className="inline-block h-3 w-1 animate-pulse bg-primary" />
          )}
        </div>
      )}

      {/* Loading skeleton */}
      {isGenerating && !output && (
        <div className="mt-4 space-y-2">
          <div className="h-3 w-3/4 animate-pulse rounded bg-muted" />
          <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-muted" />
        </div>
      )}
    </div>
  );
}
