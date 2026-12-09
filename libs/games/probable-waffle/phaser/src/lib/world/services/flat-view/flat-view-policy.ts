import type Phaser from "phaser";
import type { RepresentableDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/representable-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { getActorComponent } from "../../../data/actor-component";
import { getResearchedLevelForActor } from "../../../data/actor-level-utils";
import { getPwActorDefinition } from "../../../prefabs/definitions/actor-definitions";
import type { PrefabDefinition } from "../../../prefabs/definitions/prefab-definition";
import { ColliderComponent } from "../../../entity/components/movement/collider-component";
import { ActorTranslateComponent } from "../../../entity/components/movement/actor-translate-component";
import { FlyingComponent } from "../../../entity/components/movement/flying-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { NavigableComponent } from "../../../entity/components/movement/navigable-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { ConstructionSiteComponent } from "../../../entity/components/construction/construction-site-component";
import { ConstructionGameObjectInterfaceComponent } from "../../../entity/components/construction/construction-game-object-interface-component";
import { ResourceSourceComponent } from "../../../entity/components/resource/resource-source-component";
import { GateComponent } from "../../../entity/components/building/gate-component";
import { RepresentableComponent } from "../../../entity/components/representable-component";

export const FLAT_VIEW_ATLAS_KEY = "outside";

export const FLAT_VIEW_TILE_FRAMES: Record<ResolvedFlatViewSpec["tile"], string> = {
  stone: "tiles_zero_height/stone.png",
  wood: "tiles_zero_height/wood.png",
  wood_2: "tiles_zero_height/wood_2.png"
};

/** Resolved local presentation policy for collapsing one world actor in flat view. */
export interface ResolvedFlatViewSpec {
  readonly tile: Exclude<NonNullable<RepresentableDefinition["flatView"]>["tile"], "none">;
  readonly showIcon: boolean;
  readonly isElevatedStructure: boolean;
  readonly isGate: boolean;
}

/** Low ground-level colliders (e.g. stone piles, mineral deposits) stay unflattened unless elevated or opted in. */
const MIN_COLLAPSIBLE_PROP_HEIGHT_PX = 40;

/**
 * Classifies whether a scene game object should collapse into a flat ground pad in flat view,
 * and picks the zero-height tile material and building-icon overlay behavior from its definition
 * and runtime components.
 */
export function resolveActorFlatViewSpec(
  actor: Phaser.GameObjects.GameObject,
  definitionOverride?: PrefabDefinition
): ResolvedFlatViewSpec | null {
  if (!actor.active) return null;
  if (getActorComponent(actor, HealthComponent)?.killed) return null;
  if (getActorComponent(actor, ActorTranslateComponent) || getActorComponent(actor, FlyingComponent)) return null;

  const definition = definitionOverride ?? resolveDefinitionForActor(actor);
  // Exclude BuildingCursor placement previews, which use createActorCore without an IdComponent.
  const hasId = !!getActorComponent(actor, IdComponent);
  if (
    !hasId &&
    (getActorComponent(actor, ConstructionGameObjectInterfaceComponent) || definition?.components?.constructable)
  ) {
    return null;
  }

  const explicit = definition?.components?.representable?.flatView;
  const navigableComponent = getActorComponent(actor, NavigableComponent);
  const isElevatedStructure = (navigableComponent?.getDestinationHeight() ?? 0) > 0;
  const gateComponent = getActorComponent(actor, GateComponent);
  const isGate = !!gateComponent;

  if (explicit) {
    if (explicit.tile === "none") return null;
    return {
      tile: explicit.tile,
      showIcon: explicit.showIcon ?? defaultShowIcon(actor, definition, isElevatedStructure, isGate),
      isElevatedStructure,
      isGate
    };
  }

  const collider = getActorComponent(actor, ColliderComponent);
  if (!collider?.colliderDefinition?.enabled) return null;

  const resourceSource = getActorComponent(actor, ResourceSourceComponent);
  const isWoodTree = resourceSource?.resourceSourceDefinition.resourceType === ResourceType.Wood;
  if (isWoodTree) {
    return {
      tile: "wood_2",
      showIcon: false,
      isElevatedStructure: false,
      isGate: false
    };
  }

  const isConstructable =
    !!getActorComponent(actor, ConstructionSiteComponent) || !!definition?.components?.constructable;
  const isStructural =
    isConstructable || isGate || definition?.components?.health?.physicalState === ActorPhysicalType.Structural;

  if (isStructural || isElevatedStructure) {
    const tile = resolveStructuralTileMaterial(definition);
    return {
      tile,
      showIcon: defaultShowIcon(actor, definition, isElevatedStructure, isGate),
      isElevatedStructure,
      isGate
    };
  }

  // Static terrain obstacles (cliff blocks, ramps, rock formations): skip tiny ground-level resource piles.
  const height =
    definition?.components?.representable?.height ??
    getActorComponent(actor, RepresentableComponent)?.representableDefinition.height ??
    0;
  if (height > 0 && height <= MIN_COLLAPSIBLE_PROP_HEIGHT_PX) {
    return null;
  }

  return {
    tile: "stone",
    showIcon: false,
    isElevatedStructure: false,
    isGate: false
  };
}

/**
 * Returns true when a movable non-flying actor should project at rendered z = 0 during flat view
 * (for example units standing on walls, towers, or stairs).
 */
export function shouldFlattenActorElevation(actor: Phaser.GameObjects.GameObject): boolean {
  if (!actor.active) return false;
  if (getActorComponent(actor, FlyingComponent)) return false;
  const representable = getActorComponent(actor, RepresentableComponent);
  if (!representable) return false;
  return representable.logicalWorldTransform.z !== 0;
}

function resolveDefinitionForActor(actor: Phaser.GameObjects.GameObject): PrefabDefinition | undefined {
  if (!actor.name) return undefined;
  return getPwActorDefinition(actor.name, getResearchedLevelForActor(actor));
}

function resolveStructuralTileMaterial(definition?: PrefabDefinition): "stone" | "wood" {
  const resources = definition?.components?.productionCost?.resources;
  if (!resources) return "stone";
  const woodCost = resources[ResourceType.Wood] ?? 0;
  const stoneCost = (resources[ResourceType.Stone] ?? 0) + (resources[ResourceType.Minerals] ?? 0);
  if (woodCost > 0 && woodCost >= stoneCost) {
    return "wood";
  }
  return "stone";
}

function defaultShowIcon(
  actor: Phaser.GameObjects.GameObject,
  definition: PrefabDefinition | undefined,
  isElevatedStructure: boolean,
  isGate: boolean
): boolean {
  if (!definition?.components?.info?.smallImage) return false;
  if (isGate) return true;
  // Single-tile walls and stairs render cleanly as continuous flat strips without repeating tiny icons.
  if (isElevatedStructure) {
    const width = definition.components.representable?.width ?? 0;
    return width > 64;
  }
  return (
    !!getActorComponent(actor, ConstructionSiteComponent) ||
    !!definition.components.constructable ||
    definition.components.health?.physicalState === ActorPhysicalType.Structural
  );
}
