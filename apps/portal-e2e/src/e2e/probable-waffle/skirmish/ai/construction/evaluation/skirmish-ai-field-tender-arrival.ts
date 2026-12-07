import { OrderType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import type { RuntimeMovement } from "../../navigation/skirmish-ai-runtime-movement";

type GrowthFact = Extract<AiRuntimeProductionFact, { kind: "field_growth" }>;

/** Join the actual assigned tender to its field-targeted native movement and physical endpoint. */
export function nativeFieldTenderArrival(
  movements: readonly RuntimeMovement[], growth: GrowthFact, completionSequence: number
): RuntimeMovement["observations"][number] | undefined {
  const tenderIds = new Set(growth.growth.tenders.map((tender) => tender.actorId).filter((id): id is string => !!id));
  for (const movement of movements) {
    const start = movement.observations[0];
    const order = start?.spatial.caller?.order;
    if (
      !start || start.sequence <= completionSequence || !movement.callerAttributed || movement.gaps.length ||
      movement.arrival !== "original_destination" || !tenderIds.has(start.spatial.source.actorId ?? "") ||
      start.spatial.caller?.caller !== "tending_movement" || order?.orderType !== OrderType.Gather ||
      order.target?.actorId !== growth.growth.field.actorId
    ) continue;
    const arrival = movement.observations.find((entry) =>
      entry.sequence > completionSequence &&
      ((entry.spatial.phase === "arrived" && movement.returned === "true") ||
        (entry.spatial.phase === "stopped" && movement.returned === "false"))
    );
    if (arrival) return arrival;
  }
  return undefined;
}
