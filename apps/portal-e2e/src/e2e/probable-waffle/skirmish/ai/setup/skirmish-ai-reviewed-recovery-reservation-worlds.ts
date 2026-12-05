import type { RuntimeVariant } from "./skirmish-ai-runtime-variant";

/** Approved physical scope for this design. Component and deferred legacy branches do not count as worlds. */
export function reviewedRecoveryReservationBranches(id: string): readonly string[] | undefined {
  switch (id) {
    case "H-01": return ["persistent"];
    case "H-05": return ["cancelled"];
    case "H-11": return ["bootstrap"];
    case "H-12": return ["paid_neighbor", "permuted"];
    default: return undefined;
  }
}

/** The last simulation advance seals the preceding native fact tick. */
export function reviewedRecoveryReservationProofTick(variant: RuntimeVariant): number | undefined {
  const capture = variant.deadlines?.captureTick;
  return capture !== undefined && Number.isSafeInteger(capture) && capture > 1 ? capture - 1 : undefined;
}

/** The native gate and the independent closed-history checkpoint must share one absolute deadline. */
export function validH12PaidNeighborDeadline(variant: RuntimeVariant): boolean {
  const gate = variant.presetWorld?.stagedPaidNeighbor;
  const tick = variant.deadlines?.stagedPaidNeighborTick;
  const decision = variant.deadlines?.decisionTick;
  return !!gate && gate.fixtureActorId === "paid-neighbor-site" && Number.isSafeInteger(tick) &&
    (tick ?? 0) > 0 && Number.isSafeInteger(decision) && decision! > tick! && gate.deadlineTick === tick &&
    (variant.checkpointTicks?.includes(tick!) ?? false);
}
