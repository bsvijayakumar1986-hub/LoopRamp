import { create } from "zustand";

interface SettingsState {
  /** UI theme */
  theme: "dark" | "light" | "system";
  /** Ollama API endpoint */
  ollamaEndpoint: string;
  /** Preferred AI model for script generation */
  aiModelGeneration: string;
  /** Preferred AI model for analysis */
  aiModelAnalysis: string;
  /** Go engine metrics port */
  metricsPort: number;
  /** Default data directory for test plans and results */
  dataDirectory: string;
  /** Whether to auto-connect SSE on app start */
  autoConnectMetrics: boolean;
  /** Maximum metrics history points */
  maxMetricsHistory: number;
  /** Whether Ollama is available */
  ollamaAvailable: boolean;
  /** Available Ollama models */
  availableModels: string[];
}

interface SettingsActions {
  /** Update a single setting */
  updateSetting: <K extends keyof SettingsState>(key: K, value: SettingsState[K]) => void;
  /** Check Ollama availability */
  checkOllamaStatus: () => Promise<void>;
  /** Load settings from persistent storage */
  loadSettings: () => Promise<void>;
  /** Save settings to persistent storage */
  saveSettings: () => Promise<void>;
}

type SettingsStore = SettingsState & SettingsActions;

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  theme: "dark",
  ollamaEndpoint: "http://localhost:11434",
  aiModelGeneration: "codestral:22b",
  aiModelAnalysis: "llama3.1:8b",
  metricsPort: 7700,
  dataDirectory: "",
  autoConnectMetrics: true,
  maxMetricsHistory: 300,
  ollamaAvailable: false,
  availableModels: [],

  updateSetting: (key, value) => {
    set({ [key]: value });
  },

  checkOllamaStatus: async () => {
    const { ollamaEndpoint } = get();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const response = await fetch(`${ollamaEndpoint}/api/tags`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const data = (await response.json()) as { models?: Array<{ name: string }> };
        const models = data.models?.map((m) => m.name) ?? [];
        set({ ollamaAvailable: true, availableModels: models });
      } else {
        set({ ollamaAvailable: false, availableModels: [] });
      }
    } catch {
      set({ ollamaAvailable: false, availableModels: [] });
    }
  },

  loadSettings: async () => {
    // TODO: Load from Tauri persistent storage
  },

  saveSettings: async () => {
    // TODO: Save via Tauri command
  },
}));
