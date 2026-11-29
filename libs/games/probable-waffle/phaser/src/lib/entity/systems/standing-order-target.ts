import type Phaser from "phaser";
import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getActorComponent } from "../../data/actor-component";
import { canActorTraverseTile, getGameObjectCurrentTile } from "../../data/game-object-helper";
import { PawnAiController } from "../../prefabs/ai-agents/controller/pawn-ai-controller";
import { NavigationService } from "../../world/services/navigation.service";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { ContainableComponent } from "../components/building/containable-component";
import { ActorTranslateComponent } from "../components/movement/actor-translate-component";

/** Standing orders are available to mobile pawns that are on the map. */
export function canUseStandingOrder(actor: Phaser.GameObjects.GameObject): boolean {
  return (
    !!getActorComponent(actor, ActorTranslateComponent) &&
    !!getActorComponent(actor, PawnAiController) &&
    !getActorComponent(actor, ContainableComponent)?.isContained()
  );
}

/** Resolve the logical start at command application and reject invalid terrain for this pawn. */
export function getPatrolStartTile(
  actor: Phaser.GameObjects.GameObject,
  destination: Vector3Simple | undefined
): Vector3Simple | undefined {
  if (!destination || !Number.isInteger(destination.x) || !Number.isInteger(destination.y) || destination.z !== 0)
    return;
  const navigation = getSceneService(actor.scene, NavigationService);
  const terrain = getActorComponent(actor, ActorTranslateComponent)?.actorTranslateDefinition.movementTerrainType;
  if (!navigation?.isWithinGridBounds(destination, terrain) || !canActorTraverseTile(actor, navigation, destination))
    return;
  const start = getGameObjectCurrentTile(actor);
  if (start && (start.x !== destination.x || start.y !== destination.y)) return { ...start, z: 0 };
  return undefined;
}
