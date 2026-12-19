import type { ProbableWaffleScene } from "../../../../../core/probable-waffle.scene";
import { AI_DECISION_DISPATCH_EVENT, type AiDecisionDispatchEvent } from "../../../commands/ai-decision-dispatch-event";
import type { AiRuntimeUnspentClaims } from "../claims/ai-runtime-unspent-claims";
import type { AiRuntimeProductionFact } from "../../production/lifecycle/ai-runtime-production-fact";
import type { AiRuntimeTacticalBoundary } from "../../combat/ai-runtime-tactical-boundary";
import { captureAiRuntimeTacticalBoundary } from "../../combat/capture-ai-runtime-tactical-boundary";

/** Existing root-capture listeners retain selection-before-dispatch order and detach as one owned subscription. */
export function installAiRuntimeDecisionCapture(
  scene: ProbableWaffleScene, claims: AiRuntimeUnspentClaims,
  boundary: (player: number) => Pick<AiRuntimeProductionFact, "sequence" | "tick" | "playerNumber">,
  append: (fact: AiRuntimeProductionFact) => void, lose: (reason: string) => void, combat: boolean
): () => void {
  let active = true;
  const decision = (value: AiDecisionDispatchEvent) => {
    if (!active) return;
    const unspentClaimsBeforeSelection = claims.snapshot(value.identity.playerNumber);
    claims.observeDecision(value);
    let tacticalBoundary: AiRuntimeTacticalBoundary | undefined;
    if (combat) {
      try { tacticalBoundary = captureAiRuntimeTacticalBoundary(scene, value); }
      catch (error: unknown) {
        const detail = error instanceof Error ? `${error.name}:${error.message}` : typeof error;
        lose(`tactical_boundary_reader_failed:${detail.replace(/[\r\n\t]/g, " ").slice(0, 160)}`);
      }
    }
    append({ ...boundary(value.identity.playerNumber), kind: "decision_selected", decision: value,
      ...(tacticalBoundary ? { tacticalBoundary } : {}), unspentClaimsBeforeSelection });
  };
  scene.events.on(AI_DECISION_DISPATCH_EVENT, decision);
  return () => {
    active = false;
    scene.events.off(AI_DECISION_DISPATCH_EVENT, decision);
  };
}
