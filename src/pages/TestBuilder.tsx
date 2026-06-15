import { useTestStore } from "@/stores/testStore";
import { useTestRunner } from "@/hooks/useTestRunner";
import { ScriptGenerator } from "@/components/ai/ScriptGenerator";
import { StepEditor } from "@/components/test-builder/StepEditor";
import { LoadProfilePreview } from "@/components/test-builder/LoadProfilePreview";
import { useEffect } from "react";
import { type PageId } from "@/app/App";
import { type TestStep } from "@/types/testPlan";

interface TestBuilderProps {
  onNavigate: (page: PageId) => void;
}

export function TestBuilder({ onNavigate }: TestBuilderProps) {
  const { activePlan, createNewPlan, updateActivePlan, saveActivePlan } = useTestStore();
  const { startRun, isTransitioning } = useTestRunner();

  useEffect(() => {
    if (!activePlan) {
      createNewPlan();
    }
  }, [activePlan, createNewPlan]);

  const handleRunTest = async () => {
    if (!activePlan) return;
    saveActivePlan();
    await startRun(activePlan);
    onNavigate("live-run");
  };

  if (!activePlan) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-muted-foreground">Initializing test builder...</p>
      </div>
    );
  }

  const addStep = (scenarioIndex: number) => {
    const scenarios = [...activePlan.scenarios];
    const scenario = scenarios[scenarioIndex];
    if (!scenario) return;
    const newStep: TestStep = {
      name: `Step ${scenario.steps.length + 1}`,
      method: "GET",
      path: "/",
      assertions: [{ type: "status", value: 200 }],
    };
    scenarios[scenarioIndex] = {
      ...scenario,
      steps: [...scenario.steps, newStep],
    };
    updateActivePlan({ scenarios });
  };

  const updateStep = (scenarioIndex: number, stepIndex: number, updated: TestStep) => {
    const scenarios = [...activePlan.scenarios];
    const scenario = scenarios[scenarioIndex];
    if (!scenario) return;
    const steps = [...scenario.steps];
    steps[stepIndex] = updated;
    scenarios[scenarioIndex] = { ...scenario, steps };
    updateActivePlan({ scenarios });
  };

  const removeStep = (scenarioIndex: number, stepIndex: number) => {
    const scenarios = [...activePlan.scenarios];
    const scenario = scenarios[scenarioIndex];
    if (!scenario || scenario.steps.length <= 1) return; // Keep at least one step
    const steps = scenario.steps.filter((_, i) => i !== stepIndex);
    scenarios[scenarioIndex] = { ...scenario, steps };
    updateActivePlan({ scenarios });
  };

  const addStage = () => {
    const stages = [...activePlan.loadProfile.stages, { duration: "1m", target: 100 }];
    updateActivePlan({ loadProfile: { ...activePlan.loadProfile, stages } });
  };

  const removeStage = (index: number) => {
    if (activePlan.loadProfile.stages.length <= 1) return;
    const stages = activePlan.loadProfile.stages.filter((_, i) => i !== index);
    updateActivePlan({ loadProfile: { ...activePlan.loadProfile, stages } });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Test Builder</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Design your performance test visually
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={saveActivePlan}
            className="rounded-md border border-input px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Save Plan
          </button>
          <button
            onClick={handleRunTest}
            disabled={isTransitioning}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {isTransitioning ? "Starting..." : "▶ Run Test"}
          </button>
        </div>
      </div>

      {/* Test Name & Description */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="test-name" className="text-sm font-medium text-foreground">
            Test Name
          </label>
          <input
            id="test-name"
            type="text"
            value={activePlan.name}
            onChange={(e) => updateActivePlan({ name: e.target.value })}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            placeholder="e.g., Login API Stress Test"
            maxLength={256}
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="target-url" className="text-sm font-medium text-foreground">
            Target Base URL
          </label>
          <input
            id="target-url"
            type="url"
            value={activePlan.target.baseUrl}
            onChange={(e) =>
              updateActivePlan({
                target: { ...activePlan.target, baseUrl: e.target.value },
              })
            }
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            placeholder="https://api.example.com"
          />
        </div>
      </div>

      {/* Load Profile */}
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-foreground">Load Profile</h3>
          <select
            value={activePlan.loadProfile.type}
            onChange={(e) =>
              updateActivePlan({
                loadProfile: {
                  ...activePlan.loadProfile,
                  type: e.target.value as "constant" | "ramp_up" | "step_up" | "spike" | "custom",
                },
              })
            }
            className="rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            aria-label="Load profile type"
          >
            <option value="constant">Constant</option>
            <option value="ramp_up">Ramp Up</option>
            <option value="step_up">Step Up</option>
            <option value="spike">Spike</option>
            <option value="custom">Custom</option>
          </select>
        </div>

        {/* Stages */}
        <div className="mt-3 space-y-2">
          {activePlan.loadProfile.stages.map((stage, index) => (
            <div key={index} className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground w-8">#{index + 1}</span>
              <input
                type="text"
                value={stage.duration}
                onChange={(e) => {
                  const stages = [...activePlan.loadProfile.stages];
                  stages[index] = { ...stage, duration: e.target.value };
                  updateActivePlan({
                    loadProfile: { ...activePlan.loadProfile, stages },
                  });
                }}
                className="w-20 rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                placeholder="5m"
                aria-label={`Stage ${index + 1} duration`}
              />
              <span className="text-xs text-muted-foreground">→</span>
              <input
                type="number"
                value={stage.target}
                onChange={(e) => {
                  const stages = [...activePlan.loadProfile.stages];
                  stages[index] = { ...stage, target: parseInt(e.target.value) || 0 };
                  updateActivePlan({
                    loadProfile: { ...activePlan.loadProfile, stages },
                  });
                }}
                className="w-20 rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                min={0}
                max={100000}
                aria-label={`Stage ${index + 1} target VUsers`}
              />
              <span className="text-xs text-muted-foreground">VUsers</span>
              {activePlan.loadProfile.stages.length > 1 && (
                <button
                  onClick={() => removeStage(index)}
                  className="ml-auto text-xs text-muted-foreground hover:text-destructive"
                  aria-label={`Remove stage ${index + 1}`}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          <button
            onClick={addStage}
            className="text-xs text-primary hover:underline"
          >
            + Add Stage
          </button>
        </div>

        {/* Load profile visual preview */}
        <LoadProfilePreview profile={activePlan.loadProfile} />
      </div>

      {/* Scenarios */}
      <div className="rounded-lg border border-border bg-card p-4">
        <h3 className="text-sm font-semibold text-foreground">Scenarios</h3>
        {activePlan.scenarios.map((scenario, sIndex) => (
          <div key={sIndex} className="mt-4 space-y-3 border-l-2 border-primary/30 pl-4">
            {/* Scenario name & weight */}
            <div className="flex items-center gap-3">
              <input
                type="text"
                value={scenario.name}
                onChange={(e) => {
                  const scenarios = [...activePlan.scenarios];
                  scenarios[sIndex] = { ...scenario, name: e.target.value };
                  updateActivePlan({ scenarios });
                }}
                className="flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                aria-label={`Scenario ${sIndex + 1} name`}
              />
              <div className="flex items-center gap-1">
                <label className="text-xs text-muted-foreground">Weight:</label>
                <input
                  type="number"
                  value={scenario.weight}
                  onChange={(e) => {
                    const scenarios = [...activePlan.scenarios];
                    scenarios[sIndex] = { ...scenario, weight: parseInt(e.target.value) || 1 };
                    updateActivePlan({ scenarios });
                  }}
                  className="w-14 rounded border border-input bg-background px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  min={1}
                  max={100}
                  aria-label={`Scenario ${sIndex + 1} weight`}
                />
              </div>
            </div>

            {/* Steps */}
            <div className="space-y-2">
              {scenario.steps.map((step, stepIndex) => (
                <StepEditor
                  key={stepIndex}
                  step={step}
                  index={stepIndex}
                  onChange={(updated) => updateStep(sIndex, stepIndex, updated)}
                  onRemove={() => removeStep(sIndex, stepIndex)}
                />
              ))}
              <button
                onClick={() => addStep(sIndex)}
                className="w-full rounded-md border border-dashed border-border py-2 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary"
              >
                + Add Step
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Thresholds */}
      <div className="rounded-lg border border-border bg-card p-4">
        <h3 className="text-sm font-semibold text-foreground">Pass/Fail Thresholds</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Define criteria for CI/CD pipeline gates. Test fails if any threshold is breached.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div>
            <label className="text-xs text-muted-foreground">Max Error Rate</label>
            <div className="mt-1 flex items-center gap-1">
              <input
                type="number"
                value={(activePlan.thresholds?.errorRate?.value ?? 0.01) * 100}
                onChange={(e) =>
                  updateActivePlan({
                    thresholds: {
                      ...activePlan.thresholds,
                      errorRate: { operator: "lt", value: parseFloat(e.target.value) / 100 },
                    },
                  })
                }
                className="w-20 rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                min={0}
                max={100}
                step={0.1}
                aria-label="Maximum error rate percentage"
              />
              <span className="text-xs text-muted-foreground">%</span>
            </div>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Max P95 Latency</label>
            <div className="mt-1 flex items-center gap-1">
              <input
                type="number"
                value={activePlan.thresholds?.p95ResponseTime?.value ?? 2000}
                onChange={(e) =>
                  updateActivePlan({
                    thresholds: {
                      ...activePlan.thresholds,
                      p95ResponseTime: { operator: "lt", value: parseInt(e.target.value) || 2000 },
                    },
                  })
                }
                className="w-24 rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                min={100}
                max={300000}
                aria-label="Maximum P95 latency in milliseconds"
              />
              <span className="text-xs text-muted-foreground">ms</span>
            </div>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Max P99 Latency</label>
            <div className="mt-1 flex items-center gap-1">
              <input
                type="number"
                value={activePlan.thresholds?.p99ResponseTime?.value ?? 5000}
                onChange={(e) =>
                  updateActivePlan({
                    thresholds: {
                      ...activePlan.thresholds,
                      p99ResponseTime: { operator: "lt", value: parseInt(e.target.value) || 5000 },
                    },
                  })
                }
                className="w-24 rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                min={100}
                max={300000}
                aria-label="Maximum P99 latency in milliseconds"
              />
              <span className="text-xs text-muted-foreground">ms</span>
            </div>
          </div>
        </div>
      </div>

      {/* AI Script Generator */}
      <ScriptGenerator />
    </div>
  );
}
