/**
 * Prompt template for AI-powered test plan generation.
 * Used with Ollama to convert natural language descriptions into valid test plan JSON.
 */

const TEST_PLAN_SCHEMA_SUMMARY = `{
  "version": "1.0",
  "id": "<uuid>",
  "name": "<descriptive name>",
  "description": "<what this test does>",
  "target": {
    "baseUrl": "<https://...>",
    "defaultHeaders": { "Content-Type": "application/json" },
    "tlsVerify": true,
    "timeout": 30000
  },
  "loadProfile": {
    "type": "constant|ramp_up|step_up|spike|custom",
    "stages": [{ "duration": "<Nm|Ns|Nh>", "target": <vuser_count> }]
  },
  "scenarios": [{
    "name": "<scenario name>",
    "weight": <1-100>,
    "thinkTime": { "type": "gaussian", "mean": 2000, "stddev": 500 },
    "steps": [{
      "name": "<step name>",
      "method": "GET|POST|PUT|PATCH|DELETE",
      "path": "<url path>",
      "headers": {},
      "body": { "type": "raw|template", "content|template": "<body>" },
      "assertions": [
        { "type": "status", "value": 200 },
        { "type": "responseTime", "operator": "lt", "value": 2000 }
      ]
    }]
  }],
  "thresholds": {
    "errorRate": { "operator": "lt", "value": 0.01 },
    "p95ResponseTime": { "operator": "lt", "value": 2000 }
  }
}`;

export function buildGenerationPrompt(userRequest: string): {
  system: string;
  prompt: string;
} {
  const system = `You are an expert performance test engineer with 15 years of experience in enterprise load testing. You understand HTTP protocols, API design, load profiles (ramp-up, soak, spike, stress), and common failure patterns.

When generating a test plan, you MUST output ONLY valid JSON matching the Loop Ramp test plan schema. Do not add markdown code fences, explanations, or comments outside the JSON.

Rules:
1. Output ONLY the JSON object. No markdown, no explanation before or after.
2. Generate a valid UUID v4 for the "id" field.
3. If the URL is not specified, use "https://example.com/api" as a placeholder and note it in description.
4. Default to HTTP GET if method is not specified.
5. Default to 100 VUsers if count is not specified.
6. Default to 5 minutes if duration is not specified.
7. Always include at least one assertion per step.
8. Always include error rate and P95 thresholds.
9. Use ramp_up profile by default (30s ramp, sustain, 30s ramp-down).
10. Set tlsVerify to true always.`;

  const prompt = `Generate a Loop Ramp test plan for the following requirement:

"${userRequest}"

The test plan must conform to this schema:
${TEST_PLAN_SCHEMA_SUMMARY}

Output only the JSON. No other text.`;

  return { system, prompt };
}

export function buildAnalysisPrompt(metricsSummary: {
  totalRequests: number;
  totalErrors: number;
  errorRate: number;
  avgRps: number;
  peakRps: number;
  durationMs: number;
  targetVUsers: number;
  peakVUsers: number;
  p50: number;
  p90: number;
  p95: number;
  p99: number;
  p999: number;
  errorBreakdown: Array<{ type: string; count: number }>;
  thresholdResults: Array<{ metric: string; passed: boolean; expected: number; actual: number }>;
}): { system: string; prompt: string } {
  const system = `You are a senior performance engineer analysing load test results. You have deep expertise in:
- HTTP server behaviour under load
- Connection pooling and resource exhaustion patterns
- Latency distribution analysis (percentiles, not averages)
- Common failure modes: thread pool exhaustion, GC pressure, connection limits, rate limiting

Your analysis must be:
1. Specific — cite exact numbers from the data
2. Actionable — give concrete recommendations
3. Structured — use severity rating, findings, and recommendations
4. Honest — if the data is insufficient to draw conclusions, say so

Format your response as:
## Severity: [PASS | WARNING | CRITICAL]

## Key Findings
1. [Finding with specific data reference]
2. [Finding]
3. [Finding]

## Recommendations
1. [Actionable recommendation]
2. [Recommendation]
3. [Recommendation]

## Summary
[One paragraph summary]`;

  const prompt = `Analyse these performance test results:

**Test Configuration:**
- Target VUsers: ${metricsSummary.targetVUsers}
- Peak VUsers Achieved: ${metricsSummary.peakVUsers}
- Duration: ${(metricsSummary.durationMs / 1000 / 60).toFixed(1)} minutes
- Total Requests: ${metricsSummary.totalRequests.toLocaleString()}

**Throughput:**
- Average RPS: ${metricsSummary.avgRps.toFixed(1)}
- Peak RPS: ${metricsSummary.peakRps.toFixed(1)}

**Latency Percentiles:**
- P50: ${metricsSummary.p50.toFixed(0)}ms
- P90: ${metricsSummary.p90.toFixed(0)}ms
- P95: ${metricsSummary.p95.toFixed(0)}ms
- P99: ${metricsSummary.p99.toFixed(0)}ms
- P99.9: ${metricsSummary.p999.toFixed(0)}ms

**Errors:**
- Total Errors: ${metricsSummary.totalErrors.toLocaleString()}
- Error Rate: ${(metricsSummary.errorRate * 100).toFixed(2)}%
- Breakdown: ${metricsSummary.errorBreakdown.map((e) => `${e.type}: ${e.count}`).join(", ") || "None"}

**Threshold Results:**
${metricsSummary.thresholdResults.map((t) => `- ${t.metric}: ${t.passed ? "PASS" : "FAIL"} (expected ${t.expected}, actual ${t.actual.toFixed(2)})`).join("\n")}

Provide your analysis:`;

  return { system, prompt };
}
