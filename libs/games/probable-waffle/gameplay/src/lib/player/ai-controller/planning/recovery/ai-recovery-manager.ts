import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { OrderType, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiBaseState, AiBrainState, AiRecoveryState } from "../../contracts/state/ai-state-contracts";
import type { AiCapabilityCatalog } from "../../contracts/observation/ai-capability-catalog";
import { aiDeadline } from "../../contracts/ai-core-types";
import type { AiIntent } from "../../contracts/commands/ai-intent";
import type { AiObservation, AiObservedActor } from "../../contracts/observation/ai-observation";
import { aiEconomySiteSafety } from "../economy/service/ai-economy-site-safety";
import { observedAiEconomyThreats } from "../economy/service/ai-economy-policy";
import { compareAiActorsByVisibleGeometry } from "../production/macro/ai-macro-observation";
import type { AiManagerProposal, AiProposalManager } from "../coordination/ai-manager-proposal";
import { AI_RECOVERY_NO_PROGRESS_TICKS, validAiProgressEvidence } from "./ai-progress-evidence";

/** The H1 default is shared by every recovery domain; it is a backoff floor, never a deadline reset. */
export { AI_RECOVERY_NO_PROGRESS_TICKS } from "./ai-progress-evidence";
const AI_RECOVERY_PHASE_DEADLINE_TICKS = 1200;
const MAX_RECOVERY_RECORDS = 64;
const MAX_RECOVERY_ATTEMPTS = 2;

type RecoveryRecord = AiRecoveryState["records"][number];

function owned(observation: AiObservation): AiObservedActor[] {
  return observation.actors
    .filter((actor) => actor.relation === "self" && actor.visibility === "owned")
    .sort(compareAiActorsByVisibleGeometry);
}

function position(actor: AiObservedActor | undefined): Vector3Simple | null {
  return actor?.logicalPosition.status === "known" ? actor.logicalPosition.value : null;
}

function compareVisibleActors(left: AiObservedActor, right: AiObservedActor): number {
  const leftPosition = position(left);
  const rightPosition = position(right);
  if (leftPosition && rightPosition) {
    return (
      leftPosition.y - rightPosition.y ||
      leftPosition.x - rightPosition.x ||
      leftPosition.z - rightPosition.z ||
      left.objectName.localeCompare(right.objectName) ||
      left.actorId.localeCompare(right.actorId)
    );
  }
  if (leftPosition) return -1;
  if (rightPosition) return 1;
  return left.objectName.localeCompare(right.objectName) || left.actorId.localeCompare(right.actorId);
}

function distance(left: Vector3Simple, right: Vector3Simple): number {
  return Math.abs(left.x - right.x) + Math.abs(left.y - right.y) + Math.abs(left.z - right.z);
}

function movementDomains(actor: AiObservedActor): readonly ("ground" | "water" | "air")[] {
  const result = [...new Set(actor.capabilities.flatMap((capability) => capability.domains))].sort();
  return result.length > 0 ? result : ["ground"];
}

function canTarget(attacker: AiObservedActor, target: AiObservedActor): boolean {
  const supported = new Set(attacker.capabilities.flatMap((capability) => capability.targetDomains));
  return movementDomains(target).some((domain) => supported.has(domain));
}

function canSee(attacker: AiObservedActor, target: AiObservedActor, catalog: AiCapabilityCatalog): boolean {
  const attackerPosition = position(attacker);
  const targetPosition = position(target);
  if (!attackerPosition || !targetPosition) return false;
  const range =
    catalog.entries.find((entry) => entry.sourceObjectName === attacker.objectName)?.constructionProfile?.visionRange ??
    8;
  return distance(attackerPosition, targetPosition) <= range;
}

function ids(
  state: AiBrainState,
  key: string
): Pick<AiIntent, "intentId" | "effectId"> & { claimId: AiIntent["claims"][number]["claimId"] } {
  const ordinal = `${state.scheduler.decisionSequence}:${key}`;
  return {
    intentId: `intent:recovery:${ordinal}` as AiIntent["intentId"],
    effectId: `effect:recovery:${ordinal}` as AiIntent["effectId"],
    claimId: `claim:recovery:${ordinal}` as AiIntent["claims"][number]["claimId"]
  };
}

function record(
  prior: RecoveryRecord | undefined,
  tick: number,
  input: Omit<RecoveryRecord, "enteredTick" | "lastProgressTick" | "phaseDeadline" | "attempt" | "releasedClaimIds">
): RecoveryRecord {
  return {
    ...input,
    enteredTick: prior?.enteredTick ?? tick,
    lastProgressTick: prior?.lastProgressTick ?? tick,
    phaseDeadline: prior?.phaseDeadline ?? aiDeadline(tick + AI_RECOVERY_PHASE_DEADLINE_TICKS),
    attempt: prior && prior.state !== "watching" ? prior.attempt + 1 : (prior?.attempt ?? 0),
    releasedClaimIds: prior?.releasedClaimIds ?? []
  };
}

/** A due episode must reach the terminal pass before another eligible retry can replace it. */
function exhausted(record: RecoveryRecord | undefined, tick: number): boolean {
  return !!record && record.attempt >= MAX_RECOVERY_ATTEMPTS &&
    !(record.state === "watching" && tick - record.lastProgressTick < AI_RECOVERY_NO_PROGRESS_TICKS) &&
    (tick >= record.phaseDeadline.dueTick || tick - record.lastProgressTick >= AI_RECOVERY_PHASE_DEADLINE_TICKS);
}

function isGatherer(actor: AiObservedActor, catalog: AiCapabilityCatalog): boolean {
  return catalog.entries.some((entry) => entry.sourceObjectName === actor.objectName && entry.gathers.length > 0);
}

function sourceActors(observation: AiObservation): AiObservedActor[] {
  return observation.actors
    .filter(aiEconomySiteSafety(observation).actorSafe)
    .filter((actor) => actor.relation !== "enemy" && actor.visibility !== "last_seen")
    .filter(
      (actor) =>
        actor.resourceState.status === "known" &&
        actor.resourceState.value.available.status === "known" &&
        actor.resourceState.value.available.value > 0
    )
    .filter((actor) => position(actor) !== null)
    .sort(compareVisibleActors);
}

function isTerminalOutcomeFor(outcomes: AiBrainState["pendingOutcomes"], effectId: string): boolean {
  return outcomes.some(
    (outcome) => outcome.identity.effectId === effectId && ["rejected", "failed", "cancelled"].includes(outcome.kind)
  );
}

/**
 * Completes the recovery ladder over existing command and manager ownership. The manager never
 * mutates actors or invents placement authority: it records observed failure, backs off stable
 * effects, chooses a legal alternative and releases only its own provisional claims.
 */
export class AiRecoveryManager implements AiProposalManager {
  readonly managerId = "stage-12-recovery";

  constructor(private readonly getCatalog: () => AiCapabilityCatalog | undefined) {}

  propose(observation: AiObservation, state: AiBrainState): AiManagerProposal {
    const catalog = this.getCatalog();
    if (!catalog || catalog.generation !== observation.generation) {
      return {
        managerId: this.managerId,
        lane: "essential_economy",
        evaluated: false,
        intents: [],
        reasons: ["catalog_not_ready"]
      };
    }
    const self = owned(observation);
    const prior = new Map(state.recovery.records.map((entry) => [entry.recoveryKey, entry]));
    const consumedPriorKeys = new Set<string>();
    const blockerOwners = new Map<string, number>();
    for (const progress of state.progress) {
      if (progress.blockerId) blockerOwners.set(progress.blockerId, (blockerOwners.get(progress.blockerId) ?? 0) + 1);
    }
    const records: RecoveryRecord[] = [];
    const intents: AiIntent[] = [];
    const reasons: string[] = [];

    // coordination owns the generic progress contract; recovery turns an overdue observed milestone
    // into one causal recovery episode without considering a repeated command or new plan ID to
    // be evidence. Domain managers retain their own concrete alternate action ownership.
    for (const progress of state.progress) {
      const blockerEntry = progress.blockerId
        ? state.blockers.find((entry) => entry.blockerId === progress.blockerId && entry.planId === progress.planId)
        : undefined;
      // Only a uniquely owned persisted blocker can carry causal identity across a renamed plan.
      const key = blockerEntry && blockerOwners.get(blockerEntry.blockerId) === 1
        ? `progress:blocker:${blockerEntry.blockerId}` : `progress:${progress.planId}`;
      const old = prior.get(key) ?? prior.get(`progress:${progress.planId}`);
      const validEvidence = validAiProgressEvidence(progress, observation.tick);
      const recentNewEvidence = !!old && !!validEvidence && validEvidence.tick > old.lastProgressTick &&
        observation.tick - validEvidence.tick < AI_RECOVERY_NO_PROGRESS_TICKS;
      if (exhausted(old, observation.tick) && !recentNewEvidence) continue;
      if (old) consumedPriorKeys.add(old.recoveryKey);
      const evidenceTick = Math.max(
        // A decision commit is not useful work. With no saved evidence or blocker,
        // retain the explicit no-evidence baseline rather than advancing it every step.
        old?.lastProgressTick ?? blockerEntry?.enteredTick ?? 0,
        validEvidence?.tick ?? 0
      );
      if (progress.milestoneDeadline.dueTick > observation.tick) {
        if (old) records.push({
          ...old,
          recoveryKey: key,
          planId: progress.planId,
          ...(recentNewEvidence ? {
            lastProgressTick: evidenceTick,
            nextRetryTick: evidenceTick + AI_RECOVERY_NO_PROGRESS_TICKS,
            state: "watching" as const
          } : {})
        });
        continue;
      }
      if (observation.tick - evidenceTick < AI_RECOVERY_NO_PROGRESS_TICKS) {
        if (old) records.push({
          ...old,
          recoveryKey: key,
          planId: progress.planId,
          lastProgressTick: evidenceTick,
          nextRetryTick: evidenceTick + AI_RECOVERY_NO_PROGRESS_TICKS,
          state: "watching"
        });
        continue;
      }
      const domain: RecoveryRecord["domain"] = state.transport.some((plan) => `plan:${plan.planId}` === progress.planId)
        ? "transport"
        : state.fortifications.some((plan) => `plan:${plan.planId}` === progress.planId)
          ? "fortification"
          : state.squads.some((squad) => `plan:${squad.squadId}` === progress.planId)
            ? "squad"
            : "economy";
      records.push({
        recoveryKey: key,
        domain,
        planId: progress.planId,
        actorId: null,
        cause: "overdue_useful_progress",
        enteredTick: old?.enteredTick ?? observation.tick,
        lastProgressTick: evidenceTick,
        nextRetryTick: observation.tick + AI_RECOVERY_NO_PROGRESS_TICKS,
        phaseDeadline: old?.phaseDeadline ?? aiDeadline(observation.tick + AI_RECOVERY_PHASE_DEADLINE_TICKS),
        attempt: old ? old.attempt + 1 : 1,
        state: "backoff",
        alternate: "owning_domain_alternate",
        releasedClaimIds: old?.releasedClaimIds ?? []
      });
      reasons.push(`progress_recovery:${progress.planId}`);
    }

    // Outcome-driven expansion retry: rejected sites are recorded by site key and require a new
    // candidate selected by expansion. This avoids same-site spam while preserving shared authority.
    let placementChanged = false;
    const bases: AiBaseState[] = state.bases.map((base) => {
      if (!base.reservedSiteKey) return base;
      const effect = `effect:expansion:${state.identities.nextIntent}`;
      const rejected = isTerminalOutcomeFor(state.pendingOutcomes, effect);
      if (!rejected) return base;
      const key = `placement:${base.reservedSiteKey}`;
      const old = prior.get(key);
      const retryAfterTick = observation.tick + AI_RECOVERY_NO_PROGRESS_TICKS * Math.min(4, (old?.attempt ?? 0) + 1);
      records.push(
        record(old, observation.tick, {
          recoveryKey: key,
          domain: "placement",
          planId: `plan:expansion:${base.baseId}` as RecoveryRecord["planId"],
          actorId: null,
          cause: "construction_rejected",
          nextRetryTick: retryAfterTick,
          state: "backoff",
          alternate: "stage10_next_visible_candidate"
        })
      );
      placementChanged = true;
      reasons.push(`placement_backoff:${base.reservedSiteKey}`);
      return {
        ...base,
        lifecycle: "reserved",
        rejectedSiteKeys: [
          ...(base.rejectedSiteKeys ?? []),
          { siteKey: base.reservedSiteKey, retryAfterTick, reason: "outcome_rejected" }
        ],
        reservedSiteKey: null
      };
    });

    // H5: a zero-delivery economy with legal sources receives one bounded reassignment. A worker
    // already in a transport stays owned by that plan, preventing rescue from stealing cargo.
    const knownIncome = observation.resources
      .map((entry) => entry.deliveredIncomePerMinute)
      .filter((entry) => entry.status === "known");
    const lowIncome = knownIncome.length > 0 && knownIncome.reduce((total, entry) => total + entry.value, 0) <= 0;
    const source = sourceActors(observation)[0];
    const workers = self
      .filter(
        (actor) =>
          isGatherer(actor, catalog) &&
          !actor.resourceTransferInFlight &&
          (actor.carriedResourceAmount ?? 0) === 0 &&
          (actor.containedInActorId === null || actor.containedInActorId === undefined) &&
          (actor.activeOrder?.status !== "known" || actor.activeOrder.value === null) &&
          !(
            actor.resourceState.status === "known" &&
            actor.resourceState.value.carried.status === "known" &&
            actor.resourceState.value.carried.value > 0
          )
      )
      .sort(compareVisibleActors);
    if (lowIncome && source && workers.length > 0) {
      const key = `economy:source:${source.actorId}`;
      const old = prior.get(key);
      const eligible = !exhausted(old, observation.tick) && (!old || observation.tick >= old.nextRetryTick);
      if (eligible) {
        const selected = workers.slice(0, Math.max(1, Math.min(2, Math.floor(workers.length / 2) || 1)));
        const actionIds = ids(state, key);
        intents.push({
          ...actionIds,
          kind: "assign_gatherers",
          planId: "plan:recovery:economy" as AiIntent["planId"],
          demandId: null,
          lane: "essential_economy",
          proposedTick: observation.tick,
          urgencyClass: 0,
          utility: 940,
          preconditions: selected.map((worker) => ({ kind: "actor_exists" as const, actorId: worker.actorId })),
          claims: [
            ...selected.map((worker, index) => ({
              claimId: `${actionIds.claimId}:worker:${index}` as AiIntent["claims"][number]["claimId"],
              kind: "actor" as const,
              actorId: worker.actorId
            })),
            {
              claimId: `${actionIds.claimId}:effect` as AiIntent["claims"][number]["claimId"],
              kind: "effect",
              effectId: actionIds.effectId
            }
          ],
          reasonCode: "recovery:economy:replace_depleted_or_unreachable_source",
          actorIds: selected.map((worker) => worker.actorId),
          resourceType:
            source.resourceState.status === "known"
              ? source.resourceState.value.resourceType
              : (observation.resources[0]?.resourceType ?? ResourceType.Food),
          sourceActorId: source.actorId
        });
        records.push(
          record(old, observation.tick, {
            recoveryKey: key,
            domain: "economy",
            planId: "plan:recovery:economy" as RecoveryRecord["planId"],
            actorId: source.actorId,
            cause: "zero_delivered_income",
            nextRetryTick: observation.tick + AI_RECOVERY_NO_PROGRESS_TICKS,
            state: "recovering",
            alternate: "eligible_visible_source"
          })
        );
        reasons.push(`gatherer_reassignment:${source.actorId}`);
      }
    }

    // A visible hostile dynamic obstacle near an owned base is targetable; an unobserved obstacle
    // is represented as an access question by existing scouting rather than leaking an actor ID.
    const activeDefenseHasObjective = state.squads.some(
      (squad) =>
        squad.role === "defense" &&
        squad.actorIds.length > 0 &&
        squad.objectiveId !== null &&
        squad.state !== "completed" &&
        squad.state !== "cancelled"
    );
    const hasNearbyEconomyThreat = observedAiEconomyThreats(observation).length > 0;
    if (!activeDefenseHasObjective && !hasNearbyEconomyThreat) {
      for (const base of bases.filter((candidate) => candidate.active && candidate.anchorPosition).slice(0, 4)) {
        const blocker = observation.actors
          .filter((actor) => actor.relation === "enemy" && actor.visibility === "visible" && position(actor))
          .filter((actor) => distance(base.anchorPosition!, position(actor)!) <= 10)
          .sort((a, b) => a.actorId.localeCompare(b.actorId))[0];
        if (!blocker) continue;
        const squad = state.squads
          .filter(
            (candidate) =>
              candidate.role === "defense" && candidate.actorIds.length > 0 && candidate.state !== "retreat"
          )
          .sort((a, b) => a.squadId.localeCompare(b.squadId))[0];
        if (!squad || (squad.objectiveId && squad.objectiveId !== blocker.actorId)) continue;
        const capableDefenders = squad.actorIds
          .map((actorId) => self.find((actor) => actor.actorId === actorId))
          .filter((actor): actor is AiObservedActor => actor !== undefined)
          .filter(
            (actor) =>
              actor.healthPermille?.status !== "known" ||
              actor.healthPermille.value > 400 ||
              actor.combatProfile?.status !== "known" ||
              !actor.combatProfile.value.attacks.some((attack) => attack.minRange > 0)
          )
          .filter((actor) => canTarget(actor, blocker) && canSee(actor, blocker, catalog));
        if (capableDefenders.length === 0) continue;
        const key = `blocker:${base.baseId}:${blocker.actorId}`;
        const old = prior.get(key);
        if (exhausted(old, observation.tick) || (old && observation.tick < old.nextRetryTick)) continue;
        const actionIds = ids(state, key);
        intents.push({
          ...actionIds,
          kind: "attack",
          planId: `plan:${squad.squadId}` as AiIntent["planId"],
          demandId: null,
          lane: "army_threat",
          proposedTick: observation.tick,
          urgencyClass: 0,
          utility: 930,
          preconditions: [{ kind: "target_visible", actorId: blocker.actorId }],
          claims: [
            ...capableDefenders.map((actor, index) => ({
              claimId: `${actionIds.claimId}:actor:${index}` as AiIntent["claims"][number]["claimId"],
              kind: "actor" as const,
              actorId: actor.actorId
            })),
            { claimId: actionIds.claimId, kind: "effect", effectId: actionIds.effectId }
          ],
          reasonCode: "recovery:visible_proxy_or_egress_blocker",
          actorIds: capableDefenders.map((actor) => actor.actorId),
          targetActorId: blocker.actorId,
          targetPosition: null
        });
        records.push(
          record(old, observation.tick, {
            recoveryKey: key,
            domain: "blocker",
            planId: `plan:${squad.squadId}` as RecoveryRecord["planId"],
            actorId: blocker.actorId,
            cause: "visible_hostile_egress_blocker",
            nextRetryTick: observation.tick + AI_RECOVERY_NO_PROGRESS_TICKS,
            state: "recovering",
            alternate: "compatible_defense_squad"
          })
        );
        reasons.push(`visible_blocker:${blocker.actorId}`);
      }
    }

    // Repair is intentionally capped so the recovery itself cannot destroy the economy. Runtime
    // definition support remains the final repair validator and absence simply produces no order.
    const damaged = self
      .filter((actor) => actor.healthPermille?.status === "known" && actor.healthPermille.value < 700)
      .filter((actor) => actor.constructionProgress?.status === "known" && actor.constructionProgress.value >= 100)
      .sort(compareVisibleActors)[0];
    const repairerLimit =
      damaged?.mainBuilding?.status === "known" && damaged.mainBuilding.value
        ? Math.max(1, Math.min(2, workers.length))
        : Math.min(2, Math.floor(workers.length / 4));
    const alreadyBeingRepaired =
      damaged !== undefined &&
      workers.some(
        (actor) =>
          actor.activeOrder?.status === "known" &&
          actor.activeOrder.value?.orderType === OrderType.Repair &&
          actor.activeOrder.value.targetActorId === damaged.actorId
      );
    const repairers = workers
      .filter((actor) => actor.activeOrder?.status !== "known" || actor.activeOrder.value === null)
      .slice(0, repairerLimit);
    const repairKey = damaged ? `repair:${damaged.actorId}` : null;
    const priorRepair = repairKey ? prior.get(repairKey) : undefined;
    if (
      damaged &&
      repairers.length > 0 &&
      !alreadyBeingRepaired &&
      (!priorRepair || observation.tick >= priorRepair.nextRetryTick)
    ) {
      const actionIds = ids(state, `repair:${damaged.actorId}`);
      intents.push({
        ...actionIds,
        kind: "repair",
        planId: "plan:recovery:repair" as AiIntent["planId"],
        demandId: null,
        lane: "essential_economy",
        proposedTick: observation.tick,
        urgencyClass: 0,
        utility: 900,
        preconditions: [{ kind: "actor_exists", actorId: damaged.actorId }],
        claims: [
          ...repairers.map((actor, index) => ({
            claimId: `${actionIds.claimId}:repairer:${index}` as AiIntent["claims"][number]["claimId"],
            kind: "actor" as const,
            actorId: actor.actorId
          })),
          {
            claimId: `${actionIds.claimId}:effect` as AiIntent["claims"][number]["claimId"],
            kind: "effect",
            effectId: actionIds.effectId
          }
        ],
        reasonCode: "recovery:critical_asset_repair_triage",
        actorIds: repairers.map((actor) => actor.actorId),
        targetActorId: damaged.actorId
      });
      records.push(
        record(priorRepair, observation.tick, {
          recoveryKey: `repair:${damaged.actorId}`,
          domain: "repair",
          planId: "plan:recovery:repair" as RecoveryRecord["planId"],
          actorId: damaged.actorId,
          cause: "observed_damage",
          nextRetryTick: observation.tick + AI_RECOVERY_NO_PROGRESS_TICKS,
          state: "recovering",
          alternate: "return_workers_to_economy_after_completion"
        })
      );
    }

    // Preserve cumulative age and terminally abandon optional failures after two real alternatives.
    for (const old of state.recovery.records) {
      if (consumedPriorKeys.has(old.recoveryKey)) continue;
      if (records.some((entry) => entry.recoveryKey === old.recoveryKey)) continue;
      const overdue =
        observation.tick >= old.phaseDeadline.dueTick ||
        observation.tick - old.lastProgressTick >= AI_RECOVERY_PHASE_DEADLINE_TICKS;
      if (overdue && old.attempt >= MAX_RECOVERY_ATTEMPTS) {
        records.push({
          ...old,
          state: "abandoned",
          alternate: "release_optional_commitments",
          releasedClaimIds: state.reservations
            .filter(
              (reservation) =>
                reservation.ownerPlanId === old.planId &&
                (reservation.state.kind === "provisional" || reservation.state.kind === "forecast")
            )
            .map((reservation) => reservation.claimId)
            .sort(),
          nextRetryTick: observation.tick
        });
      } else {
        records.push(old);
      }
    }
    return {
      managerId: this.managerId,
      lane: "essential_economy",
      evaluated: true,
      intents,
      reasons: reasons.length ? reasons : ["recovery:watching"],
      statePatch: {
        ...(placementChanged ? { bases } : {}),
        recovery: {
          records: records.slice(0, MAX_RECOVERY_RECORDS).sort((a, b) => a.recoveryKey.localeCompare(b.recoveryKey))
        }
      }
    };
  }
}
