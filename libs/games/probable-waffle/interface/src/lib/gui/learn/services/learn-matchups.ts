import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import type { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import type { LearnActorEntry, LearnMatchupEntry, LearnSpellEntry } from "../models/learn-models";

/** Minimal actor facts needed to compute algorithmic strong/weak matchups before final freeze. */
export interface MatchupActorProfile {
  readonly id: ObjectNames;
  readonly kind: LearnActorEntry["kind"];
  readonly unitRole: LearnActorEntry["unitRole"];
  readonly movementDomain: LearnActorEntry["movementDomain"];
  readonly physicalType: ActorPhysicalType | null;
  readonly maxHealth: number | null;
  readonly maxArmour: number;
  readonly tileMoveDurationMs: number | null;
  readonly attacks: LearnActorEntry["attacks"];
  readonly spellIds: LearnActorEntry["spellIds"];
  readonly isMainBuilding: boolean;
}

/**
 * Derives tactical strengths ("Strong Against") and vulnerabilities ("Weak Against") for an actor
 * strictly from its live weapon, durability, movement, and spell definitions compared against the active roster.
 */
export function deriveActorMatchups(
  actor: MatchupActorProfile,
  allActors: readonly MatchupActorProfile[],
  spellsById: Readonly<Partial<Record<string, LearnSpellEntry>>>
): { strongAgainst: LearnMatchupEntry[]; weakAgainst: LearnMatchupEntry[] } {
  const strongAgainst: LearnMatchupEntry[] = [];
  const weakAgainst: LearnMatchupEntry[] = [];

  const otherUnits = allActors.filter((candidate) => candidate.id !== actor.id && candidate.kind === "unit");
  const buildings = allActors.filter((candidate) => candidate.id !== actor.id && candidate.kind === "building");

  const groundOnlyUnits = otherUnits.filter(
    (candidate) =>
      candidate.movementDomain === "ground" &&
      candidate.attacks.length > 0 &&
      candidate.attacks.every((weapon) => !weapon.canTargetAir)
  );
  const flyingUnits = otherUnits.filter((candidate) => candidate.movementDomain === "flying");
  const antiAirActors = allActors.filter(
    (candidate) => candidate.id !== actor.id && candidate.attacks.some((weapon) => weapon.canTargetAir)
  );
  const rangedWithMinRange = otherUnits.filter((candidate) =>
    candidate.attacks.some((weapon) => weapon.isRanged && weapon.minRange >= 2)
  );
  const fragileUnits = otherUnits.filter(
    (candidate) =>
      candidate.unitRole !== "worker" && (candidate.maxHealth ?? 0) > 0 && (candidate.maxHealth ?? 0) <= 100
  );
  const durableMelee = otherUnits.filter(
    (candidate) => candidate.unitRole === "melee" && (candidate.maxHealth ?? 0) >= 150
  );
  const fastFlankers = otherUnits.filter(
    (candidate) =>
      (candidate.unitRole === "melee" || candidate.movementDomain === "flying") &&
      (candidate.tileMoveDurationMs ?? 999) <= 500
  );
  const siegeUnits = otherUnits.filter((candidate) => candidate.unitRole === "siege");
  const workers = otherUnits.filter((candidate) => candidate.unitRole === "worker");
  const keyStructures = buildings.filter((candidate) => candidate.isMainBuilding || candidate.attacks.length > 0);

  const primaryAttack = actor.attacks[0] ?? null;
  const maxDamage = actor.attacks.reduce((best, weapon) => Math.max(best, weapon.damage), 0);
  const maxRange = actor.attacks.reduce((best, weapon) => Math.max(best, weapon.range), 0);
  const maxHighGroundBonus = actor.attacks.reduce((best, weapon) => Math.max(best, weapon.highGroundRangeBonus), 0);
  const canHitAir = actor.attacks.some((weapon) => weapon.canTargetAir);
  const hasMinRangeDeadzone = primaryAttack !== null && primaryAttack.isRanged && primaryAttack.minRange >= 2;
  const hasOnlyMeleeWeapons = actor.attacks.length > 0 && actor.attacks.every((weapon) => !weapon.isRanged);
  const hasAoeSpell = actor.spellIds.some((spellId) => (spellsById[spellId]?.aoeRadius ?? 0) >= 2);
  const hasHealSpell = actor.spellIds.some((spellId) =>
    (spellsById[spellId]?.effectBadges ?? []).some((badge) => badge.toLowerCase().includes("heal"))
  );

  // Worker economy unit
  if (actor.unitRole === "worker") {
    weakAgainst.push({
      summary: "All combat units & raiders",
      reason: `Low durability (${actor.maxHealth ?? 0} HP) and minimal self-defense (${maxDamage} dmg).`,
      targetActorIds: pickTopIds([...flyingUnits, ...durableMelee], 4)
    });
    return { strongAgainst, weakAgainst };
  }

  // Flying domain advantage & anti-air counter
  if (actor.movementDomain === "flying") {
    strongAgainst.push({
      summary: "Ground-only melee & siege units",
      reason: "Airborne movement bypasses terrain obstacles and cannot be targeted by ground-only weapons.",
      targetActorIds: pickTopIds([...groundOnlyUnits.filter((u) => u.unitRole !== "worker"), ...siegeUnits], 4)
    });
    if (workers.length > 0) {
      strongAgainst.push({
        summary: "Exposed resource workers",
        reason: `Fast flight speed lets it raid economy lines and escape before melee escorts respond.`,
        targetActorIds: pickTopIds(workers, 3)
      });
    }
    weakAgainst.push({
      summary: "Anti-air ranged units, Ballistas & Towers",
      reason: "Ranged attackers with anti-air targeting punish low-HP flyers in open airspace.",
      targetActorIds: pickTopIds(antiAirActors, 4)
    });
  }

  // Siege artillery
  if (actor.unitRole === "siege") {
    strongAgainst.push({
      summary: "Structures & fortifications",
      reason: `High impact damage (${maxDamage} dmg) at ${maxRange}-tile range outranges most defenses.`,
      targetActorIds: pickTopIds(keyStructures, 4)
    });
    if (canHitAir) {
      strongAgainst.push({
        summary: "Flying units & armored targets",
        reason: `Long-range (${maxRange} tiles) anti-air shots shred aerial threats before they close in.`,
        targetActorIds: pickTopIds(flyingUnits, 3)
      });
    }
    weakAgainst.push({
      summary: "Fast melee & flying flankers",
      reason: hasMinRangeDeadzone
        ? `Slow movement and ${primaryAttack.minRange}-tile minimum range leave it exposed when rushed.`
        : "Slow movement speed leaves it vulnerable when caught without frontline escorts.",
      targetActorIds: pickTopIds(fastFlankers, 4)
    });
  }

  // Naval ships
  if (actor.movementDomain === "naval") {
    if (actor.attacks.length > 0) {
      strongAgainst.push({
        summary: "Shoreline units & coastal buildings",
        reason: `Long-range naval volleys (${maxRange} tiles) pressure coastal targets from deep water.`,
        targetActorIds: pickTopIds([...keyStructures, ...durableMelee], 4)
      });
    }
    weakAgainst.push({
      summary: "Long-range siege & coastal anti-air/archers",
      reason: "Confined to navigable water lanes where ranged artillery can focus fire from shore.",
      targetActorIds: pickTopIds([...siegeUnits, ...antiAirActors], 4)
    });
  }

  // Ranged & caster units (non-siege, non-naval)
  if (
    actor.kind === "unit" &&
    actor.unitRole !== "siege" &&
    actor.movementDomain !== "naval" &&
    primaryAttack?.isRanged
  ) {
    if (canHitAir && actor.movementDomain !== "flying" && flyingUnits.length > 0) {
      strongAgainst.push({
        summary: "Flying scouts & harassers",
        reason: `Can target air units up to ${maxRange} tiles away${maxHighGroundBonus > 0 ? ` (+${maxHighGroundBonus} from high ground)` : ""}.`,
        targetActorIds: pickTopIds(flyingUnits, 4)
      });
    }
    if (maxRange >= 5 && durableMelee.length > 0) {
      strongAgainst.push({
        summary: "Slow melee fighters from high ground",
        reason:
          maxHighGroundBonus > 0
            ? `Deals sustained ranged damage at ${maxRange} tiles (+${maxHighGroundBonus} range on elevation).`
            : `Softens advancing melee units from ${maxRange} tiles before contact.`,
        targetActorIds: pickTopIds(durableMelee, 3)
      });
    }
    if (hasMinRangeDeadzone && durableMelee.length > 0) {
      weakAgainst.push({
        summary: "Durable melee closing inside min range",
        reason: `Primary weapon has a ${primaryAttack.minRange}-tile minimum range, forcing weaker fallback attacks up close.`,
        targetActorIds: pickTopIds(durableMelee, 4)
      });
    }
  }

  // Melee frontline fighters
  if (actor.kind === "unit" && hasOnlyMeleeWeapons) {
    if (rangedWithMinRange.length > 0 || siegeUnits.length > 0) {
      strongAgainst.push({
        summary: "Ranged backline & siege engines",
        reason: `High durability (${actor.maxHealth ?? 0} HP) closes inside ranged minimum-range deadzones.`,
        targetActorIds: pickTopIds([...rangedWithMinRange, ...siegeUnits], 4)
      });
    }
    if (fragileUnits.length > 0 && (actor.maxHealth ?? 0) >= 150) {
      strongAgainst.push({
        summary: "Fragile casters & unguarded workers",
        reason: `Sustained melee strikes (${maxDamage} dmg) overwhelm low-HP backline units.`,
        targetActorIds: pickTopIds(fragileUnits, 3)
      });
    }
    if (!canHitAir && flyingUnits.length > 0) {
      weakAgainst.push({
        summary: "Flying units",
        reason: "Melee attacks cannot hit airborne targets without anti-air support.",
        targetActorIds: pickTopIds(flyingUnits, 3)
      });
    }
  }

  // Spellcaster strengths & low-HP vulnerability
  if (hasAoeSpell) {
    strongAgainst.push({
      summary: "Clustered infantry formations",
      reason: "Area-of-effect spells disrupt and damage tightly packed enemy squads.",
      targetActorIds: pickTopIds([...durableMelee, ...rangedWithMinRange], 4)
    });
  } else if (hasHealSpell) {
    strongAgainst.push({
      summary: "Prolonged skirmishes (ally sustain)",
      reason: "Healing abilities extend frontline survival during extended engagements.",
      targetActorIds: pickTopIds(durableMelee, 3)
    });
  }

  if (actor.kind === "unit" && (actor.maxHealth ?? 0) > 0 && (actor.maxHealth ?? 0) <= 80) {
    weakAgainst.push({
      summary: "Burst ranged focus fire & melee divers",
      reason: `Low base health (${actor.maxHealth} HP) demands frontline screening.`,
      targetActorIds: pickTopIds([...fastFlankers, ...antiAirActors.filter((a) => a.kind === "unit")], 4)
    });
  }

  // Defensive buildings with attacks or structural buildings
  if (actor.kind === "building") {
    if (actor.attacks.length > 0) {
      strongAgainst.push({
        summary: canHitAir ? "Raiding infantry & flyers" : "Ground raiding squads",
        reason: `Automated defensive fire (${maxDamage} dmg, range ${maxRange}) protects choke points.`,
        targetActorIds: pickTopIds(canHitAir ? [...flyingUnits, ...durableMelee] : durableMelee, 4)
      });
    }
    if (actor.physicalType === ActorPhysicalType.Structural && siegeUnits.length > 0) {
      weakAgainst.push({
        summary: "Long-range siege artillery",
        reason: "Siege weapons deal heavy structural damage from outside tower return-fire range.",
        targetActorIds: pickTopIds(siegeUnits, 4)
      });
    }
  }

  return { strongAgainst, weakAgainst };
}

/** Deduplicates actor IDs while keeping a bounded list for compact UI pills. */
function pickTopIds(actors: readonly MatchupActorProfile[], limit: number): ObjectNames[] {
  const unique: ObjectNames[] = [];
  for (const actor of actors) {
    if (!unique.includes(actor.id)) {
      unique.push(actor.id);
      if (unique.length >= limit) {
        break;
      }
    }
  }
  return unique;
}
