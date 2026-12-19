import type Phaser from "phaser";
import type { ActorId, PlayerNumber, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { SnappableComponentData, ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import type { DrawbridgeDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/drawbridge-definition";
import {
  type DrawbridgeCandidateGate,
  type DrawbridgeSnapTarget,
  findDrawbridgeSlotAtTile,
  resolveDrawbridgeSnapTarget
} from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/drawbridge-attachment";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../data/actor-component";
import { getCenterTileCoordUnderObject } from "../../../library/tile-under-object";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { HealthComponent } from "../combat/components/health-component";
import { OwnerComponent } from "../owner-component";
import { GateComponent } from "./gate-component";
import { DrawbridgeComponent } from "./drawbridge-component";
import { SnappableComponent } from "./snappable-component";

function collectGateIdsWithDrawbridge(
  actorIndex: ActorIndexSystem,
  excludeActor?: Phaser.GameObjects.GameObject
): Set<ActorId> {
  const attachedGateIds = new Set<ActorId>();
  for (const actor of actorIndex.getAllIdActors()) {
    if (actor === excludeActor || !actor.active) continue;
    if (getActorComponent(actor, HealthComponent)?.killed) continue;
    const gateId = getActorComponent(actor, DrawbridgeComponent)?.getGateActorId();
    if (gateId) attachedGateIds.add(gateId);
  }
  return attachedGateIds;
}

/**
 * Finds the nearest available attachment slot on an eligible owned gate within
 * the drawbridge's snap radius for building cursor previews.
 */
export function findDrawbridgeSnapTargetInScene(
  scene: Phaser.Scene,
  tilemap: Phaser.Tilemaps.Tilemap,
  pointerTile: Vector2Simple,
  playerNumber: PlayerNumber | undefined,
  definition: DrawbridgeDefinition,
  excludeActor?: Phaser.GameObjects.GameObject
): DrawbridgeSnapTarget | undefined {
  if (playerNumber === undefined) return undefined;
  const actorIndex = getSceneService(scene, ActorIndexSystem);
  if (!actorIndex) return undefined;

  const attachedGateIds = collectGateIdsWithDrawbridge(actorIndex, excludeActor);
  const candidates: DrawbridgeCandidateGate[] = [];

  for (const actor of actorIndex.getAllIdActors()) {
    if (!actor.active || getActorComponent(actor, HealthComponent)?.killed) continue;
    if (!definition.allowedGateNames.includes(actor.name as ObjectNames)) continue;
    if (getActorComponent(actor, OwnerComponent)?.getOwner() !== playerNumber) continue;

    const actorId = getActorComponent(actor, IdComponent)?.id;
    const gateComponent = getActorComponent(actor, GateComponent);
    if (!actorId || !gateComponent) continue;

    const centerTile = getCenterTileCoordUnderObject(tilemap, actor);
    if (!centerTile) continue;

    candidates.push({
      actorId,
      centerTile,
      orientation: gateComponent.getOrientation(),
      hasAttachedDrawbridge: attachedGateIds.has(actorId)
    });
  }

  return resolveDrawbridgeSnapTarget(pointerTile, candidates, definition.snapRadiusTiles);
}

/**
 * Authoritatively validates that `tile` is an unoccupied, valid side slot on
 * `attachedGateActorId` owned by `playerNumber`, returning serializable
 * drawbridge attachment data when valid.
 */
export function validateDrawbridgeCommandAttachment(
  scene: Phaser.Scene,
  tilemap: Phaser.Tilemaps.Tilemap,
  tile: Vector2Simple,
  playerNumber: PlayerNumber,
  attachedGateActorId: ActorId | undefined,
  definition: DrawbridgeDefinition,
  excludeActor?: Phaser.GameObjects.GameObject
): SnappableComponentData | undefined {
  if (!attachedGateActorId) return undefined;
  const actorIndex = getSceneService(scene, ActorIndexSystem);
  if (!actorIndex) return undefined;

  const gate = actorIndex.getActorById(attachedGateActorId);
  if (!gate || !gate.active || getActorComponent(gate, HealthComponent)?.killed) return undefined;
  if (!definition.allowedGateNames.includes(gate.name as ObjectNames)) return undefined;
  if (getActorComponent(gate, OwnerComponent)?.getOwner() !== playerNumber) return undefined;

  const gateComponent = getActorComponent(gate, GateComponent);
  if (!gateComponent) return undefined;

  const attachedGateIds = collectGateIdsWithDrawbridge(actorIndex, excludeActor);
  if (attachedGateIds.has(attachedGateActorId)) return undefined;

  const centerTile = getCenterTileCoordUnderObject(tilemap, gate);
  if (!centerTile) return undefined;

  const slot = findDrawbridgeSlotAtTile(centerTile, gateComponent.getOrientation(), tile);
  if (!slot) return undefined;

  return {
    targetActorId: attachedGateActorId,
    side: slot.side,
    orientation: slot.orientation
  };
}

export function createDrawbridgeSnappable(
  actor: Phaser.GameObjects.GameObject,
  bridge: DrawbridgeComponent
): SnappableComponent {
  const definition = bridge.drawbridgeDefinition;
  return new SnappableComponent(
    (tilemap, tile, player) => {
      const target = findDrawbridgeSnapTargetInScene(actor.scene, tilemap, tile, player, definition, actor);
      if (!target) return undefined;
      return {
        tile: target.slot.tile,
        data: { targetActorId: target.gateActorId, side: target.slot.side, orientation: target.slot.orientation }
      };
    },
    (tilemap, tile, player, data) =>
      !!validateDrawbridgeCommandAttachment(actor.scene, tilemap, tile, player, data.targetActorId, definition, actor),
    () => bridge.getData(),
    (data) => bridge.setData(data)
  );
}
