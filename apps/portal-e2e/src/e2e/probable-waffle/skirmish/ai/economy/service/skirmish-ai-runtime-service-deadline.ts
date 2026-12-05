import type { RuntimeCheckpoint } from "../../capture/skirmish-ai-runtime-checkpoint";
import type { RuntimeVariant } from "../../setup/skirmish-ai-runtime-variant";

/** Local AI selects on its first cadence tick and the single-player command bus applies synchronously. */
export function serviceDecisionFailure(
  branch: RuntimeVariant["resourceServiceBranch"],
  checkpoint: Pick<RuntimeCheckpoint, "tick" | "decisionSequence" | "appliedCommands">,
  sourceId: string | undefined,
  decisionTick = 20
): string | null {
  if (!branch || checkpoint.tick !== decisionTick) return null;
  if (checkpoint.decisionSequence < 1) return "first_decision_missing";
  const serviceApplied = checkpoint.appliedCommands.some((command) =>
    command.effectId.startsWith("effect:resource-service:")
  );
  const expectedApplied =
    sourceId &&
    checkpoint.appliedCommands.some((command) => command.effectId.startsWith(`effect:resource-service:${sourceId}:`));
  if (branch === "build" && !expectedApplied) return "required_mill_command_not_applied";
  if (branch === "served_control" && serviceApplied) return "redundant_mill_command_applied";
  return null;
}
