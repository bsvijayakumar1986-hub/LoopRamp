import { useSettingsStore } from "@/stores/settingsStore";

export function Settings() {
  const {
    theme,
    ollamaEndpoint,
    aiModelGeneration,
    aiModelAnalysis,
    metricsPort,
    ollamaAvailable,
    availableModels,
    updateSetting,
    checkOllamaStatus,
  } = useSettingsStore();

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure Loop Ramp preferences
        </p>
      </div>

      {/* Appearance */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Appearance</h2>
        <div className="rounded-lg border border-border bg-card p-4">
          <label htmlFor="theme-select" className="text-sm font-medium text-foreground">
            Theme
          </label>
          <select
            id="theme-select"
            value={theme}
            onChange={(e) => updateSetting("theme", e.target.value as "dark" | "light" | "system")}
            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="dark">Dark</option>
            <option value="light">Light</option>
            <option value="system">System</option>
          </select>
        </div>
      </section>

      {/* AI Configuration */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">AI Configuration</h2>
        <div className="rounded-lg border border-border bg-card p-4 space-y-4">
          {/* Ollama Status */}
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-foreground">Ollama Status</p>
              <p className="text-xs text-muted-foreground">
                {ollamaAvailable
                  ? `Connected — ${availableModels.length} model(s) available`
                  : "Not detected. AI features will be disabled."}
              </p>
            </div>
            <button
              onClick={() => checkOllamaStatus()}
              className="rounded-md border border-input px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            >
              Check
            </button>
          </div>

          {/* Ollama Endpoint */}
          <div>
            <label htmlFor="ollama-endpoint" className="text-sm font-medium text-foreground">
              Ollama Endpoint
            </label>
            <input
              id="ollama-endpoint"
              type="url"
              value={ollamaEndpoint}
              onChange={(e) => updateSetting("ollamaEndpoint", e.target.value)}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              placeholder="http://localhost:11434"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              All AI processing runs locally. No data leaves your machine.
            </p>
          </div>

          {/* Model Selection */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="model-gen" className="text-sm font-medium text-foreground">
                Generation Model
              </label>
              <input
                id="model-gen"
                type="text"
                value={aiModelGeneration}
                onChange={(e) => updateSetting("aiModelGeneration", e.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="codestral:22b"
              />
            </div>
            <div>
              <label htmlFor="model-analysis" className="text-sm font-medium text-foreground">
                Analysis Model
              </label>
              <input
                id="model-analysis"
                type="text"
                value={aiModelAnalysis}
                onChange={(e) => updateSetting("aiModelAnalysis", e.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="llama3.1:8b"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Engine Configuration */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">Engine</h2>
        <div className="rounded-lg border border-border bg-card p-4 space-y-4">
          <div>
            <label htmlFor="metrics-port" className="text-sm font-medium text-foreground">
              Metrics Port
            </label>
            <input
              id="metrics-port"
              type="number"
              value={metricsPort}
              onChange={(e) => updateSetting("metricsPort", parseInt(e.target.value) || 7700)}
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              min={1024}
              max={65535}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Port for the Go engine SSE metrics stream (default: 7700)
            </p>
          </div>
        </div>
      </section>

      {/* Security Notice */}
      <section className="rounded-lg border border-border bg-card p-4">
        <h3 className="text-sm font-semibold text-foreground">Security & Privacy</h3>
        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
          <li>• All data is stored locally in SQLite — nothing leaves your machine</li>
          <li>• AI models run entirely via Ollama on localhost</li>
          <li>• No telemetry, no analytics, no external API calls</li>
          <li>• APRA CPS 234 and Australian Privacy Act compliant by design</li>
          <li>• TLS verification enabled by default for all test targets</li>
        </ul>
      </section>
    </div>
  );
}
