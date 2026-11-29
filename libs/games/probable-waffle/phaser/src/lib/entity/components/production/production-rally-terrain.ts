import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import type { ProductionDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/production-definition";
import type { Vector2Simple } from "@fuzzy-waddle/probable-waffle-protocol";
import { getPwActorDefinition } from "../../../prefabs/definitions/actor-definitions";
import type { NavigationService } from "../../../world/services/navigation.service";

export interface ProductionRallyTerrainCapabilities {
  readonly canTravelOnGround: boolean;
  readonly canTravelOnWater: boolean;
}

/**
 * Inspects the runtime definitions of a building's producible units to determine
 * whether any produced unit can travel on ground and/or water tiles.
 */
export function getProductionRallyTerrainCapabilities(
  productionDefinition: ProductionDefinition
): ProductionRallyTerrainCapabilities {
  let canTravelOnGround = false;
  let canTravelOnWater = false;

  const inspectActor = (actorName: ProductionDefinition["availableProduceActors"][number]) => {
    const definition = getPwActorDefinition(actorName, null);
    if (!definition) return;

    const terrainType = definition.components?.translatable?.movementTerrainType;
    if (
      definition.components?.flying ||
      terrainType === MovementTerrainType.Air ||
      terrainType === MovementTerrainType.Amphibious
    ) {
      canTravelOnGround = true;
      canTravelOnWater = true;
    } else if (terrainType === MovementTerrainType.Water) {
      canTravelOnWater = true;
    } else if (definition.components?.translatable) {
      canTravelOnGround = true;
    } else if (definition.meta?.randomOfType?.length) {
      for (const variant of definition.meta.randomOfType) inspectActor(variant);
    }
  };

  for (const actorName of productionDefinition.availableProduceActors) {
    inspectActor(actorName);
  }

  return { canTravelOnGround, canTravelOnWater };
}

/**
 * Validates whether a production building may set its rally point on the given tile.
 * Ground-only buildings cannot rally onto water; water-only buildings cannot rally onto land.
 */
export function canProductionBuildingRallyToTile(
  productionDefinition: ProductionDefinition,
  navigationService: Pick<NavigationService, "isTileNavigable">,
  tile: Vector2Simple
): boolean {
  const { canTravelOnGround, canTravelOnWater } = getProductionRallyTerrainCapabilities(productionDefinition);
  if (!canTravelOnGround && !canTravelOnWater) return true;

  const isWaterTile = navigationService.isTileNavigable(tile, MovementTerrainType.Water);
  return isWaterTile ? canTravelOnWater : canTravelOnGround;
}
