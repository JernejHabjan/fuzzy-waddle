import type { AiProgressContract, AiProgressEvidence } from "../../contracts/execution/ai-progress-contracts";

/** A progress observation buys one bounded quiet period, never a new original deadline. */
export const AI_RECOVERY_NO_PROGRESS_TICKS = 200;

export function validAiProgressEvidence(progress: AiProgressContract, tick: number): AiProgressEvidence | null {
  const evidence = progress.lastUsefulProgress;
  const binding = progress.evidenceBinding;
  if (!evidence || !Number.isSafeInteger(evidence.tick) || evidence.tick < 0 || evidence.tick > tick ||
    !progress.expectedEvidenceKinds.includes(evidence.kind)) return null;
  // A route sample only counts when it reports actual forward progress; mere motion or a
  // zero/invalid displacement cannot renew the watchdog's quiet period.
  if (evidence.kind === "route_advanced" &&
    (evidence.amount === null || !Number.isFinite(evidence.amount) || evidence.amount <= 0)) return null;
  if (binding && ((evidence.kind === "income_delivered" &&
      (evidence.amount === null || !Number.isFinite(evidence.amount) || evidence.amount <= 0)) ||
    (binding.sourceId !== undefined && evidence.sourceId !== binding.sourceId) ||
    (binding.actorId !== undefined && evidence.actorId !== binding.actorId) ||
    (binding.resourceType !== undefined && evidence.resourceType !== binding.resourceType) ||
    (binding.targetId !== undefined && evidence.targetId !== binding.targetId) ||
    (binding.receiptId !== undefined && evidence.receiptId !== binding.receiptId))) return null;
  return evidence;
}
