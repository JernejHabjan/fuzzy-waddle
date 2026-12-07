import { StatusEffectType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import { nativeAppliedWeaponHits } from "./skirmish-ai-native-combat-effects";

/** Claims must settle into real effects and release on native expiry; declarative support capacity is insufficient. */
export function evaluateNativeSupport(branch: string, context: ReturnType<typeof nativeScenarioContext>): string[] {
  const failures: string[] = [];
  const operations = context.facts.flatMap((fact) =>
    fact.kind === "native_combat" ? [{ fact, value: fact.operation }] : []
  );
  if (branch === "overkill") {
    const firstTarget = context.roles["contact-group"];
    const secondTarget = context.roles["front-target-a"];
    if (
      !firstTarget || !secondTarget || firstTarget === secondTarget ||
      !nativeAppliedWeaponHits(context, firstTarget).length ||
      !nativeAppliedWeaponHits(context, secondTarget).length
    )
      failures.push("combat_overkill_no_actual_target_distribution");
    for (const frame of context.frames) {
      const claims =
        frame.decision.missionState?.squads.flatMap((squad) => squad.tactics?.damageReservations ?? []) ?? [];
      for (const targetId of new Set(claims.map((claim) => claim.targetActorId))) {
        const hp = frame.tacticalBoundary?.actors.find((actor) => actor.identity.actorId === targetId);
        const values = claims.filter((claim) => claim.targetActorId === targetId && claim.impactTick >= frame.tick);
        const committed = values.reduce((sum, claim) => sum + claim.expectedDamage, 0);
        if (
          hp?.health !== null &&
          hp?.health !== undefined &&
          values.length > 1 &&
          committed - Math.max(...values.map((claim) => claim.expectedDamage)) >= hp.health + (hp.armour ?? 0)
        )
          failures.push("combat_avoidable_overkill_still_reserved");
      }
    }
  } else {
    const applied = operations.filter(
      ({ value }) =>
        (value.kind === "status_applied" && value.effect.sourceActorId === context.roles["support-probe"]) ||
        (value.kind === "heal_returned" &&
          value.actor.playerNumber === 2 &&
          value.beforeHealth !== null &&
          value.afterHealth !== null &&
          value.afterHealth > value.beforeHealth) ||
        (value.kind === "health_healed" && value.actor.playerNumber === 2 && value.afterHealth > value.beforeHealth)
    );
    const lifetime = branch === "support_expiry" ? nativeSummonLifetime(context.facts, "HealingTotem", 2) : undefined;
    const summonedAndExpired = lifetime !== undefined;
    const harmfulZoneApplied = branch === "zone" && nativeHarmfulZoneApplied(context);
    if (!applied.length && !summonedAndExpired && !harmfulZoneApplied)
      failures.push("combat_support_has_no_native_applied_effect");
    if (
      !operations.some(
        ({ value }) => value.kind === "spell_cooldown_started" && value.actor.actorId === context.roles["support-probe"]
      )
    )
      failures.push("combat_selected_caster_never_started_native_spell");
    for (const frame of context.frames) {
      const active =
        frame.decision.missionState?.support.filter((plan) => !["completed", "released"].includes(plan.state ?? "")) ??
        [];
      if (active.some((plan) => plan.expiresAt && plan.expiresAt.dueTick < frame.tick))
        failures.push("combat_expired_support_still_owns_capacity");
      const effects = active.flatMap((plan) => (plan.effectId ? [plan.effectId] : []));
      if (new Set(effects).size !== effects.length) failures.push("combat_pending_support_effect_reserved_twice");
    }
    if (branch === "zone" && !harmfulZoneApplied) failures.push("combat_actual_harmful_zone_never_observed");
    if (
      branch === "support_expiry" &&
      !context.facts.some(
        (fact) => fact.kind === "actor_unregistered" && fact.objectName.toLowerCase().includes("totem")
      )
    )
      failures.push("combat_temporary_support_native_expiry_missing");
    if (branch === "support_expiry" && lifetime) {
      const caster = context.roles["support-probe"];
      const original = context.frames
        .filter((frame) => frame.tick <= lifetime.registered.tick)
        .flatMap((frame) => (frame.decision.missionState?.support ?? []).map((plan) => ({ frame, plan })))
        .find(({ plan }) => {
          const effectId = plan.effectId;
          return (
            !!effectId && !!caster &&
            plan.actorIds.includes(caster) &&
            plan.spellType === "healingTotem" &&
            context.facts.some(
              (fact) =>
                fact.kind === "intent_dispatch" &&
                fact.event.kind === "requested" &&
                fact.sequence < lifetime.registered.sequence &&
                fact.event.correlation.effectId === effectId.replace(/^effect:/, "") &&
                fact.event.acceptedIntent?.kind === "cast" &&
                fact.event.acceptedIntent.spellType === "healingTotem" &&
                fact.event.acceptedIntent.actorId === caster
            ) &&
            context.facts.some(
              (fact) =>
                fact.kind === "outcome" &&
                fact.outcome.kind === "applied" &&
                fact.outcome.effectId === effectId.replace(/^effect:/, "") &&
                fact.outcome.actorIds.includes(caster) &&
                // Instant totem casting registers the actor before reporting application in the same tick.
                fact.tick === lifetime.registered.tick &&
                fact.sequence > lifetime.registered.sequence &&
                fact.sequence < lifetime.removed.sequence
            )
          );
        });
      const observedCaster = original?.frame.decision.input?.observation?.actors.find((actor) => actor.actorId === caster);
      const duration =
        observedCaster?.combatProfile?.status === "known"
          ? observedCaster.combatProfile.value.spells.find((spell) => spell.spellType === "healingTotem")
              ?.summonDurationTicks
          : undefined;
      if (!duration || lifetime.removed.tick !== lifetime.registered.tick + duration)
        failures.push("combat_temporary_support_native_duration_invalid");
      const originalEffectId = original?.plan.effectId;
      const released = originalEffectId && context.frames.some((frame) => {
        const support = frame.decision.missionState?.support;
        return (
          frame.tick > lifetime.removed.tick &&
          support !== undefined &&
          !support.some((plan) =>
            plan.effectId === originalEffectId && !["completed", "released"].includes(plan.state ?? "")
          )
        );
      });
      if (!released) failures.push("combat_temporary_support_release_not_observed");
    }
  }
  return failures;
}

/** A self-owned enemy-only zone is neutral to its caster, while its native damage status appears on the opponent. */
function nativeHarmfulZoneApplied(context: ReturnType<typeof nativeScenarioContext>): boolean {
  const casterId = context.roles["support-probe"];
  const casterPlayer = context.capture?.playerNumber;
  const opponentPlayer = context.opponent?.playerNumber;
  const cast = context.facts.find(
    (fact) =>
      fact.kind === "native_combat" &&
      fact.operation.kind === "spell_cooldown_started" &&
      fact.operation.actor.actorId === casterId &&
      fact.operation.spellType === "firestorm"
  );
  if (!cast || casterPlayer === undefined || opponentPlayer === undefined) return false;
  const observedZone = context.frames.some((frame) =>
    frame.decision.input?.effects?.some(
      (effect) =>
        effect.owner === casterPlayer &&
        effect.relation === "self" &&
        effect.influence !== "beneficial" &&
        (effect.radius ?? 0) > 0 &&
        effect.expiresAt.status === "known" &&
        effect.expiresAt.value > frame.tick
    )
  );
  const damagedOpponent = context.facts.some(
    (fact) =>
      fact.tick >= cast.tick &&
      fact.kind === "native_combat" &&
      fact.operation.kind === "status_applied" &&
      fact.operation.actor.playerNumber === opponentPlayer &&
      fact.operation.effect.type === StatusEffectType.Burning &&
      (fact.operation.effect.damagePerTick ?? 0) > 0
  );
  return observedZone && damagedOpponent;
}

export function nativeSummonExpired(
  facts: ReturnType<typeof nativeScenarioContext>["facts"],
  objectName: string,
  playerNumber: number
): boolean {
  return nativeSummonLifetime(facts, objectName, playerNumber) !== undefined;
}

/** Use the first observed removal of the same identified owned summon as the release boundary. */
function nativeSummonLifetime(
  facts: ReturnType<typeof nativeScenarioContext>["facts"],
  objectName: string,
  playerNumber: number
): { registered: { tick: number; sequence: number }; removed: { tick: number; sequence: number } } | undefined {
  const expiries = facts.flatMap((registered) => {
    if (
      registered.kind !== "actor_registered" ||
      registered.actor.objectName !== objectName ||
      registered.actor.playerNumber !== playerNumber ||
      !registered.actor.actorId
    )
      return [];
    return facts.flatMap((removed) =>
      removed.kind === "actor_unregistered" &&
      removed.actorId === registered.actor.actorId &&
      removed.tick > registered.tick
        ? [{ registered, removed }]
        : []
    );
  });
  return expiries.sort((left, right) => left.removed.tick - right.removed.tick)[0];
}
