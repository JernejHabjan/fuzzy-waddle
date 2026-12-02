import { expect, test } from "@playwright/test";
import { serviceDecisionFailure } from "./skirmish-ai-runtime-service-deadline";

test("the first eligible mill decision has a fixed failure boundary", () => {
  const tick = { tick: 20, decisionSequence: 1, appliedCommands: [] };
  const command = { commandId: "command-1", effectId: "effect:resource-service:forest:1" };
  expect(serviceDecisionFailure("build", tick, "forest")).toBe("required_mill_command_not_applied");
  expect(serviceDecisionFailure("build", { ...tick, appliedCommands: [command] }, "forest")).toBeNull();
  expect(serviceDecisionFailure("build", { ...tick, appliedCommands: [command] }, "other")).toBe(
    "required_mill_command_not_applied"
  );
  expect(serviceDecisionFailure("served_control", tick, "forest")).toBeNull();
  expect(serviceDecisionFailure("served_control", { ...tick, appliedCommands: [command] }, "forest")).toBe(
    "redundant_mill_command_applied"
  );
  expect(serviceDecisionFailure("build", { ...tick, decisionSequence: 0 }, "forest")).toBe("first_decision_missing");
  expect(serviceDecisionFailure("build", { ...tick, tick: 19 }, "forest")).toBeNull();
  expect(serviceDecisionFailure("build", { ...tick, tick: 2 }, "forest", 2)).toBe("required_mill_command_not_applied");
  expect(serviceDecisionFailure("build", { ...tick, tick: 2, appliedCommands: [command] }, "forest", 2)).toBeNull();
});
