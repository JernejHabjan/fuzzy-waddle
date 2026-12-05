import { environment } from "@fuzzy-waddle/environments/environment";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../../../../../core/probable-waffle.scene";
import type { AiBrainBoundaryHooks } from
  "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/brain/ai-brain-boundary-hooks";
import { projectAiDebugSnapshot } from
  "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/debug/project-ai-debug-snapshot";
import { readAiRuntimeSceneConfig } from "../../browser/ai-runtime-scene-config";
import type { AiRuntimeBrainFault } from "../../authority/controls/ai-runtime-brain-fault";
import { AI_RUNTIME_PROPOSAL_ORDER_EVENT, type AiRuntimeProposalOrder } from "../../authority/controls/ai-runtime-proposal-order";
import { AI_RUNTIME_ARBITRATION_INPUT_EVENT, type AiRuntimeArbitrationInput } from "../../authority/controls/ai-runtime-arbitration-input";
import { createAiRuntimePaidNeighborGate } from "./ai-runtime-paid-neighbor-gate";

export const AI_RUNTIME_BRAIN_FAULT_EVENT = "ai-runtime-brain-fault";

/** No ambient/global hook: the controller owns this finite wrapper, disposed with its brain/scene. */
export function createAiRuntimeBrainHooks(scene: ProbableWaffleScene, playerNumber: number | undefined): AiBrainBoundaryHooks | undefined {
  if (environment.production || typeof window === "undefined") return undefined;
  const preset = readAiRuntimeSceneConfig(scene.game)?.presetWorld, fault = preset?.brainFault, order = preset?.proposalOrder;
  if (playerNumber !== 2 || !fault && !order && !preset?.stagedPaidNeighbor) return undefined;
  const deferDecision = preset?.stagedPaidNeighbor ? createAiRuntimePaidNeighborGate(scene, preset) : undefined;
  let active = true, emitted = 0;
  let recordedOrder = false;
  let arbitrationSamples = 0;
  let arbitrationOverflow = false;
  scene.events.once("shutdown", () => { active = false; });
  const applies = (tick: number) => active && !!fault && tick >= fault.fromTick && tick <= fault.throughTick;
  const record = (tick: number, owner: string) => {
    if (!fault) throw new Error("ai_runtime_brain_fault_not_configured");
    if (++emitted > 128) throw new Error("ai_runtime_brain_fault_evidence_overflow");
    scene.events.emit(AI_RUNTIME_BRAIN_FAULT_EVENT, { tick, playerNumber: fault.playerNumber, owner, kind: fault.kind });
  };
  return {
    ...(deferDecision ? { deferDecision } : {}),
    orderProposals: (proposals, tick, input) => {
      if (!active || !order) return proposals;
      const intents = order === "reverse" ? [...proposals].reverse() : proposals;
      const constructionNames = new Set(proposals.flatMap((intent) => intent.kind === "construct" ? [intent.objectName] : []));
      if (!recordedOrder && constructionNames.has(ObjectNames.Field) && constructionNames.size >= 2) {
        if (proposals.length > 128) throw new Error("ai_runtime_proposal_order_evidence_overflow");
        recordedOrder = true;
        scene.events.emit(AI_RUNTIME_PROPOSAL_ORDER_EVENT, { playerNumber: 2, tick, managerId: "arbitration",
          order, before: proposals.map((intent) => intent.intentId),
          after: intents.map((intent) => intent.intentId) } satisfies AiRuntimeProposalOrder);
      }
      if (recordedOrder && input && !arbitrationOverflow && scene.events.listenerCount(AI_RUNTIME_ARBITRATION_INPUT_EVENT)) {
        let bounded = ++arbitrationSamples <= 64 && intents.length <= 128 && input.preDecisions.length <= 256 &&
          input.observation.actors.length <= 256 && input.state.reservations.length <= 512;
        try { bounded &&= JSON.stringify({ input, proposals: intents }).length <= 262_144; }
        catch { bounded = false; }
        if (!bounded) arbitrationOverflow = true;
        try {
          scene.events.emit(AI_RUNTIME_ARBITRATION_INPUT_EVENT, bounded
            ? { playerNumber: 2, tick, status: "captured", input, proposals: intents } satisfies AiRuntimeArbitrationInput
            : { playerNumber: 2, tick, status: "overflow" } satisfies AiRuntimeArbitrationInput);
        } catch { arbitrationOverflow = true; }
      }
      return intents;
    },
    assertAuthority: (observation) => {
      if (fault?.kind !== "mandatory" || !applies(observation.tick)) return;
      record(observation.tick, "authority");
      throw new Error("ai_runtime_mandatory_fault");
    },
    propose: (manager, observation, state) => {
      // Macro owns native economy proposals. Corrupt its actual output, never manufacture a substitute intent.
      if (!fault || !applies(observation.tick) || !manager.managerId.includes("macro") ||
          fault.kind === "debug" || fault.kind === "mandatory") return manager.propose(observation, state);
      if (fault.kind === "throw") {
        record(observation.tick, manager.managerId);
        throw new Error("ai_runtime_optional_fault");
      }
      const batch = manager.propose(observation, state);
      const original = batch.intents.find((intent) => fault.kind === "nan" || intent.claims.some((claim) => claim.kind === "resource"));
      if (!original) return batch;
      record(observation.tick, manager.managerId);
      return { ...batch, intents: batch.intents.map((intent) => intent !== original ? intent : fault.kind === "nan"
        ? { ...intent, utility: Number.NaN } : { ...intent, claims: intent.claims.map((claim) =>
          claim.kind === "resource" ? { ...claim, amount: -1 } : claim) }) };
    },
    projectDebug: (observation, state, decisions, batches) => {
      if (fault?.kind === "debug" && applies(observation.tick)) {
        record(observation.tick, "debug_projection");
        throw new Error("ai_runtime_debug_fault");
      }
      return projectAiDebugSnapshot(observation, state, decisions, batches);
    }
  };
}

/** Explanatory injection record only; independent native application is still required by the scenario reader. */
export type AiRuntimeBrainFaultEvent = Readonly<{
  tick: number; playerNumber: number; owner: string; kind: AiRuntimeBrainFault["kind"];
}>;
