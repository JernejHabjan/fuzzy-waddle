import type { AiBrainState } from "../../contracts/state/ai-state-contracts";
import type { AiManagerProposal } from "../../planning/coordination/ai-manager-proposal";
import { projectAiSquadMembership } from "./project-ai-squad-membership";

/** Applies manager-owned state projections without allowing a later narrow update to resurrect an earlier removal. */
export function projectAiManagerState(
  initialState: AiBrainState,
  proposalBatches: readonly AiManagerProposal[]
): AiBrainState {
  const initialSquadIds = new Set(initialState.squads.map((squad) => squad.squadId));
  let primaryProjectionSeen = false;
  return proposalBatches.reduce<AiBrainState>((state, batch) => {
    const patch = batch.statePatch;
    if (!patch) return state;
    const {
      transportAppend,
      squadUpdates,
      adaptation,
      adaptationDemands,
      openingArchetypeId,
      forecastReservations,
      releasedOptionalPlanIds,
      ...replacePatch
    } = patch;
    const preservePrimaryMembership = primaryProjectionSeen;
    if (patch.squads !== undefined) primaryProjectionSeen = true;
    const currentSquadIds = new Set(state.squads.map((squad) => squad.squadId));
    const applicableSquadUpdates = squadUpdates?.filter((update) => {
      const currentSquad = state.squads.find((squad) => squad.squadId === update.squadId);
      if (update.lifecycle?.terminalReason === "raid_target_lost_or_destroyed" &&
        (!currentSquad || currentSquad.objectiveId !== update.objectiveId ||
          currentSquad.lifecycle?.createdTick !== update.lifecycle.createdTick)) return false;
      // A narrow tactical snapshot was computed from the pre-projection state;
      // it must not revive a mission the strategic owner just cancelled/completed.
      if (currentSquad && ["completed", "cancelled"].includes(currentSquad.state)) return false;
      const parentSquadId = update.squadId.includes(":domain:")
        ? (update.squadId.slice(0, update.squadId.indexOf(":domain:")) as typeof update.squadId)
        : null;
      if (
        parentSquadId &&
        initialSquadIds.has(parentSquadId) &&
        !currentSquadIds.has(parentSquadId) &&
        !currentSquadIds.has(update.squadId)
      )
        return false;
      return (
        currentSquadIds.has(update.squadId) ||
        !initialSquadIds.has(update.squadId) ||
        (parentSquadId !== null && currentSquadIds.has(parentSquadId))
      );
    });
    const projectedSquadUpdates = applicableSquadUpdates?.map((update) =>
      preservePrimaryMembership && ["defense", "attack", "reserve", "scout"].includes(update.role)
        ? projectAiSquadMembership(state.squads, update, initialState.squads, applicableSquadUpdates)
        : update
    );
    const lossPlans = new Set((squadUpdates ?? [])
      .filter((update) => update.lifecycle?.terminalReason === "raid_target_lost_or_destroyed")
      .map((update) => `plan:${update.squadId}`));
    const acceptedLossPlans = new Set((projectedSquadUpdates ?? [])
      .filter((update) => update.state === "completed" && update.lifecycle?.terminalReason === "raid_target_lost_or_destroyed")
      .map((update) => `plan:${update.squadId}`));
    const safeReleasedOptionalPlanIds = releasedOptionalPlanIds?.filter(
      (planId) => !lossPlans.has(planId) || acceptedLossPlans.has(planId)
    );
    return {
      ...state,
      ...replacePatch,
      reservations: [
        ...state.reservations.filter(
          (reservation) =>
            !safeReleasedOptionalPlanIds?.includes(reservation.ownerPlanId) ||
            !["forecast", "provisional"].includes(reservation.state.kind)
        ),
        ...(forecastReservations ?? []).filter(
          (reservation) => !state.reservations.some((existing) => existing.claimId === reservation.claimId)
        )
      ],
      ...(openingArchetypeId ? { opening: { ...state.opening, archetypeId: openingArchetypeId } } : {}),
      ...(adaptation || adaptationDemands
        ? {
            economyProduction: {
              ...state.economyProduction,
              ...(adaptation ? { adaptation } : {}),
              ...(adaptationDemands
                ? {
                    demands: [
                      ...state.economyProduction.demands.filter(
                        (demand) => !demand.demandId.startsWith("demand:adapt:")
                      ),
                      ...adaptationDemands
                    ].sort((left, right) => left.demandId.localeCompare(right.demandId))
                  }
                : {})
            }
          }
        : {}),
      ...(transportAppend?.length
        ? {
            transport: [
              ...state.transport,
              ...transportAppend.filter(
                (candidate) => !state.transport.some((current) => current.planId === candidate.planId)
              )
            ]
          }
        : {}),
      ...(applicableSquadUpdates?.length
        ? {
            squads: [
              ...state.squads.filter(
                (squad) => !applicableSquadUpdates.some((update) => update.squadId === squad.squadId)
              ),
              ...(projectedSquadUpdates ?? [])
            ].sort((left, right) => left.squadId.localeCompare(right.squadId))
          }
        : {})
    };
  }, initialState);
}
