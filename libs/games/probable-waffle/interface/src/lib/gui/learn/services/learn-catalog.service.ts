import { Injectable } from "@angular/core";
import { FactionDefinitions } from "@fuzzy-waddle/probable-waffle-gameplay";
import type { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import type { ConstructableDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/construction/constructable-category";
import type { ResearchData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/research/research-data";
import { researchDefinitions } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/research/research-definitions";
import { spellDefinitions } from "@fuzzy-waddle/probable-waffle-phaser/entity/components/combat/spell-definitions";
import { getPwActorDefinition } from "@fuzzy-waddle/probable-waffle-phaser/prefabs/definitions/actor-definitions";
import type { PrefabDefinition } from "@fuzzy-waddle/probable-waffle-phaser/prefabs/definitions/prefab-definition";
import { FactionType, ObjectNames, ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import type {
  LearnActorEntry,
  LearnBuildingCategoryGroup,
  LearnCatalogSnapshot,
  LearnFactionSummary,
  LearnLevelSnapshot,
  LearnMechanicArticle,
  LearnSpellEntry,
  LearnSpriteRef,
  LearnTechBranch,
  LearnTechTreeNodeView,
  LearnTechTreeTier,
  LearnUpgradeEntry
} from "../models/learn-models";
import type { LearnCatalogServiceInterface } from "./learn-catalog.service.interface";
import {
  buildSpellEntry,
  computeLevelStatDeltas,
  extractSpecialTraits,
  extractSpriteRef,
  flattenConstructables,
  formatEnumIdentifier,
  formatGathererSummary,
  formatMoveSpeedLabel,
  formatPlacementRule,
  formatResourceCosts,
  formatWeaponStats,
  PHYSICAL_TYPE_LABELS,
  resolveMovementDomain,
  resolveTechBranch,
  resolveUnitRole
} from "./learn-definition-formatters";
import { deriveActorMatchups, type MatchupActorProfile } from "./learn-matchups";
import { buildLearnMechanicsArticles } from "./learn-mechanics";

const RANK_CHARACTER_ICON_PATHS: Partial<Record<ObjectNames, string>> = {
  [ObjectNames.TivaraMacemanMale]: "character_icons/tivara/maceman_male",
  [ObjectNames.TivaraSlingshotFemale]: "character_icons/tivara/slingshot_female",
  [ObjectNames.SkaduweeMagicianFemale]: "character_icons/skaduwee/magician_female",
  [ObjectNames.SkaduweeRangedFemale]: "character_icons/skaduwee/ranged_female",
  [ObjectNames.SkaduweeWarriorMale]: "character_icons/skaduwee/warrior_male"
};

const SIEGE_RANK_TWO_SPRITES: Partial<Record<ObjectNames, LearnSpriteRef>> = {
  [ObjectNames.Ballista]: { atlasKey: "siege_weapons_ballista", frame: "level2/move/s/0.png" },
  [ObjectNames.Catapult]: { atlasKey: "siege_weapons_catapult", frame: "level2/move/s/0.png" }
};

function getRankPortraitSprite(actorId: ObjectNames, level: number): LearnSpriteRef | null {
  if (level === 2 || level === 3) {
    const iconBase = RANK_CHARACTER_ICON_PATHS[actorId];
    if (iconBase) {
      return { atlasKey: "factions", frame: `${iconBase}_lvl${level}.png` };
    }
  }
  return level === 2 ? (SIEGE_RANK_TWO_SPRITES[actorId] ?? null) : null;
}

interface FactionLoreMetadata {
  readonly subtitle: string;
  readonly overview: string;
  readonly playstyleHighlights: readonly string[];
  readonly accentColor: string;
}

/** Curated narrative framing per faction; all rosters, stats, costs, and tech graphs are derived from definitions. */
const FACTION_METADATA: Record<FactionType, FactionLoreMetadata> = {
  [FactionType.Tivara]: {
    subtitle: "Desert Citadel & Ritual Siegecraft",
    overview:
      "Rooted in ancient sands and ritual stonework, Tivara blends resilient melee frontlines with cursed ranged casters, venomous desert beasts, and formidable fortifications.",
    playstyleHighlights: [
      "Durable Anubian Mauler frontlines backed by spell-wielding Cursed Banshees",
      "Hall of Echoing Rites unlocks specialized creatures like Alchemists, Corpys, and Medusas",
      "Strong fire, frost, and healing rain spells for sustained pitched battles"
    ],
    accentColor: "#f0c46b"
  },
  [FactionType.Skaduwee]: {
    subtitle: "Shadow Frost & Swift Dominion",
    overview:
      "Emerging from frozen shadows, Skaduwee combines long-range Ravenmark archers and high-impact Umbramancers with swift aerial Mirks, elusive Banshees, and icy ambush traps.",
    playstyleHighlights: [
      "Superior aerial scouting and harassment via the Owlery (Mirks & Banshees)",
      "High-output frost sorcery, freeze crowd-control, and healing support from Umbramancers",
      "Exclusive Thin Ice Piranhas traps and shadow ambush tactics"
    ],
    accentColor: "#63c6e8"
  }
};

interface CollectedFactionGraph {
  readonly factionType: FactionType;
  readonly mainBuildingId: ObjectNames;
  readonly workerId: ObjectNames | null;
  readonly buildingIds: ObjectNames[];
  readonly unitIds: ObjectNames[];
  readonly buildingGroups: LearnBuildingCategoryGroup[];
  readonly categoryByBuilding: Map<ObjectNames, string>;
}

/**
 * Builds and caches the read-only AOTA Learn catalog directly from Probable Waffle's prefab, faction,
 * research, and spell definitions without instantiating Phaser or duplicating gameplay stats.
 */
@Injectable({
  providedIn: "root"
})
export class LearnCatalogService implements LearnCatalogServiceInterface {
  private cachedSnapshot: LearnCatalogSnapshot | null = null;

  getCatalog(): LearnCatalogSnapshot {
    if (!this.cachedSnapshot) {
      this.cachedSnapshot = this.buildCatalog();
    }
    return this.cachedSnapshot;
  }

  getFaction(factionType: FactionType): LearnFactionSummary | undefined {
    return this.getCatalog().factions.find((faction) => faction.factionType === factionType);
  }

  getActor(actorId: ObjectNames): LearnActorEntry | undefined {
    return this.getCatalog().actorsById[actorId];
  }

  getUpgrade(upgradeId: ResearchType): LearnUpgradeEntry | undefined {
    return this.getCatalog().upgradesById[upgradeId];
  }

  getSpell(spellId: SpellType): LearnSpellEntry | undefined {
    return this.getCatalog().spellsById[spellId];
  }

  getMechanics(): readonly LearnMechanicArticle[] {
    return this.getCatalog().mechanics;
  }

  /** Traverses faction definitions, worker build trees, production lists, research, and spells once. */
  private buildCatalog(): LearnCatalogSnapshot {
    const factionGraphs: CollectedFactionGraph[] = [];
    const actorFactions = new Map<ObjectNames, Set<FactionType>>();
    const producersByActor = new Map<ObjectNames, Set<ObjectNames>>();
    const unlocksByBuilding = new Map<ObjectNames, Set<ObjectNames>>();
    const researchersByResearch = new Map<ResearchType, Set<ObjectNames>>();
    const castersBySpell = new Map<SpellType, Set<ObjectNames>>();
    const categoryByActor = new Map<ObjectNames, string>();

    for (const factionEntry of FactionDefinitions.factions) {
      const mainBuildingId = factionEntry.value.mainBuildingActorName;
      if (!mainBuildingId) {
        continue;
      }

      const graph = this.collectFactionGraph(factionEntry.type, mainBuildingId);
      factionGraphs.push(graph);

      for (const buildingId of graph.buildingIds) {
        addToSetMap(actorFactions, buildingId, factionEntry.type);
        const category = graph.categoryByBuilding.get(buildingId);
        if (category && !categoryByActor.has(buildingId)) {
          categoryByActor.set(buildingId, category);
        }
      }

      for (const unitId of graph.unitIds) {
        addToSetMap(actorFactions, unitId, factionEntry.type);
      }
    }

    const allActorIds = Array.from(actorFactions.keys());
    const allActorIdSet = new Set<ObjectNames>(allActorIds);

    for (const actorId of allActorIds) {
      const definition = getPwActorDefinition(actorId, null);
      if (!definition) {
        continue;
      }

      const components = definition.components;
      for (const produced of components?.production?.availableProduceActors ?? []) {
        if (allActorIdSet.has(produced)) {
          addToSetMap(producersByActor, produced, actorId);
        }
      }

      for (const researchId of components?.research?.availableResearch ?? []) {
        addToSetMap(researchersByResearch, researchId, actorId);
      }

      for (const spellId of components?.spell?.availableSpells ?? []) {
        addToSetMap(castersBySpell, spellId, actorId);
      }

      const prerequisites = [
        ...(components?.requirements?.actors ?? []),
        ...(components?.buildingPrerequisites?.requiresAllOf ?? []),
        ...(components?.buildingPrerequisites?.requiresAnyOf ?? [])
      ];
      for (const required of prerequisites) {
        if (allActorIdSet.has(required) && required !== actorId) {
          addToSetMap(unlocksByBuilding, required, actorId);
        }
      }
    }

    const spellsById: Partial<Record<SpellType, LearnSpellEntry>> = {};
    for (const [spellId, casters] of castersBySpell.entries()) {
      const spell = spellDefinitions[spellId];
      if (!spell) {
        continue;
      }
      spellsById[spellId] = buildSpellEntry(
        spell,
        Array.from(casters),
        spell.requiresResearch ? Array.from(researchersByResearch.get(spell.requiresResearch) ?? []) : []
      );
    }

    const upgradesById: Partial<Record<ResearchType, LearnUpgradeEntry>> = {};
    const upgradeIdsByUnit = new Map<ObjectNames, ResearchType[]>();

    for (const research of Object.values(researchDefinitions)) {
      const researchBuildingIds = this.resolveResearchBuildings(research, researchersByResearch, allActorIdSet);
      const targetUnitId = research.upgradesUnit?.unitType ?? null;
      const unlocksSpellId = research.unlocksSpell ?? null;

      const relevantByUnit = targetUnitId !== null && allActorIdSet.has(targetUnitId);
      const relevantBySpell = unlocksSpellId !== null && castersBySpell.has(unlocksSpellId);
      if (!relevantByUnit && !relevantBySpell) {
        continue;
      }

      const factionSet = new Set<FactionType>();
      if (targetUnitId) {
        for (const faction of actorFactions.get(targetUnitId) ?? []) {
          factionSet.add(faction);
        }
      }
      if (unlocksSpellId) {
        for (const casterId of castersBySpell.get(unlocksSpellId) ?? []) {
          for (const faction of actorFactions.get(casterId) ?? []) {
            factionSet.add(faction);
          }
        }
      }

      upgradesById[research.type] = this.buildUpgradeEntry(research, researchBuildingIds, Array.from(factionSet));

      if (targetUnitId) {
        appendUnique(upgradeIdsByUnit, targetUnitId, research.type);
      }
      if (unlocksSpellId) {
        for (const casterId of castersBySpell.get(unlocksSpellId) ?? []) {
          appendUnique(upgradeIdsByUnit, casterId, research.type);
        }
      }
    }

    const draftActors = new Map<ObjectNames, Omit<LearnActorEntry, "strongAgainst" | "weakAgainst">>();
    for (const actorId of allActorIds) {
      const definition = getPwActorDefinition(actorId, null);
      if (!definition) {
        continue;
      }

      const factions = Array.from(actorFactions.get(actorId) ?? []);
      const isBuilding = this.isBuildingDefinition(actorId, definition, factionGraphs);
      draftActors.set(
        actorId,
        this.buildDraftActor(
          actorId,
          definition,
          isBuilding,
          factions,
          categoryByActor.get(actorId) ?? (isBuilding ? "Structures" : "Units"),
          Array.from(producersByActor.get(actorId) ?? []),
          Array.from(unlocksByBuilding.get(actorId) ?? []),
          upgradeIdsByUnit.get(actorId) ?? [],
          allActorIdSet,
          upgradesById
        )
      );
    }

    const matchupProfiles: MatchupActorProfile[] = Array.from(draftActors.values());
    const actorsById: Partial<Record<ObjectNames, LearnActorEntry>> = {};
    for (const draft of draftActors.values()) {
      const matchups = deriveActorMatchups(draft, matchupProfiles, spellsById);
      actorsById[draft.id] = { ...draft, ...matchups };
    }

    const factions: LearnFactionSummary[] = factionGraphs.map((graph) => {
      const factionInfo = FactionDefinitions.factions.find((f) => f.type === graph.factionType)!.value;
      const meta = FACTION_METADATA[graph.factionType];
      const factionUnitSet = new Set(graph.unitIds);
      const factionBuildingSet = new Set(graph.buildingIds);

      const factionUpgradeIds = Object.values(upgradesById)
        .filter((upgrade): upgrade is LearnUpgradeEntry => Boolean(upgrade))
        .filter((upgrade) => upgrade.factionTypes.includes(graph.factionType))
        .map((upgrade) => upgrade.id);

      const factionSpellIds = Object.values(spellsById)
        .filter((spell): spell is LearnSpellEntry => Boolean(spell))
        .filter((spell) => spell.casterUnitIds.some((unitId) => factionUnitSet.has(unitId)))
        .map((spell) => spell.id);

      return {
        factionType: graph.factionType,
        name: factionInfo.name,
        subtitle: meta.subtitle,
        overview: meta.overview,
        playstyleHighlights: meta.playstyleHighlights,
        accentColor: meta.accentColor,
        mainBuildingId: graph.mainBuildingId,
        startingActorIds: factionInfo.initialActors
          .map((initial) => initial.actorName)
          .filter((id) => Boolean(actorsById[id])),
        workerId: graph.workerId,
        unitIds: graph.unitIds,
        buildingIds: graph.buildingIds,
        buildingGroups: graph.buildingGroups,
        upgradeIds: factionUpgradeIds,
        spellIds: factionSpellIds,
        techTreeTiers: this.buildFactionTechTree(graph, actorsById, upgradesById, factionBuildingSet, factionUnitSet)
      };
    });

    return {
      factions,
      actorsById,
      upgradesById,
      spellsById,
      mechanics: buildLearnMechanicsArticles()
    };
  }

  /** Walks from a faction's main hall through its worker's build menu and every building's production list. */
  private collectFactionGraph(factionType: FactionType, mainBuildingId: ObjectNames): CollectedFactionGraph {
    const mainDef = getPwActorDefinition(mainBuildingId, null);
    const mainUnits = mainDef?.components?.production?.availableProduceActors ?? [];
    const workerId =
      mainUnits.find((actorId) => Boolean(getPwActorDefinition(actorId, null)?.components?.builder)) ?? null;

    const buildingIds: ObjectNames[] = [mainBuildingId];
    const buildingGroups: LearnBuildingCategoryGroup[] = [];
    const categoryByBuilding = new Map<ObjectNames, string>([[mainBuildingId, "Core & Military"]]);

    const workerDef = workerId ? getPwActorDefinition(workerId, null) : undefined;
    const constructables = workerDef?.components?.builder?.constructableBuildings;

    if (constructables) {
      const coreBuildings = uniqueOrder([mainBuildingId, ...(constructables.actorNames ?? [])]);
      buildingGroups.push({
        name: "Core & Military",
        icon: extractSpriteRef(mainDef?.components?.info?.smallImage),
        buildingIds: coreBuildings
      });
      for (const id of coreBuildings) {
        if (!buildingIds.includes(id)) {
          buildingIds.push(id);
        }
        categoryByBuilding.set(id, "Core & Military");
      }

      this.collectConstructableCategories(constructables, buildingGroups, buildingIds, categoryByBuilding);
    }

    const unitIds: ObjectNames[] = [];
    for (const buildingId of buildingIds) {
      const buildingDef = getPwActorDefinition(buildingId, null);
      for (const produced of buildingDef?.components?.production?.availableProduceActors ?? []) {
        if (!unitIds.includes(produced)) {
          unitIds.push(produced);
        }
      }
    }

    return { factionType, mainBuildingId, workerId, buildingIds, unitIds, buildingGroups, categoryByBuilding };
  }

  /** Recursively flattens nested worker ConstructableCategory trees into ordered UI groups without importing Phaser classes. */
  private collectConstructableCategories(
    root: ConstructableDefinition,
    groups: LearnBuildingCategoryGroup[],
    buildingIds: ObjectNames[],
    categoryByBuilding: Map<ObjectNames, string>
  ): void {
    for (const category of root.constructableCategories ?? []) {
      const categoryBuildings: ObjectNames[] = [];

      for (const def of category.constructableDefinitions ?? []) {
        for (const actorId of def.actorNames ?? []) {
          if (!categoryBuildings.includes(actorId)) categoryBuildings.push(actorId);
          if (!buildingIds.includes(actorId)) buildingIds.push(actorId);
          if (!categoryByBuilding.has(actorId)) categoryByBuilding.set(actorId, category.text);
        }

        if ((def.constructableCategories?.length ?? 0) > 0) {
          this.collectConstructableCategories(def, groups, buildingIds, categoryByBuilding);
        }
      }

      if (categoryBuildings.length > 0) {
        groups.push({
          name: category.text,
          icon: { atlasKey: category.key, frame: category.frame },
          buildingIds: categoryBuildings
        });
      }
    }
  }

  /** Builds a single actor's definition-derived stats, level snapshots, requirements, and capabilities. */
  private buildDraftActor(
    actorId: ObjectNames,
    definition: PrefabDefinition,
    isBuilding: boolean,
    factionTypes: FactionType[],
    categoryLabel: string,
    producedByBuildingIds: ObjectNames[],
    unlocksActorIds: ObjectNames[],
    upgradeIds: ResearchType[],
    allActorIdSet: Set<ObjectNames>,
    upgradesById: Partial<Record<ResearchType, LearnUpgradeEntry>>
  ): Omit<LearnActorEntry, "strongAgainst" | "weakAgainst"> {
    const components = definition.components;
    const info = components?.info;
    const baseSprite = extractSpriteRef(info?.smallImage);
    const maxLevel = Math.max(definition.meta?.maxLevel ?? 1, components?.level?.maxLevel ?? 1);
    const levels: LearnLevelSnapshot[] = [];

    for (let level = 1; level <= maxLevel; level++) {
      const levelDef = getPwActorDefinition(actorId, level > 1 ? level : null) ?? definition;
      const levelComponents = levelDef.components;
      const levelImage = levelComponents?.info?.smallImage;
      const rankSprite = getRankPortraitSprite(actorId, level);
      levels.push({
        level,
        sprite: levelImage === info?.smallImage ? (rankSprite ?? baseSprite) : extractSpriteRef(levelImage),
        maxHealth: levelComponents?.health?.maxHealth ?? 0,
        maxArmour: levelComponents?.health?.maxArmour ?? 0,
        containerCapacity: levelComponents?.container?.capacity ?? 0,
        attacks: (levelComponents?.attack?.attacks ?? []).map(formatWeaponStats)
      });
    }

    const baseAttacks = levels[0]?.attacks ?? [];
    const movementDomain = resolveMovementDomain(actorId, definition, isBuilding);
    const unitRole = isBuilding ? null : resolveUnitRole(actorId, definition, movementDomain, baseAttacks);
    const tileMoveDurationMs = components?.translatable?.tileMoveDuration ?? null;

    const prerequisitesAllOf = uniqueOrder([
      ...(components?.requirements?.actors ?? []),
      ...(components?.buildingPrerequisites?.requiresAllOf ?? [])
    ]).filter((id) => allActorIdSet.has(id) && id !== actorId);

    const prerequisitesAnyOf: ObjectNames[][] = [];
    const rawAnyOf = (components?.buildingPrerequisites?.requiresAnyOf ?? []).filter(
      (id) => allActorIdSet.has(id) && id !== actorId
    );
    if (rawAnyOf.length === 1 && !prerequisitesAllOf.includes(rawAnyOf[0]!)) {
      prerequisitesAllOf.push(rawAnyOf[0]!);
    } else if (rawAnyOf.length > 1) {
      prerequisitesAnyOf.push(rawAnyOf);
    }

    const constructsBuildingIds = components?.builder?.constructableBuildings
      ? flattenConstructables(components.builder.constructableBuildings).filter((id) => allActorIdSet.has(id))
      : [];

    const researchesUpgradeIds = (components?.research?.availableResearch ?? []).filter((id) =>
      Boolean(upgradesById[id])
    );

    const physicalType = components?.health?.physicalState ?? null;

    return {
      id: actorId,
      kind: isBuilding ? "building" : "unit",
      name: info?.name ?? formatEnumIdentifier(actorId),
      description: info?.description ?? "",
      tooltipHighlights: info?.tooltipDescription ?? [],
      sprite: baseSprite,
      factionTypes,
      isShared: factionTypes.length > 1,
      isMainBuilding: Boolean(definition.meta?.isMainBuilding),
      categoryLabel,
      unitRole,
      physicalType,
      physicalTypeLabel: physicalType ? PHYSICAL_TYPE_LABELS[physicalType] : null,
      movementDomain,
      tileMoveDurationMs,
      moveSpeedLabel: formatMoveSpeedLabel(tileMoveDurationMs),
      visionRange: components?.vision?.range ?? null,
      maxHealth: components?.health?.maxHealth ?? null,
      maxArmour: components?.health?.maxArmour ?? 0,
      healthRegenPerSec: components?.healthRegeneration?.regenerateHealthRate ?? null,
      housingProvided: components?.housing?.housingCapacity ?? 0,
      housingCost: components?.housingCost?.housingNeeded ?? 0,
      containerCapacity: components?.container?.capacity ?? 0,
      isContainable: Boolean(components?.containable?.enabled),
      placementRule: formatPlacementRule(components?.constructable?.placementRule),
      canBeDragPlaced: Boolean(components?.constructable?.canBeDragPlaced),
      resourceDropOffTypes: components?.resourceDrain?.resourceTypes ?? [],
      gathererSummary: formatGathererSummary(components?.gatherer),
      navigableHeight: components?.navigable?.navigableHeight ?? null,
      specialTraits: extractSpecialTraits(definition),
      costs: formatResourceCosts(components?.productionCost?.resources),
      productionTimeMs: components?.productionCost?.productionTime ?? null,
      refundPercent:
        components?.productionCost?.refundFactor !== undefined
          ? Math.round(components.productionCost.refundFactor * 100)
          : null,
      maxLevel,
      levels,
      attacks: baseAttacks,
      spellIds: components?.spell?.availableSpells ?? [],
      upgradeIds,
      prerequisitesAllOf,
      prerequisitesAnyOf,
      producedByBuildingIds,
      producesUnitIds: (components?.production?.availableProduceActors ?? []).filter((id) => allActorIdSet.has(id)),
      constructsBuildingIds,
      researchesUpgradeIds,
      unlocksActorIds
    };
  }

  /** Converts a research definition into a LearnUpgradeEntry and computes exact stat deltas for unit rank upgrades. */
  private buildUpgradeEntry(
    research: ResearchData,
    researchedAtBuildingIds: ObjectNames[],
    factionTypes: FactionType[]
  ): LearnUpgradeEntry {
    const targetUnitId = research.upgradesUnit?.unitType ?? null;
    const targetLevel = research.upgradesUnit?.targetLevel ?? null;

    return {
      id: research.type,
      name: research.name,
      description: research.description,
      icon: research.icon ? { atlasKey: research.icon.key, frame: research.icon.frame } : null,
      kind: research.upgradesUnit ? "unit-upgrade" : "spell-unlock",
      costs: formatResourceCosts(research.cost),
      researchTimeMs: research.researchTime,
      refundPercent: Math.round(research.refundFactor * 100),
      prerequisiteResearchIds: research.prerequisiteResearch ?? [],
      researchedAtBuildingIds,
      targetUnitId,
      targetLevel,
      unlocksSpellId: research.unlocksSpell ?? null,
      statChanges: targetUnitId && targetLevel ? computeLevelStatDeltas(targetUnitId, targetLevel) : [],
      factionTypes
    };
  }

  /** Organizes a faction's buildings into progression tiers for the interactive Tech Tree view. */
  private buildFactionTechTree(
    graph: CollectedFactionGraph,
    actorsById: Partial<Record<ObjectNames, LearnActorEntry>>,
    upgradesById: Partial<Record<ResearchType, LearnUpgradeEntry>>,
    factionBuildingSet: Set<ObjectNames>,
    factionUnitSet: Set<ObjectNames>
  ): LearnTechTreeTier[] {
    const tierByBuilding = new Map<ObjectNames, number>();

    const computeTier = (buildingId: ObjectNames, visiting: Set<ObjectNames>): number => {
      const cached = tierByBuilding.get(buildingId);
      if (cached !== undefined) return cached;
      if (buildingId === graph.mainBuildingId || visiting.has(buildingId)) return 0;

      visiting.add(buildingId);
      const entry = actorsById[buildingId];
      if (!entry) return 1;

      let maxParentTier = 0;
      for (const reqId of entry.prerequisitesAllOf) {
        if (factionBuildingSet.has(reqId)) {
          maxParentTier = Math.max(maxParentTier, computeTier(reqId, visiting));
        }
      }
      for (const anyGroup of entry.prerequisitesAnyOf) {
        const factionMatches = anyGroup.filter((id) => factionBuildingSet.has(id));
        if (factionMatches.length > 0) {
          maxParentTier = Math.max(maxParentTier, Math.min(...factionMatches.map((id) => computeTier(id, visiting))));
        }
      }

      const tier = maxParentTier + 1;

      visiting.delete(buildingId);
      tierByBuilding.set(buildingId, tier);
      return tier;
    };

    const nodesByTier = new Map<number, LearnTechTreeNodeView[]>();
    for (const buildingId of graph.buildingIds) {
      const entry = actorsById[buildingId];
      if (!entry) continue;

      const tier = computeTier(buildingId, new Set<ObjectNames>());
      const branch = resolveTechBranch(
        buildingId,
        graph.mainBuildingId,
        graph.categoryByBuilding.get(buildingId) ?? "",
        entry
      );

      const node: LearnTechTreeNodeView = {
        buildingId,
        tier,
        branch,
        requiresAllOf: entry.prerequisitesAllOf.filter((id) => factionBuildingSet.has(id)),
        requiresAnyOf: entry.prerequisitesAnyOf
          .map((group) => group.filter((id) => factionBuildingSet.has(id)))
          .filter((group) => group.length > 0),
        producesUnitIds: entry.producesUnitIds.filter((id) => factionUnitSet.has(id)),
        researchesUpgradeIds: entry.researchesUpgradeIds.filter(
          (upgradeId) => upgradesById[upgradeId]?.factionTypes.includes(graph.factionType) ?? false
        )
      };

      const bucket = nodesByTier.get(tier) ?? [];
      bucket.push(node);
      nodesByTier.set(tier, bucket);
    }

    const tierLabels: Record<number, string> = {
      0: "Foundation (Main Hall)",
      1: "Tier 1 — Core, Economy & Early Defenses",
      2: "Tier 2 — Advanced Tech & Fortifications",
      3: "Tier 3 — Apex Structures"
    };

    const branchOrder: Record<LearnTechBranch, number> = { core: 0, military: 1, economy: 2, defense: 3 };

    return Array.from(nodesByTier.entries())
      .sort(([tierA], [tierB]) => tierA - tierB)
      .map(([tier, nodes]) => ({
        tier,
        label: tierLabels[tier] ?? `Tier ${tier}`,
        nodes: [...nodes].sort((a, b) => branchOrder[a.branch] - branchOrder[b.branch])
      }));
  }

  /** Collects every playable building that lists or requires a given research item. */
  private resolveResearchBuildings(
    research: ResearchData,
    researchersByResearch: Map<ResearchType, Set<ObjectNames>>,
    allActorIdSet: Set<ObjectNames>
  ): ObjectNames[] {
    const buildings = new Set<ObjectNames>(researchersByResearch.get(research.type) ?? []);
    if (buildings.size === 0) {
      if (research.requiredBuilding && allActorIdSet.has(research.requiredBuilding)) {
        buildings.add(research.requiredBuilding);
      }
      for (const candidate of research.requiredAnyBuildings ?? []) {
        if (allActorIdSet.has(candidate)) {
          buildings.add(candidate);
        }
      }
    }
    return Array.from(buildings);
  }

  /** Identifies buildings via constructable/production metadata and membership in faction build graphs. */
  private isBuildingDefinition(
    actorId: ObjectNames,
    definition: PrefabDefinition,
    factionGraphs: readonly CollectedFactionGraph[]
  ): boolean {
    if (factionGraphs.some((graph) => graph.buildingIds.includes(actorId))) {
      return true;
    }
    return Boolean(definition.components?.constructable || definition.components?.production);
  }
}

function addToSetMap<K, V>(map: Map<K, Set<V>>, key: K, value: V): void {
  const existing = map.get(key) ?? new Set<V>();
  existing.add(value);
  map.set(key, existing);
}

function appendUnique<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key) ?? [];
  if (!list.includes(value)) {
    list.push(value);
    map.set(key, list);
  }
}

function uniqueOrder<T>(items: readonly T[]): T[] {
  return Array.from(new Set(items));
}
