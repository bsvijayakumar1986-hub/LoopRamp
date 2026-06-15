import { useState, useCallback, useRef } from "react";
import { useSettingsStore } from "@/stores/settingsStore";

interface OllamaGenerateOptions {
  model?: string;
  system?: string;
  temperature?: number;
  timeoutMs?: number;
}

interface UseOllamaReturn {
  /** Whether Ollama is available */
  isAvailable: boolean;
  /** Whether a generation is in progress */
  isGenerating: boolean;
  /** Current streamed output */
  output: string;
  /** Error message if generation failed */
  error: string | null;
  /** Generate a response from Ollama (streaming) */
  generate: (prompt: string, options?: OllamaGenerateOptions) => Promise<string>;
  /** Abort the current generation */
  abort: () => void;
  /** Reset output and error state */
  reset: () => void;
}

/**
 * Hook for interacting with the local Ollama REST API.
 * Supports streaming generation with abort capability.
 * All requests are made to localhost — no data leaves the machine.
 */
export function useOllama(): UseOllamaReturn {
  const { ollamaEndpoint, ollamaAvailable, aiModelAnalysis } = useSettingsStore();

  const [isGenerating, setIsGenerating] = useState(false);
  const [output, setOutput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const generate = useCallback(
    async (prompt: string, options?: OllamaGenerateOptions): Promise<string> => {
      if (!ollamaAvailable) {
        setError("Ollama is not available. Please install and start Ollama.");
        return "";
      }

      // Abort any existing generation
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      const model = options?.model ?? aiModelAnalysis;
      const timeoutMs = options?.timeoutMs ?? 60_000;

      // Set timeout
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      setIsGenerating(true);
      setOutput("");
      setError(null);

      let fullResponse = "";

      try {
        const response = await fetch(`${ollamaEndpoint}/api/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            prompt,
            system: options?.system,
            stream: true,
            options: {
              temperature: options?.temperature ?? 0.3,
            },
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Ollama returned ${response.status}: ${response.statusText}`);
        }

        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error("No response body stream available");
        }

        const decoder = new TextDecoder();

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split("\n").filter((line) => line.trim());

          for (const line of lines) {
            try {
              const parsed = JSON.parse(line) as { response?: string; done?: boolean };
              if (parsed.response) {
                fullResponse += parsed.response;
                setOutput(fullResponse);
              }
            } catch {
              // Skip malformed JSON lines
            }
          }
        }
      } catch (err) {
        if (err instanceof Error) {
          if (err.name === "AbortError") {
            setError("Generation was cancelled or timed out");
          } else {
            setError(err.message);
          }
        } else {
          setError("An unknown error occurred");
        }
      } finally {
        clearTimeout(timeoutId);
        setIsGenerating(false);
        abortControllerRef.current = null;
      }

      return fullResponse;
    },
    [ollamaEndpoint, ollamaAvailable, aiModelAnalysis],
  );

  const abort = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    setOutput("");
    setError(null);
  }, []);

  return {
    isAvailable: ollamaAvailable,
    isGenerating,
    output,
    error,
    generate,
    abort,
    reset,
  };
}
