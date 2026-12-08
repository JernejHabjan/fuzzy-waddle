import { expect, test } from "@playwright/test";
import { OrderType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import { nativeFinishAttackCommand } from "./skirmish-ai-native-finish-command";
import { finishCommandFixture } from "./skirmish-ai-native-finish-command-fixture";

test("STRAT-08 joins a core attack and an approach attack to their own applied pawn order", () => {
  for (const approach of [false, true]) {
    const f = finishCommandFixture(approach);
    const context = { capture: f.capture, facts: f.facts } as unknown as ReturnType<typeof nativeScenarioContext>;
    expect(nativeFinishAttackCommand(context, "target", "attacker", 10)).toBe(true);
    expect(nativeFinishAttackCommand(context, "other", "attacker", 10)).toBe(false);
    expect(nativeFinishAttackCommand(context, "target", "other", 10)).toBe(false);
    expect(nativeFinishAttackCommand({ ...context, capture: { ...f.capture,
      facts: f.capture.facts.filter((fact) => fact.kind !== "outcome" || fact.outcome.kind !== "applied")
    } }, "target", "attacker", 10)).toBe(false);
    expect(nativeFinishAttackCommand({ ...context, capture: { ...f.capture,
      facts: f.capture.facts.map((fact) => fact.kind === "outcome" && fact.outcome.kind === "applied"
        ? { ...fact, sequence: 11 } : fact)
    } }, "target", "attacker", 10)).toBe(false);
    expect(nativeFinishAttackCommand({ ...context, capture: { ...f.capture,
      facts: f.capture.facts.map((fact) => fact.kind === "decision_selected" && fact.decision.missionState
        ? { ...fact, decision: { ...fact.decision, missionState: { ...fact.decision.missionState,
          squads: fact.decision.missionState.squads.map((squad) => ({ ...squad, objectiveId: "other" })) } } }
        : fact)
    } }, "target", "attacker", 10)).toBe(false);
    expect(nativeFinishAttackCommand({ ...context, facts: f.facts.map((fact) =>
      fact.kind === "native_combat" && fact.operation.kind === "attack_requested"
        ? { ...fact, operation: { ...fact.operation, currentOrder: null } } : fact
    ) }, "target", "attacker", 10)).toBe(false);
    expect(nativeFinishAttackCommand({ ...context, facts: f.facts.map((fact) =>
      fact.kind === "native_combat" && fact.operation.kind === "attack_requested"
        ? { ...fact, operation: { ...fact.operation, currentOrder: {
          orderType: OrderType.Attack, targetsAttack: false, commandContext: f.commandContext
        } } } : fact
    ) }, "target", "attacker", 10)).toBe(false);
    expect(nativeFinishAttackCommand({ ...context, facts: f.facts.map((fact) =>
      fact.kind === "native_combat" && fact.operation.kind === "attack_requested"
        ? { ...fact, operation: { ...fact.operation, currentOrder: {
          orderType: OrderType.Attack, targetsAttack: true, commandContext: { ...f.commandContext,
            execution: { ...f.commandContext.execution, commandId: "stale" } }
        } } } : fact
    ) }, "target", "attacker", 10)).toBe(false);
  }
});
