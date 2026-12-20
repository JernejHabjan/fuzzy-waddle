import type { AttackData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/attack-data";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import type { SpellData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-data";
import type { ConstructableDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/construction/constructable-category";
import { getPwActorDefinition } from "@fuzzy-waddle/probable-waffle-phaser/prefabs/definitions/actor-definitions";
import type { PrefabDefinition } from "@fuzzy-waddle/probable-waffle-phaser/prefabs/definitions/prefab-definition";
import { DamageType, ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type {
  LearnActorEntry,
  LearnMovementDomain,
  LearnResourceCost,
  LearnSpellEntry,
  LearnSpriteRef,
  LearnTechBranch,
  LearnUnitRole,
  LearnWeaponStats
} from "../models/learn-models";

/** Display labels for Probable Waffle resource types. */
export const RESOURCE_LABELS: Record<ResourceType, string> = {
  [ResourceType.Wood]: "Wood",
  [ResourceType.Stone]: "Stone",
  [ResourceType.Minerals]: "Minerals",
  [ResourceType.Food]: "Food"
};

/** Display labels for actor physical classifications. */
export const PHYSICAL_TYPE_LABELS: Record<ActorPhysicalType, string> = {
  [ActorPhysicalType.Biological]: "Biological",
  [ActorPhysicalType.Structural]: "Structural",
  [ActorPhysicalType.Organic]: "Organic"
};

/** Display labels for combat damage types. */
export const DAMAGE_TYPE_LABELS: Record<DamageType, string> = {
  [DamageType.Physical]: "Physical",
  [DamageType.Frost]: "Frost",
  [DamageType.Fire]: "Fire",
  [DamageType.Poison]: "Poison"
};

const SIEGE_UNIT_IDS = new Set<ObjectNames>([
  ObjectNames.Catapult,
  ObjectNames.HeavyCatapult,
  ObjectNames.Ballista,
  ObjectNames.Cannon
]);

const NAVAL_UNIT_IDS = new Set<ObjectNames>([ObjectNames.CommonBoat, ObjectNames.VikingBoat]);

/** Extracts a sprite reference from a definition's `smallImage` or `icon` field. */
export function extractSpriteRef(image?: { key: string; frame: string }): LearnSpriteRef | null {
  if (!image?.key || !image?.frame) {
    return null;
  }
  return { atlasKey: image.key, frame: image.frame };
}

/** Formats resource costs in consistent display order, omitting zero-cost resources. */
export function formatResourceCosts(resources?: Partial<Record<ResourceType, number>>): LearnResourceCost[] {
  if (!resources) {
    return [];
  }
  const orderedTypes: ResourceType[] = [
    ResourceType.Food,
    ResourceType.Wood,
    ResourceType.Stone,
    ResourceType.Minerals
  ];
  return orderedTypes
    .map((resource) => ({ resource, label: RESOURCE_LABELS[resource], amount: resources[resource] ?? 0 }))
    .filter((entry) => entry.amount > 0);
}

/** Projects a gameplay {@link AttackData} weapon definition into Learn UI weapon stats. */
export function formatWeaponStats(attack: AttackData): LearnWeaponStats {
  const cooldownSeconds = attack.cooldown > 0 ? attack.cooldown / 1000 : 1;
  return {
    name: formatEnumIdentifier(attack.weaponType),
    damage: attack.damage,
    damageType: attack.damageType,
    damageTypeLabel: DAMAGE_TYPE_LABELS[attack.damageType] ?? "Physical",
    cooldownMs: attack.cooldown,
    dps: roundToOneDecimal(attack.damage / cooldownSeconds),
    range: attack.range,
    minRange: attack.minRange,
    highGroundRangeBonus: attack.highGroundRangeBonus ?? 0,
    canTargetAir: attack.canTargetAir,
    isRanged: Boolean(attack.projectile) || attack.range > 2,
    isParabolic: attack.projectile?.trajectoryType === "parabolic",
    meleeAoe: attack.meleeAoe ? { angleDegrees: attack.meleeAoe.angleDegrees, range: attack.meleeAoe.range } : null
  };
}

/** Projects a gameplay {@link SpellData} definition into a structured {@link LearnSpellEntry}. */
export function buildSpellEntry(
  spell: SpellData,
  casterUnitIds: ObjectNames[],
  researchedAtBuildingIds: ObjectNames[]
): LearnSpellEntry {
  const badges: string[] = [];

  if (spell.instantDamage) {
    badges.push(`${spell.instantDamage} instant dmg`);
  }
  if (spell.dotDamage && spell.dotDuration) {
    const intervalSec = (spell.dotTickInterval ?? 1000) / 1000;
    badges.push(`${spell.dotDamage} dmg / ${intervalSec}s (${spell.dotDuration / 1000}s)`);
  }
  if (spell.instantHeal) {
    badges.push(`+${spell.instantHeal} instant heal`);
  }
  if (spell.hotHeal) {
    const tickSec = (spell.hotTickInterval ?? spell.persistentZone?.tickInterval ?? 1000) / 1000;
    const rateText = tickSec === 1 ? `+${spell.hotHeal} heal/s` : `+${spell.hotHeal} heal / ${tickSec}s`;
    if (spell.persistentZone) {
      badges.push(`${rateText} (${spell.persistentZone.duration / 1000}s zone)`);
    } else if (spell.hotDuration) {
      badges.push(`${rateText} (${spell.hotDuration / 1000}s)`);
    } else {
      badges.push(rateText);
    }
  }
  if (spell.stunDuration) {
    badges.push(`Stun ${spell.stunDuration / 1000}s`);
  }
  if (spell.slowAmount && spell.slowDuration) {
    badges.push(`Slow ${Math.round(spell.slowAmount * 100)}% (${spell.slowDuration / 1000}s)`);
  }
  if (spell.persistentZone && !spell.hotHeal) {
    badges.push(`${spell.persistentZone.duration / 1000}s zone`);
  }
  if (spell.spawnPrefab) {
    const summoned = getPwActorDefinition(spell.spawnPrefab.prefabName, null)?.components?.info?.name;
    const durationSuffix = spell.spawnPrefab.duration ? ` (${spell.spawnPrefab.duration / 1000}s)` : "";
    badges.push(`Summons ${summoned ?? spell.spawnPrefab.prefabName}${durationSuffix}`);
  }

  const { targeting } = spell;
  const filter = "filter" in targeting ? targeting.filter : undefined;
  const targets: string[] = [];
  if (filter?.enemies) targets.push("Enemies");
  if (filter?.allies) targets.push("Allies");
  if ((targeting.mode === "self" && !filter) || filter?.self) targets.push("Self");
  const targetModeLabels: Record<typeof targeting.mode, string> = {
    unit: "Single Target",
    point: "Ground",
    circle: "Ground / Area",
    line: "Line",
    cone: "Cone",
    self: "Self",
    teleport: "Teleport"
  };
  const targetMode = targetModeLabels[targeting.mode];
  const range =
    "range" in targeting ? targeting.range : "length" in targeting ? targeting.length : 0;
  const aoeRadius =
    targeting.mode === "circle" ? targeting.radius : targeting.mode === "self" ? (targeting.radius ?? 0) : 0;
  const targetSummary = targets.length > 0 ? `${targetMode} (${targets.join(", ")})` : targetMode;

  return {
    id: spell.type,
    name: spell.name,
    description: spell.description,
    icon: spell.icon ? { atlasKey: spell.icon.key, frame: spell.icon.frame } : null,
    cooldownMs: spell.cooldown,
    range,
    aoeRadius,
    targetSummary,
    damageTypeLabel: spell.damageType !== undefined ? DAMAGE_TYPE_LABELS[spell.damageType] : null,
    effectBadges: badges,
    autocastDefault: Boolean(spell.autocastDefault),
    requiresResearch: spell.requiresResearch ?? null,
    researchedAtBuildingIds,
    casterUnitIds
  };
}

/** Determines whether an actor moves on ground, flies, sails, or is stationary. */
export function resolveMovementDomain(
  actorId: ObjectNames,
  definition: PrefabDefinition,
  isBuilding: boolean
): LearnMovementDomain {
  if (isBuilding) {
    return "stationary";
  }
  if (definition.components?.flying) {
    return "flying";
  }
  if (NAVAL_UNIT_IDS.has(actorId)) {
    return "naval";
  }
  return "ground";
}

/** Classifies a unit into its tactical roster role directly from its definition components. */
export function resolveUnitRole(
  actorId: ObjectNames,
  definition: PrefabDefinition,
  movementDomain: LearnMovementDomain,
  attacks: readonly LearnWeaponStats[]
): LearnUnitRole {
  if (definition.components?.builder) {
    return "worker";
  }
  if (movementDomain === "naval") {
    return "naval";
  }
  if (SIEGE_UNIT_IDS.has(actorId)) {
    return "siege";
  }
  if (movementDomain === "flying") {
    return "flying";
  }
  if (
    (definition.components?.spell?.availableSpells?.length ?? 0) >= 2 &&
    (attacks[0]?.isRanged || attacks.length === 0)
  ) {
    return "caster";
  }
  if (attacks.some((weapon) => weapon.isRanged)) {
    return "ranged";
  }
  return "melee";
}

/** Maps a building into a visual lane inside the faction tech tree. */
export function resolveTechBranch(
  buildingId: ObjectNames,
  mainBuildingId: ObjectNames,
  category: string,
  entry: LearnActorEntry
): LearnTechBranch {
  if (buildingId === mainBuildingId || entry.housingProvided > 0) {
    return "core";
  }
  if (category === "Resource Gathering") {
    return "economy";
  }
  if (category === "Defensive Structures" || category === "Wooden Defenses" || category === "Stone Defenses") {
    return "defense";
  }
  return "military";
}

/** Formats tile move duration (ms per tile) into a human-friendly speed tier and tiles/sec value. */
export function formatMoveSpeedLabel(tileMoveDurationMs: number | null): string | null {
  if (!tileMoveDurationMs || tileMoveDurationMs <= 0) {
    return null;
  }
  const tilesPerSec = roundToOneDecimal(1000 / tileMoveDurationMs);
  if (tileMoveDurationMs <= 300) {
    return `Fast (${tilesPerSec} tiles/s)`;
  }
  if (tileMoveDurationMs <= 550) {
    return `Normal (${tilesPerSec} tiles/s)`;
  }
  return `Slow (${tilesPerSec} tiles/s)`;
}

/** Converts constructable placement rules into descriptive text. */
export function formatPlacementRule(rule?: string): string | null {
  if (rule === "coastal") {
    return "Coastal shoreline (bridges land & water)";
  }
  return null;
}

/** Summarizes a worker's gatherer capabilities from {@link GathererDefinition}. */
export function formatGathererSummary(
  gatherer?: NonNullable<PrefabDefinition["components"]>["gatherer"]
): string | null {
  if (!gatherer) {
    return null;
  }
  const targets = gatherer.resourceSourceGameObjectClasses.map(formatEnumIdentifier);
  const sweepText = `Auto-gather radius: ${gatherer.resourceSweepRadius} tiles`;
  return targets.length > 0 ? `${sweepText} (${targets.join(", ")})` : sweepText;
}

/** Extracts notable non-combat building/unit mechanics from specialized components. */
export function extractSpecialTraits(definition: PrefabDefinition): string[] {
  const traits: string[] = [];
  const components = definition.components;

  if (components?.gate) {
    traits.push("Proximity gate: auto-closes when enemies approach; supports manual toggle");
  }
  if (components?.drawbridge) {
    traits.push("Gate-coupled drawbridge: bridges moats in sync with its attached Stone Gate");
  }
  if (components?.moat) {
    const refillSec = Math.round((components.moat.refillDurationMs ?? 6000) / 1000);
    traits.push(`Water moat trench: blocks ground units; refillable by ground units in ${refillSec}s`);
  }
  if (components?.trap) {
    const dmgType = DAMAGE_TYPE_LABELS[components.trap.damageType] ?? "Physical";
    traits.push(
      `Concealed single-use trap: deals ${components.trap.damage} ${dmgType.toLowerCase()} damage on trigger`
    );
  }
  if (components?.navigable?.navigableHeight) {
    traits.push(`Elevated walkable surface (height ${components.navigable.navigableHeight})`);
  }
  if (components?.tendable) {
    traits.push("Renewable tended crop field");
  }
  if (components?.healing) {
    const intervalSec = roundToOneDecimal(components.healing.cooldown / 1000);
    traits.push(
      `Passive healing: +${components.healing.healPerCooldown} HP / ${intervalSec}s within ${components.healing.range} tiles`
    );
  }

  return traits;
}

/** Computes exact stat upgrades between `(targetLevel - 1)` and `targetLevel` using live level overrides. */
export function computeLevelStatDeltas(unitId: ObjectNames, targetLevel: number): string[] {
  const prevDef = getPwActorDefinition(unitId, targetLevel - 1 > 1 ? targetLevel - 1 : null);
  const nextDef = getPwActorDefinition(unitId, targetLevel);
  if (!prevDef || !nextDef) {
    return [];
  }

  const deltas: string[] = [];
  const prevHp = prevDef.components?.health?.maxHealth ?? 0;
  const nextHp = nextDef.components?.health?.maxHealth ?? 0;
  if (nextHp !== prevHp) {
    deltas.push(`Health: ${prevHp} -> ${nextHp}`);
  }

  const prevArmour = prevDef.components?.health?.maxArmour ?? 0;
  const nextArmour = nextDef.components?.health?.maxArmour ?? 0;
  if (nextArmour !== prevArmour) {
    deltas.push(`Armor: ${prevArmour} -> ${nextArmour}`);
  }

  const prevCap = prevDef.components?.container?.capacity ?? 0;
  const nextCap = nextDef.components?.container?.capacity ?? 0;
  if (nextCap !== prevCap) {
    deltas.push(`Transport Capacity: ${prevCap} -> ${nextCap}`);
  }

  const prevAttacks = prevDef.components?.attack?.attacks ?? [];
  const nextAttacks = nextDef.components?.attack?.attacks ?? [];
  const weaponCount = Math.max(prevAttacks.length, nextAttacks.length);
  for (let index = 0; index < weaponCount; index++) {
    const prevAttack = prevAttacks[index];
    const nextAttack = nextAttacks[index];
    if (!prevAttack || !nextAttack) {
      continue;
    }

    const prefix = weaponCount > 1 ? `${formatEnumIdentifier(nextAttack.weaponType)} ` : "";
    if (nextAttack.weaponType !== prevAttack.weaponType) {
      deltas.push(
        `Weapon: ${formatEnumIdentifier(prevAttack.weaponType)} -> ${formatEnumIdentifier(nextAttack.weaponType)}`
      );
    }
    if (nextAttack.damage !== prevAttack.damage) {
      deltas.push(`${prefix}Damage: ${prevAttack.damage} -> ${nextAttack.damage}`);
    }
    if (nextAttack.range !== prevAttack.range) {
      deltas.push(`${prefix}Range: ${prevAttack.range} -> ${nextAttack.range} tiles`);
    }
    if (nextAttack.cooldown !== prevAttack.cooldown) {
      deltas.push(
        `${prefix}Cooldown: ${(prevAttack.cooldown / 1000).toFixed(1)}s -> ${(nextAttack.cooldown / 1000).toFixed(1)}s`
      );
    }
  }

  return deltas;
}

/** Flattens a nested worker {@link ConstructableDefinition} tree into a deduplicated list of building IDs. */
export function flattenConstructables(definition: ConstructableDefinition): ObjectNames[] {
  const collected: ObjectNames[] = [];
  const visit = (current: ConstructableDefinition) => {
    for (const actorId of current.actorNames ?? []) {
      if (!collected.includes(actorId)) {
        collected.push(actorId);
      }
    }
    for (const category of current.constructableCategories ?? []) {
      for (const child of category.constructableDefinitions ?? []) {
        visit(child);
      }
    }
  };
  visit(definition);
  return collected;
}

/** Converts PascalCase or snake_case enum identifiers into spaced readable labels. */
export function formatEnumIdentifier(raw: string): string {
  return raw
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .trim();
}

/** Formats a millisecond duration into a compact seconds string. */
export function formatSeconds(ms: number): string {
  const sec = ms / 1000;
  return Number.isInteger(sec) ? `${sec}s` : `${sec.toFixed(1)}s`;
}

/** Rounds a numeric metric to a single decimal place for concise stat pills. */
export function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}
