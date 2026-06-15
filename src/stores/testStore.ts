import { create } from "zustand";
import { type TestPlan } from "@/types/testPlan";
import { generateId } from "@/lib/utils";

/** Whether we're running inside Tauri */
const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

interface TestStoreState {
  /** All saved test plans */
  plans: TestPlan[];
  /** Currently active/editing test plan */
  activePlan: TestPlan | null;
  /** Loading state */
  isLoading: boolean;
  /** Error message */
  error: string | null;
}

interface TestStoreActions {
  /** Create a new empty test plan and set it as active */
  createNewPlan: () => void;
  /** Set the active plan for editing */
  setActivePlan: (plan: TestPlan | null) => void;
  /** Update the active plan (partial update) */
  updateActivePlan: (updates: Partial<TestPlan>) => void;
  /** Save the active plan to the plans list and persist */
  saveActivePlan: () => void;
  /** Delete a plan by ID */
  deletePlan: (id: string) => void;
  /** Load plans from storage (Tauri command) */
  loadPlans: () => Promise<void>;
  /** Clear any error */
  clearError: () => void;
}

type TestStore = TestStoreState & TestStoreActions;

const createEmptyPlan = (): TestPlan => {
  const now = Date.now();
  return {
    version: "1.0",
    id: generateId(),
    name: "New Test Plan",
    description: "",
    target: {
      baseUrl: "https://",
      defaultHeaders: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      tlsVerify: true,
      timeout: 30_000,
    },
    loadProfile: {
      type: "ramp_up",
      stages: [
        { duration: "1m", target: 100 },
        { duration: "5m", target: 100 },
        { duration: "30s", target: 0 },
      ],
    },
    scenarios: [
      {
        name: "Default Scenario",
        weight: 100,
        thinkTime: { type: "gaussian", mean: 2000, stddev: 500 },
        steps: [
          {
            name: "GET Request",
            method: "GET",
            path: "/",
            assertions: [{ type: "status", value: 200 }],
          },
        ],
      },
    ],
    thresholds: {
      errorRate: { operator: "lt", value: 0.01 },
      p95ResponseTime: { operator: "lt", value: 2000 },
    },
    metadata: {
      createdAt: now,
      updatedAt: now,
      tags: [],
    },
  };
};

export const useTestStore = create<TestStore>((set, get) => ({
  plans: [],
  activePlan: null,
  isLoading: false,
  error: null,

  createNewPlan: () => {
    const plan = createEmptyPlan();
    set({ activePlan: plan });
  },

  setActivePlan: (plan) => {
    set({ activePlan: plan });
  },

  updateActivePlan: (updates) => {
    const { activePlan } = get();
    if (!activePlan) return;

    const updated: TestPlan = {
      ...activePlan,
      ...updates,
      metadata: {
        ...activePlan.metadata,
        updatedAt: Date.now(),
        createdAt: activePlan.metadata?.createdAt ?? Date.now(),
      },
    };
    set({ activePlan: updated });
  },

  saveActivePlan: () => {
    const { activePlan, plans } = get();
    if (!activePlan) return;

    const existingIndex = plans.findIndex((p) => p.id === activePlan.id);
    const updatedPlans =
      existingIndex >= 0
        ? plans.map((p, i) => (i === existingIndex ? activePlan : p))
        : [...plans, activePlan];

    set({ plans: updatedPlans });

    // Persist via Tauri or localStorage
    persistPlan(activePlan);
  },

  deletePlan: (id) => {
    const { plans, activePlan } = get();
    set({
      plans: plans.filter((p) => p.id !== id),
      activePlan: activePlan?.id === id ? null : activePlan,
    });
    deletePersisted(id);
  },

  loadPlans: async () => {
    set({ isLoading: true, error: null });
    try {
      const plans = await loadPersistedPlans();
      set({ plans, isLoading: false });
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : "Failed to load test plans",
      });
    }
  },

  clearError: () => set({ error: null }),
}));

// ─── Persistence Layer ──────────────────────────────────────────────────────

const STORAGE_KEY = "loopramp_plans";

async function persistPlan(plan: TestPlan): Promise<void> {
  if (isTauri) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("save_test_plan", { planJson: JSON.stringify(plan) });
    } catch (err) {
      console.error("[testStore] Failed to persist plan via Tauri:", err);
      // Fallback to localStorage
      persistToLocalStorage(plan);
    }
  } else {
    persistToLocalStorage(plan);
  }
}

async function deletePersisted(id: string): Promise<void> {
  if (isTauri) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("delete_test_plan", { id });
    } catch {
      // Fallback: remove from localStorage
      deleteFromLocalStorage(id);
    }
  } else {
    deleteFromLocalStorage(id);
  }
}

async function loadPersistedPlans(): Promise<TestPlan[]> {
  if (isTauri) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const summaries = await invoke<Array<{ id: string }>>("list_test_plans");
      const plans: TestPlan[] = [];
      for (const summary of summaries) {
        const json = await invoke<string>("get_test_plan", { id: summary.id });
        try {
          plans.push(JSON.parse(json) as TestPlan);
        } catch {
          // Skip malformed plans
        }
      }
      return plans;
    } catch {
      // Fallback to localStorage
      return loadFromLocalStorage();
    }
  }
  return loadFromLocalStorage();
}

function persistToLocalStorage(plan: TestPlan): void {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    const plans: TestPlan[] = stored ? JSON.parse(stored) : [];
    const idx = plans.findIndex((p) => p.id === plan.id);
    if (idx >= 0) {
      plans[idx] = plan;
    } else {
      plans.push(plan);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plans));
  } catch {
    // Storage full or unavailable
  }
}

function deleteFromLocalStorage(id: string): void {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return;
    const plans: TestPlan[] = JSON.parse(stored);
    const filtered = plans.filter((p) => p.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // Ignore
  }
}

function loadFromLocalStorage(): TestPlan[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    return JSON.parse(stored) as TestPlan[];
  } catch {
    return [];
  }
}
