import type Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { getActorComponent } from "../../../data/actor-component";
import {
  getGameObjectCurrentTile,
  getGameObjectVisibility,
  isGameObjectActiveInActiveScene
} from "../../../data/game-object-helper";
import { arePlayersAllied } from "../../../data/player-relation";
import { getSceneService } from "../scene-component-helpers";
import { NavigationService } from "../navigation.service";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { SceneActorCreator } from "../scene-actor-creator";
import { DepthHelper } from "../depth.helper";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { ContainerComponent } from "../../../entity/components/building/container-component";
import { ContainableComponent } from "../../../entity/components/building/containable-component";
import { TunnelHoleComponent } from "../../../entity/components/building/tunnel-hole-component";
import { RepresentableComponent } from "../../../entity/components/representable-component";
import { ActorTranslateComponent } from "../../../entity/components/movement/actor-translate-component";
import { findLandTunnelPath } from "../tunnel-pathfinding";

/** Returns true if a tile is valid non-water, non-moat land for underground tunneling. */
export function isTunnelableLandTile(scene: Phaser.Scene, tile: Vector2Simple): boolean {
  const nav = getSceneService(scene, NavigationService);
  if (!nav) return false;
  if (nav.isMoatTile(tile)) return false;
  return nav.isTileNavigable(tile, MovementTerrainType.Ground);
}

/** Computes a deterministic land-only tunnel path between two tiles (no water/moats/obstacles). */
export function findTunnelPath(
  scene: Phaser.Scene,
  fromTile: Vector2Simple,
  toTile: Vector2Simple
): Vector2Simple[] | null {
  return findLandTunnelPath(fromTile, toTile, (tile) => isTunnelableLandTile(scene, tile));
}

/** Returns true when `playerNumber` (owner or ally) may use `hole`. */
export function canPlayerUseTunnelHole(
  scene: Phaser.Scene,
  playerNumber: number | undefined,
  hole: Phaser.GameObjects.GameObject
): boolean {
  if (playerNumber === undefined || !isGameObjectActiveInActiveScene(hole)) return false;
  if (!getActorComponent(hole, TunnelHoleComponent)) return false;
  if (getActorComponent(hole, HealthComponent)?.killed) return false;
  const holeOwner = getActorComponent(hole, OwnerComponent)?.getOwner();
  if (holeOwner === undefined) return false;
  return arePlayersAllied(scene, playerNumber, holeOwner);
}

/** Finds the nearest surviving land-reachable allied tunnel hole from `fromTile`. */
export function findNearestSurvivingReachableHole(
  scene: Phaser.Scene,
  fromTile: Vector2Simple,
  playerNumber: number,
  excludedHoleId?: string
): { hole: Phaser.GameObjects.GameObject; holeId: string; path: Vector2Simple[] } | null {
  const actorIndex = getSceneService(scene, ActorIndexSystem);
  if (!actorIndex) return null;

  let best: { hole: Phaser.GameObjects.GameObject; holeId: string; path: Vector2Simple[] } | null = null;
  for (const candidate of actorIndex.getAllIdActors()) {
    const holeId = getActorComponent(candidate, IdComponent)?.id;
    if (!holeId || holeId === excludedHoleId) continue;
    if (!canPlayerUseTunnelHole(scene, playerNumber, candidate)) continue;
    const holeComp = getActorComponent(candidate, TunnelHoleComponent);
    if (!holeComp || holeComp.isDestructionHandled()) continue;

    const candidateTile = getGameObjectCurrentTile(candidate);
    if (!candidateTile) continue;
    const path = findTunnelPath(scene, fromTile, candidateTile);
    if (!path) continue;

    if (!best || path.length < best.path.length || (path.length === best.path.length && holeId < best.holeId)) {
      best = { hole: candidate, holeId, path };
    }
  }
  return best;
}

/** Spawns an owned BadgerTunnelHole at the given tile center. */
export function spawnTunnelHoleAtTile(
  scene: Phaser.Scene,
  tile: Vector2Simple,
  ownerPlayerNumber: number
): Phaser.GameObjects.GameObject | undefined {
  const creator = getSceneService(scene, SceneActorCreator);
  const nav = getSceneService(scene, NavigationService);
  const worldPos = nav?.getTileWorldCenter(tile);
  if (!creator || !worldPos) return undefined;

  return creator.createActorFromDefinition({
    name: ObjectNames.BadgerTunnelHole,
    representable: {
      logicalWorldTransform: { x: worldPos.x, y: worldPos.y, z: 0 }
    },
    owner: {
      ownerId: ownerPlayerNumber
    }
  });
}

/** Interpolates an underground actor's logical and visual position along a tile path. */
export function syncActorPositionAlongPath(
  scene: Phaser.Scene,
  actor: Phaser.GameObjects.GameObject,
  path: Vector2Simple[],
  index: number,
  fraction: number
): void {
  const nav = getSceneService(scene, NavigationService);
  if (!nav || path.length === 0) return;

  const fromTile = path[Math.min(index, path.length - 1)]!;
  const toTile = path[Math.min(index + 1, path.length - 1)]!;
  const fromWorld = nav.getTileWorldCenter(fromTile);
  const toWorld = nav.getTileWorldCenter(toTile);
  if (!fromWorld || !toWorld) return;

  const x = fromWorld.x + (toWorld.x - fromWorld.x) * fraction;
  const y = fromWorld.y + (toWorld.y - fromWorld.y) * fraction;

  const translate = getActorComponent(actor, ActorTranslateComponent);
  const representable = getActorComponent(actor, RepresentableComponent);
  const z = representable?.logicalWorldTransform.z ?? 0;
  if (translate) {
    if (fromWorld.x !== toWorld.x || fromWorld.y !== toWorld.y) {
      translate.turnTowardsPosition?.(toWorld);
    }
    translate.moveActorToLogicalPosition({ x, y, z });
    DepthHelper.setActorDepth(actor);
  } else if (representable) {
    representable.logicalWorldTransform = { x, y, z };
    const positioned = actor as unknown as { setPosition?: (px: number, py: number) => void };
    positioned.setPosition?.(x, y);
    DepthHelper.setActorDepth(actor);
  }
}

/** Places an overflowing unit onto a walkable tile near `hole` and restores visibility. */
export function ejectUnitNearHole(
  scene: Phaser.Scene,
  unit: Phaser.GameObjects.GameObject,
  hole: Phaser.GameObjects.GameObject
): void {
  const nav = getSceneService(scene, NavigationService);
  const spawnTile = nav?.getSpawnPointAroundGameObject(hole) ?? getGameObjectCurrentTile(hole);
  const worldPos = spawnTile ? nav?.getTileWorldCenter(spawnTile) : undefined;
  if (worldPos) {
    const representable = getActorComponent(unit, RepresentableComponent);
    const z = representable?.logicalWorldTransform.z ?? 0;
    const translate = getActorComponent(unit, ActorTranslateComponent);
    if (translate) {
      translate.moveActorToLogicalPosition({ x: worldPos.x, y: worldPos.y, z });
    } else if (representable) {
      representable.logicalWorldTransform = { x: worldPos.x, y: worldPos.y, z };
    }
  }
  const visibility = getGameObjectVisibility(unit);
  visibility?.setVisible(true);
  unit.emit(ContainerComponent.GameObjectVisibilityChanged, true);
}

/** Silently kills a unit trapped in a collapsed tunnel network or a badger buried on dig completion. */
export function killTrappedUnit(unit: Phaser.GameObjects.GameObject): void {
  getActorComponent(unit, ContainableComponent)?.clearContainerReference();
  const health = getActorComponent(unit, HealthComponent);
  if (health) {
    health.destroyActorSilently();
  } else if (unit.active) {
    unit.destroy();
  }
}
