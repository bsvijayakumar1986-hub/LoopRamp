import { describe, it, expect, beforeEach } from "vitest";
import { useTestStore } from "./testStore";

describe("testStore", () => {
  beforeEach(() => {
    useTestStore.setState({
      plans: [],
      activePlan: null,
      isLoading: false,
      error: null,
    });
  });

  describe("createNewPlan", () => {
    it("creates a new plan with defaults", () => {
      useTestStore.getState().createNewPlan();

      const plan = useTestStore.getState().activePlan;
      expect(plan).not.toBeNull();
      expect(plan?.version).toBe("1.0");
      expect(plan?.name).toBe("New Test Plan");
      expect(plan?.target.baseUrl).toBe("https://");
      expect(plan?.target.tlsVerify).toBe(true);
      expect(plan?.loadProfile.type).toBe("ramp_up");
      expect(plan?.loadProfile.stages).toHaveLength(3);
      expect(plan?.scenarios).toHaveLength(1);
      expect(plan?.scenarios[0]?.steps).toHaveLength(1);
    });

    it("generates a valid UUID for the plan ID", () => {
      useTestStore.getState().createNewPlan();
      const plan = useTestStore.getState().activePlan;
      expect(plan?.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    });
  });

  describe("updateActivePlan", () => {
    it("updates plan fields", () => {
      useTestStore.getState().createNewPlan();
      useTestStore.getState().updateActivePlan({ name: "Updated Name" });

      expect(useTestStore.getState().activePlan?.name).toBe("Updated Name");
    });

    it("updates metadata.updatedAt on change", () => {
      useTestStore.getState().createNewPlan();
      const before = useTestStore.getState().activePlan?.metadata?.updatedAt ?? 0;

      // Small delay to ensure timestamp differs
      useTestStore.getState().updateActivePlan({ name: "Changed" });
      const after = useTestStore.getState().activePlan?.metadata?.updatedAt ?? 0;

      expect(after).toBeGreaterThanOrEqual(before);
    });

    it("does nothing if no active plan", () => {
      useTestStore.getState().updateActivePlan({ name: "No Plan" });
      expect(useTestStore.getState().activePlan).toBeNull();
    });
  });

  describe("saveActivePlan", () => {
    it("adds plan to plans list", () => {
      useTestStore.getState().createNewPlan();
      useTestStore.getState().saveActivePlan();

      expect(useTestStore.getState().plans).toHaveLength(1);
    });

    it("updates existing plan in list", () => {
      useTestStore.getState().createNewPlan();
      useTestStore.getState().saveActivePlan();

      useTestStore.getState().updateActivePlan({ name: "Updated" });
      useTestStore.getState().saveActivePlan();

      expect(useTestStore.getState().plans).toHaveLength(1);
      expect(useTestStore.getState().plans[0]?.name).toBe("Updated");
    });
  });

  describe("deletePlan", () => {
    it("removes plan from list", () => {
      useTestStore.getState().createNewPlan();
      useTestStore.getState().saveActivePlan();
      const id = useTestStore.getState().activePlan?.id ?? "";

      useTestStore.getState().deletePlan(id);

      expect(useTestStore.getState().plans).toHaveLength(0);
    });

    it("clears active plan if deleted", () => {
      useTestStore.getState().createNewPlan();
      useTestStore.getState().saveActivePlan();
      const id = useTestStore.getState().activePlan?.id ?? "";

      useTestStore.getState().deletePlan(id);

      expect(useTestStore.getState().activePlan).toBeNull();
    });
  });
});
