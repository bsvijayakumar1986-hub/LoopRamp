import { useState } from "react";
import { useOllama } from "@/hooks/useOllama";
import { useTestStore } from "@/stores/testStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { buildGenerationPrompt } from "@/lib/prompts/generateTestPlan";
import { TestPlanSchema } from "@/types/testPlan";

/**
 * AI-powered test plan generator.
 * Converts natural language descriptions into valid Loop Ramp test plans.
 */
export function ScriptGenerator() {
  const { isAvailable, isGenerating, output, error, generate, abort, reset } = useOllama();
  const { setActivePlan } = useTestStore();
  const { aiModelGeneration } = useSettingsStore();

  const [userInput, setUserInput] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!userInput.trim()) return;

    reset();
    setParseError(null);

    const { system, prompt } = buildGenerationPrompt(userInput.trim());

    const result = await generate(prompt, {
      system,
      model: aiModelGeneration,
      temperature: 0.2,
      timeoutMs: 60_000,
    });

    // Try to parse the generated JSON
    if (result) {
      tryParseAndApply(result);
    }
  };

  const tryParseAndApply = (text: string) => {
    try {
      // Extract JSON from the response (model might wrap it in markdown)
      let jsonStr = text.trim();
      if (jsonStr.startsWith("```")) {
        const lines = jsonStr.split("\n");
        const startIdx = lines.findIndex((l: string) => l.startsWith("```")) + 1;
        let endIdx = lines.length;
        for (let i = lines.length - 1; i > startIdx; i--) {
          if (lines[i]?.startsWith("```")) {
            endIdx = i;
            break;
          }
        }
        jsonStr = lines.slice(startIdx, endIdx).join("\n");
      }

      const parsed = JSON.parse(jsonStr);
      const validated = TestPlanSchema.safeParse(parsed);

      if (validated.success) {
        setActivePlan(validated.data);
        setParseError(null);
      } else {
        setParseError(
          `Generated plan has validation errors: ${validated.error.issues.map((i) => i.message).join(", ")}. You can edit it manually in the Test Builder.`,
        );
        // Still try to set it as active plan for manual editing
        if (parsed.version && parsed.id && parsed.name) {
          setActivePlan(parsed);
        }
      }
    } catch {
      setParseError(
        "Could not parse the AI output as valid JSON. Try rephrasing your request or edit the plan manually.",
      );
    }
  };

  if (!isAvailable) {
    return (
      <div className="rounded-lg border border-border bg-card p-6">
        <div className="flex items-start gap-3">
          <div className="text-2xl opacity-50">✨</div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">AI Script Generator</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Ollama is not detected. Install Ollama and pull a code model to generate test plans
              from natural language.
            </p>
            <code className="mt-2 block text-xs text-muted-foreground">
              ollama pull codestral:22b
            </code>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <h3 className="text-sm font-semibold text-foreground">AI Script Generator</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        Describe your test in plain English. The AI will generate a complete test plan.
      </p>

      {/* Input */}
      <div className="mt-4">
        <textarea
          value={userInput}
          onChange={(e) => setUserInput(e.target.value)}
          placeholder='e.g., "Load test my login API at /api/auth/login with 500 VUsers for 10 minutes, ramp up over 2 minutes, fail if error rate exceeds 1%"'
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          rows={3}
          disabled={isGenerating}
          maxLength={1000}
        />
      </div>

      {/* Actions */}
      <div className="mt-3 flex items-center gap-2">
        <button
          onClick={handleGenerate}
          disabled={isGenerating || !userInput.trim()}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {isGenerating ? "Generating..." : "Generate Test Plan"}
        </button>
        {isGenerating && (
          <button
            onClick={abort}
            className="rounded-md border border-input px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent"
          >
            Cancel
          </button>
        )}
        <span className="text-xs text-muted-foreground">Using {aiModelGeneration}</span>
      </div>

      {/* Errors */}
      {error && (
        <div className="mt-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      )}
      {parseError && (
        <div className="mt-3 rounded-md border border-yellow-500/30 bg-yellow-500/5 px-3 py-2 text-xs text-yellow-600 dark:text-yellow-400">
          {parseError}
        </div>
      )}

      {/* Streaming output preview */}
      {output && (
        <div className="mt-4 max-h-48 overflow-y-auto rounded-md bg-background p-3">
          <pre className="whitespace-pre-wrap text-xs text-muted-foreground">{output}</pre>
          {isGenerating && (
            <span className="inline-block h-3 w-1 animate-pulse bg-primary" />
          )}
        </div>
      )}
    </div>
  );
}
