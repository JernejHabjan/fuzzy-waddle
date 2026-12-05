import Phaser from "phaser";
import { ObjectNames, type ProbableWafflePlayer, type ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiCapabilityCatalogEntry, AiObservedActor } from "@fuzzy-waddle/probable-waffle-gameplay";
import { getActorComponent } from "../../../../data/actor-component";
import { getPwActorDefinition } from "../../../../prefabs/definitions/actor-definitions";
import { ResearchComponent } from "../../../../entity/components/research/research-component";
import { BuilderComponent } from "../../../../entity/components/construction/builder-component";
import { TechTreeService } from "../../../../data/tech-tree/tech-tree.service";
import { getSceneComponent, getSceneService } from "../../../../world/services/scene-component-helpers";
import { TilemapComponent } from "../../../../world/tilemap/tilemap.component";
import {
  capabilityFamilies,
  movementDomains,
  normalizeGatherResourceTypes,
  targetDomains
} from "./ai-observation-capabilities";
import { knownValue } from "../ai-observation-values";
import { projectAiProductionTiming } from "../economy/ai-production-timing";
import {
  resolveAiRuntimeConstructionTimeMs,
  resolveAiRuntimeTrainingTimeMs
} from "../../test-support/browser/ai-runtime-timing-overrides";

type GameObject = Phaser.GameObjects.GameObject;

export function projectActorCapabilities(
  objectName: ObjectNames,
  definition: ReturnType<typeof getPwActorDefinition>,
  level: number
): AiObservedActor["capabilities"] {
  if (!definition) return [];
  const families = capabilityFamilies(definition);
  const domains = movementDomains(definition);
  const supportedTargetDomains = targetDomains(definition);
  return families.map((family) => ({
    id: `${objectName}:${family}:${level}`,
    family,
    level,
    domains,
    targetDomains: supportedTargetDomains,
    capacity: knownValue(definition.components?.container?.capacity ?? 0, 0)
  }));
}

export function projectCatalogEntry(
  actor: GameObject,
  level: number,
  scene: Phaser.Scene
): AiCapabilityCatalogEntry | undefined {
  const objectName = actor.name as ObjectNames;
  const definition = getPwActorDefinition(objectName, level);
  if (!definition) return undefined;
  return projectCatalogDefinition(
    scene,
    objectName,
    definition,
    level,
    getActorComponent(actor, ResearchComponent)?.availableResearch ?? []
  );
}

/** Adds current-tech options and permitted locked recipes needed to plan their prerequisites. */
export function projectAvailableCatalogEntries(
  scene: Phaser.Scene,
  player: ProbableWafflePlayer,
  playerNumber: number,
  catalogEntries: Map<string, AiCapabilityCatalogEntry>
): void {
  const techTree = getSceneService(scene, TechTreeService);
  if (!techTree) return;
  // Never enumerate the global graph here: that would expose another faction's
  // roster even when no opponent actor has been observed.
  const factionActorIds = new Set(techTree.getFactionActorIds(player.factionType!));
  for (const objectName of factionActorIds) {
    const level = techTree.getResearchedLevelForUnit(playerNumber, objectName);
    const definition = getPwActorDefinition(objectName, level);
    if (!definition) continue;
    // Planners need permitted locked recipes to identify missing food and anti-air prerequisites.
    // Native validation and planner prerequisite checks still gate construction and production.
    if (
      !techTree.isAvailable(playerNumber, objectName) &&
      (!techTree.isContentAllowed(playerNumber, "actor", objectName) ||
        (objectName !== ObjectNames.Field &&
          (!targetDomains(definition).includes("air") ||
            techTree.getPrerequisites(playerNumber, objectName).prereqs.researchTypes.length > 0)))
    )
      continue;
    const entry = projectCatalogDefinition(
      scene,
      objectName,
      definition,
      level,
      definition.components?.research?.availableResearch ?? [],
      factionActorIds
    );
    catalogEntries.set(entry.capabilityId, entry);
  }
}

export function projectCatalogDefinition(
  scene: Phaser.Scene,
  objectName: ObjectNames,
  definition: NonNullable<ReturnType<typeof getPwActorDefinition>>,
  level: number,
  researches: readonly ResearchType[],
  factionActorIds?: ReadonlySet<ObjectNames>
): AiCapabilityCatalogEntry {
  const anyOfPrereqs = definition.components?.buildingPrerequisites?.requiresAnyOf ?? [];
  const filteredAnyOf = factionActorIds
    ? anyOfPrereqs.filter((candidate) => factionActorIds.has(candidate))
    : anyOfPrereqs;
  const matchingAnyOf = filteredAnyOf.length > 0 ? filteredAnyOf : anyOfPrereqs;
  const requiredObjectNames = [
    ...new Set([
      ...(definition.components?.requirements?.actors ?? []),
      ...(definition.components?.buildingPrerequisites?.requiresAllOf ?? []),
      ...matchingAnyOf
    ])
  ].sort();

  return {
    capabilityId: `${objectName}:level:${level}`,
    family:
      [
        ...capabilityFamilies(definition),
        definition.components?.attack?.attacks.some((attack) => attack.range >= 4) ? "ranged" : null
      ]
        .filter((family): family is string => family !== null)
        .join("+") || "passive",
    sourceObjectName: objectName,
    effectiveLevel: level,
    movementDomains: movementDomains(definition),
    targetDomains: targetDomains(definition),
    produces: [...(definition.components?.production?.availableProduceActors ?? [])].sort(),
    constructs: definition.components?.builder
      ? [...BuilderComponent.getFlatConstructableBuildings(definition.components.builder.constructableBuildings)].sort()
      : [],
    researches: [...researches].sort(),
    gathers: normalizeGatherResourceTypes(definition.components?.gatherer?.resourceSourceGameObjectClasses),
    acceptsResources: [...(definition.components?.resourceDrain?.resourceTypes ?? [])].sort(),
    housingCapacity: definition.components?.housing?.housingCapacity ?? null,
    housingCost: definition.components?.housingCost?.housingNeeded ?? null,
    cargoCapacity: definition.components?.container?.capacity ?? null,
    ...(definition.components?.productionCost
      ? {
          productionTiming: projectAiProductionTiming(
            {
              ...definition.components.productionCost,
              productionTime: definition.components.constructable
                ? resolveAiRuntimeConstructionTimeMs(
                    scene?.game,
                    objectName,
                    definition.components.productionCost.productionTime
                  )
                : resolveAiRuntimeTrainingTimeMs(
                    scene?.game,
                    objectName,
                    definition.components.productionCost.productionTime
                  )
            },
            definition.components.constructable,
            getPwActorDefinition(objectName, null)?.components?.queue?.queueCount ?? 1
          )
        }
      : {}),
    constructionProfile: {
      requiresAssignedBuilder: (definition.components?.constructable?.maxAssignedBuilders ?? 0) > 0,
      resourceCost: { ...(definition.components?.productionCost?.resources ?? {}) },
      requiredObjectNames,
      footprintRadiusTiles: Math.max(
        0,
        Math.ceil(
          (((definition.components?.representable?.width ?? 0) *
            (definition.components?.collider?.colliderFactorReduction || 1)) /
            (getSceneComponent(scene, TilemapComponent)?.tilemap?.tileWidth ?? TilemapComponent.tileWidth) -
            1) /
            2
        )
      ),
      visionRange: definition.components?.vision?.range ?? null,
      navigableHeight: definition.components?.navigable?.navigableHeight ?? null,
      enterHeight: definition.components?.navigable?.enterHeight ?? null,
      exitHeight: definition.components?.navigable?.exitHeight ?? null
    }
  };
}
