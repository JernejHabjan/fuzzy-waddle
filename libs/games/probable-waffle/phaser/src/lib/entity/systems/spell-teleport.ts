import Phaser from "phaser";
import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../data/actor-component";
import { getActorSystem } from "../../data/actor-system";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { NavigationService } from "../../world/services/navigation.service";
import { MovementOccupancyService } from "../../world/services/movement-occupancy.service";
import { ContainableComponent } from "../components/building/containable-component";
import { PawnAiController } from "../../prefabs/ai-agents/controller/pawn-ai-controller";
import { ActorTranslateComponent } from "../components/movement/actor-translate-component";
import { AnimationActorComponent } from "../components/animation/animation-actor-component";
import { MovementSystem } from "./movement.system";

/** Resolves only the requested tile. A blink has no path or fallback landing. */
export function resolveTeleportLanding(
  actor: Phaser.GameObjects.GameObject,
  tile: Vector2Simple
): Vector3Simple | undefined {
  const navigation = getSceneService(actor.scene, NavigationService);
  const occupancy = getSceneService(actor.scene, MovementOccupancyService);
  const movement = getActorSystem(actor, MovementSystem);
  const actorId = getActorComponent(actor, IdComponent)?.id;
  if (!getActorComponent(actor, ActorTranslateComponent)) return undefined;
  if (
    !navigation ||
    !occupancy ||
    !movement ||
    !actorId ||
    getActorComponent(actor, ContainableComponent)?.isContained()
  )
    return undefined;

  const origin = navigation.getCenterTileCoordUnderObject(actor);
  if (!origin || (origin.x === tile.x && origin.y === tile.y)) return undefined;

  const footprint = occupancy.getActorFootprintAtTile(actor, tile);
  const position = navigation.getTileWorldCenter(tile);
  const height = navigation.getNavigableHeightAtTile(tile);
  if (!position || !footprint.length || !footprint.every((cell) => movement.isLocationNavigable(cell)))
    return undefined;
  if (!occupancy.isFootprintFree(actorId, footprint, height)) return undefined;

  return { ...position, z: height };
}

/** Reuses the normal translation path so rendering, tile indexing and movement listeners see the landing. */
export function relocateSpellCaster(actor: Phaser.GameObjects.GameObject, landing: Vector3Simple): boolean {
  const translate = getActorComponent(actor, ActorTranslateComponent);
  const movement = getActorSystem(actor, MovementSystem);
  if (!translate || !movement) return false;

  getActorComponent(actor, PawnAiController)?.blackboard.resetCurrentOrder();
  movement.cancelMovementForStandingOrder();
  translate.moveActorToLogicalPosition(landing);
  return true;
}

/** Leave a cosmetic copy at departure so arrival can play immediately on the relocated actor. */
export function playTeleportDeparture(actor: Phaser.GameObjects.GameObject, animation: string | undefined): void {
  if (!animation || !(actor instanceof Phaser.GameObjects.Sprite) || !actor.visible) return;
  const clip = getActorComponent(actor, AnimationActorComponent)?.getDirectionalAnimation(animation);
  if (!clip || !actor.scene.anims.exists(clip.key)) return;
  const departure = actor.scene.add.sprite(actor.x, actor.y, actor.texture.key, actor.frame.name);
  departure.setOrigin(actor.originX, actor.originY).setScale(actor.scaleX, actor.scaleY).setDepth(actor.depth);
  departure.setFlipX(clip.mirrorX === true);
  departure.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => departure.destroy());
  departure.play({ key: clip.key, frameRate: clip.frameRate, repeat: 0 });
}
