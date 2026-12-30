import { getGameObjectVisibility } from "./game-object-helper";
import Phaser, { Scene } from "phaser";
import { type PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import {
  type PlayerStateHousing,
  type PlayerStateResources,
  ProbableWafflePlayer,
  type ProbableWafflePlayerDataChangeEvent,
  type ProbableWafflePlayerDataChangeEventPayload,
  type ProbableWafflePlayerDataChangeEventProperty
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleScene } from "../core/probable-waffle.scene";
import type { ProbableWaffleCommunicatorServiceInterface } from "../core/ports/probable-waffle-communicator";
import { getActorComponent, hasActorComponent } from "./actor-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { Observable, Subject } from "rxjs";
import GameProbableWaffleScene from "../world/scenes/GameProbableWaffleScene";
import { BaseScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import { AttackComponent } from "../entity/components/combat/components/attack-component";
import { ProductionComponent } from "../entity/components/production/production-component";
import { GathererComponent } from "../entity/components/resource/gatherer-component";
import { ResourceSourceComponent } from "../entity/components/resource/resource-source-component";
import { SelectableComponent } from "../entity/components/selectable-component";
import { HealthComponent } from "../entity/components/combat/components/health-component";
import { VisionComponent } from "../entity/components/vision-component";
import { ActorIndexSystem } from "../world/services/ActorIndexSystem";
import { OwnerComponent } from "../entity/components/owner-component";
import { getSceneService } from "../world/services/scene-component-helpers";
import { fenceSceneResourceHistory } from "./scene-resource-observation";

type SpectatorSelectionProperty = "selection.set" | "selection.added" | "selection.removed" | "selection.cleared";

interface SpectatorSelectionState {
  actorIds: string[];
  events: Subject<ProbableWafflePlayerDataChangeEvent>;
  shutdownOwner?: GameProbableWaffleScene;
}

/** Spectator selection is presentation state and must never enter a player or network state stream. */
const spectatorSelections = new WeakMap<ProbableWaffleCommunicatorServiceInterface, SpectatorSelectionState>();

function getSpectatorSelectionState(scene: ProbableWaffleScene): SpectatorSelectionState {
  const communicator = scene.communicator;
  let state = spectatorSelections.get(communicator);
  if (!state) {
    state = { actorIds: [], events: new Subject<ProbableWafflePlayerDataChangeEvent>() };
    spectatorSelections.set(communicator, state);
  }

  if (scene instanceof GameProbableWaffleScene && state.shutdownOwner !== scene) {
    state.shutdownOwner = scene;
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      state?.events.complete();
      spectatorSelections.delete(communicator);
    });
  }
  return state;
}

/**
 * Defines the closed probable waffle scene data key classification. Use an explicit member rather than a
 * free-form string so branching, persistence, and diagnostics share the same vocabulary.
 */
export enum ProbableWaffleSceneDataKey {
  /**
   * Selects the `SnapshotApplyInProgress` case of {@link ProbableWaffleSceneDataKey}. Use this explicit member
   * when the surrounding flow requires this distinct policy or state; never substitute a free-form string.
   */
  SnapshotApplyInProgress = "snapshotApplyInProgress",
  /**
   * Optional temporal value for {@link ProbableWaffleSceneDataKey}. It anchors ordering, expiry, or presentation
   * timing and must use the time domain declared by the enclosing contract.
   */
  SnapshotApplySuppressedUntilTick = "snapshotApplySuppressedUntilTick"
}

export function isSnapshotApplyInProgress(scene: Scene): boolean {
  return scene.data.get(ProbableWaffleSceneDataKey.SnapshotApplyInProgress) === true;
}

export function setSnapshotApplyInProgress(scene: Scene, inProgress: boolean): void {
  if (inProgress) fenceSceneResourceHistory(scene, "snapshot_restore_before_write");
  scene.data.set(ProbableWaffleSceneDataKey.SnapshotApplyInProgress, inProgress);
}

export function getSnapshotApplySuppressedUntilTick(scene: Scene): number | undefined {
  const value = scene.data.get(ProbableWaffleSceneDataKey.SnapshotApplySuppressedUntilTick);
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function setSnapshotApplySuppressedUntilTick(scene: Scene, tick: number): void {
  scene.data.set(ProbableWaffleSceneDataKey.SnapshotApplySuppressedUntilTick, tick);
}

export function getPlayer(scene: Scene, playerNumber?: PlayerNumber): ProbableWafflePlayer | undefined {
  if (!scene) {
    console.error("Scene is undefined");
    return undefined;
  }
  if (!(scene instanceof BaseScene)) throw new Error("scene is not instanceof BaseScene");
  if (playerNumber === undefined) {
    playerNumber = scene.baseGameData.user.playerNumber;
  }
  if (playerNumber === undefined) {
    return undefined;
  }
  return scene.baseGameData.gameInstance.getPlayerByNumber(playerNumber);
}

export function getAllPlayers(scene: Scene): ProbableWafflePlayer[] {
  if (!scene) {
    console.error("Scene is undefined");
    return [];
  }
  if (!(scene instanceof BaseScene)) throw new Error("scene is not instanceof BaseScene");
  return scene.baseGameData.gameInstance.players;
}

/** Returns the local player's number, or `undefined` when this client is only observing. */
export function getCurrentPlayerNumber(scene: Scene): number | undefined {
  if (!scene) {
    console.error("Scene is undefined");
    return undefined;
  }
  if (!(scene instanceof BaseScene)) throw new Error("scene is not instanceof BaseScene");
  if (scene.isSpectator) return undefined;
  return (
    scene.baseGameData.gameInstance.gameState?.data.campaignMission?.activeControlPlayerNumber ??
    scene.playerOrNull?.playerNumber
  );
}

/** Replay perspective can reveal allied information without changing who locally owns commands. */
export function getVisibilityViewerPlayerNumber(scene: Scene): number | undefined {
  const replayPlayer =
    scene instanceof ProbableWaffleScene ? scene.baseGameData.replayPerspectivePlayerNumber : undefined;
  return replayPlayer ?? getCurrentPlayerNumber(scene);
}

export function getCommunicator(scene: Scene): ProbableWaffleCommunicatorServiceInterface {
  if (!scene) {
    console.error("Scene is undefined");
  }
  if (!(scene instanceof BaseScene)) throw new Error("scene is not instanceof BaseScene");

  return scene.baseGameData.communicator;
}

export function hasMultiplayerCommandRelay(scene: Scene): boolean {
  return !!getCommunicator(scene).gameCommandChanged;
}

export function isRealtimeMultiplayerMatch(scene: Scene): boolean {
  if (!(scene instanceof BaseScene)) {
    return false;
  }

  return hasMultiplayerCommandRelay(scene) && !scene.baseGameData.gameInstance.gameInstanceMetadata.isReplay();
}

export function sendPlayerStateEvent(
  scene: Scene,
  property: ProbableWafflePlayerDataChangeEventProperty,
  payloadIn: ProbableWafflePlayerDataChangeEventPayload,
  playerNumber?: PlayerNumber,
  options?: {
    /**
     * When true in multiplayer, emit only locally and do not send to server.
     * This is used for UI/local mirror state that should not enter lockstep relay.
     */
    localOnlyInMultiplayer?: boolean;
    /**
     * When true, suppresses this player-state event while a reconnect/desync snapshot
     * is being applied, so transient actor recreation side-effects cannot perturb
     * the restored authoritative state.
     */
    suppressDuringSnapshotRestore?: boolean;
  }
): void {
  if (!(scene instanceof BaseScene)) throw new Error("Scene is not of type BaseScene");
  if (options?.suppressDuringSnapshotRestore && isSnapshotApplyInProgress(scene)) {
    return;
  }

  const communicator = getCommunicator(scene);
  const playerNumberToSend = playerNumber ?? scene.playerOrNull?.playerNumber;
  if (playerNumberToSend === undefined) {
    if (!scene.isSpectator) {
      console.warn(`[PlayerState] Skipping ${property} because the local player number is not ready yet.`);
    }
    return;
  }
  const data = {
    playerNumber: playerNumberToSend,
    ...payloadIn
  } satisfies ProbableWafflePlayerDataChangeEventPayload;

  const event = {
    property,
    data,
    gameInstanceId: scene.gameInstanceId,
    emitterUserId: scene.userId
  };

  if (hasMultiplayerCommandRelay(scene) && options?.localOnlyInMultiplayer) {
    communicator.playerChanged?.sendLocally(event);
    return;
  }

  communicator.playerChanged?.send(event);
}

export function emitEventSelection(
  scene: Phaser.Scene,
  property: SpectatorSelectionProperty,
  actorIds?: string[],
  inspectNeutralResource = false
) {
  if (!(scene instanceof ProbableWaffleScene)) throw new Error("Scene is not of type ProbableWaffleScene");
  if (scene.isSpectator) {
    const state = getSpectatorSelectionState(scene);
    const changedIds = [
      ...new Set(actorIds?.filter((id): id is string => typeof id === "string" && id.length > 0) ?? [])
    ];
    switch (property) {
      case "selection.set":
        state.actorIds = changedIds;
        break;
      case "selection.added":
        state.actorIds = [...new Set([...state.actorIds, ...changedIds])];
        break;
      case "selection.removed": {
        const removedIds = new Set(changedIds);
        state.actorIds = state.actorIds.filter((id) => !removedIds.has(id));
        break;
      }
      case "selection.cleared":
        state.actorIds = [];
        break;
    }

    state.events.next({
      property,
      data: { playerStateData: { selection: changedIds } },
      gameInstanceId: scene.gameInstanceId,
      emitterUserId: scene.userId
    });
    return;
  }
  const player = getPlayer(scene);
  if (player?.playerNumber === undefined) {
    console.warn(`[Selection] Skipping ${property} because the local player is not ready yet.`);
    return;
  }
  const inspectedResourceId =
    property === "selection.set" && inspectNeutralResource ? getInspectableResourceId(scene, actorIds?.[0]) : undefined;
  const sanitizedActorIds = inspectedResourceId
    ? [inspectedResourceId]
    : sanitizeOwnedActorIds(scene, actorIds, player.playerNumber);
  if (
    !inspectedResourceId &&
    property !== "selection.cleared" &&
    actorIds &&
    sanitizedActorIds.length !== actorIds.length
  ) {
    console.warn(
      `[Selection] Sanitized ${actorIds.length - sanitizedActorIds.length} stale actor IDs before sending ${property}.`
    );
  }
  const playerChanged = scene.communicator.playerChanged;
  if (!playerChanged) {
    return;
  }
  const event: ProbableWafflePlayerDataChangeEvent = {
    property,
    data: {
      playerNumber: player.playerNumber,
      playerStateData: {
        selection: property === "selection.cleared" ? actorIds : sanitizedActorIds
      }
    },
    gameInstanceId: scene.gameInstanceId,
    emitterUserId: scene.userId
  };
  if (inspectedResourceId) playerChanged.sendLocally(event);
  else playerChanged.send(event);
}

/** Resource inspection is local presentation. Command groups continue to use owned actor IDs. */
function getInspectableResourceId(scene: Phaser.Scene, actorId: string | undefined): string | undefined {
  if (!actorId) return undefined;
  const actor = getSceneService(scene, ActorIndexSystem)?.getActorById(actorId);
  if (!actor?.active || getGameObjectVisibility(actor)?.visible === false) return undefined;
  if (getActorComponent(actor, OwnerComponent)?.getOwner() !== undefined) return undefined;
  if (!hasActorComponent(actor, SelectableComponent) || !hasActorComponent(actor, ResourceSourceComponent))
    return undefined;
  return actorId;
}

export function sanitizeOwnedActorIds(
  scene: Phaser.Scene,
  actorIds: string[] | undefined,
  playerNumber: PlayerNumber | undefined
): string[] {
  if (!actorIds?.length || playerNumber === undefined) {
    return actorIds ?? [];
  }

  const actorIndex = getSceneService(scene, ActorIndexSystem);
  if (!actorIndex) {
    return actorIds;
  }

  const sanitized: string[] = [];
  const seen = new Set<string>();
  for (const actorId of actorIds) {
    if (!actorId || seen.has(actorId)) {
      continue;
    }
    const actor = actorIndex.getActorById(actorId);
    const owner = actor ? getActorComponent(actor, OwnerComponent)?.getOwner() : undefined;
    if (actor?.active && owner === playerNumber) {
      sanitized.push(actorId);
      seen.add(actorId);
    }
  }
  return sanitized;
}

export function listenToPlayerChangedChanged(scene: Scene, searchString: string) {
  if (!(scene instanceof ProbableWaffleScene)) throw new Error("Scene is not of type ProbableWaffleScene");
  const player = getPlayer(scene);
  return scene.communicator.playerChanged?.onWithFilter(
    (p) => p.data.playerNumber === player?.playerNumber && p.property.startsWith(searchString)
  );
}

export function emitResource(
  scene: Scene,
  action: "resource.added" | "resource.removed",
  resources: Partial<PlayerStateResources>,
  playerNumber?: PlayerNumber
) {
  sendPlayerStateEvent(
    scene,
    action,
    {
      playerStateData: {
        resources: resources as PlayerStateResources
      }
    },
    playerNumber,
    {
      localOnlyInMultiplayer: true,
      suppressDuringSnapshotRestore: true
    }
  );
}

export function emitHousing(
  scene: Scene,
  action: "housing.added" | "housing.removed" | "housing.current.increased" | "housing.current.decreased",
  housing: Partial<PlayerStateHousing>,
  playerNumber?: PlayerNumber
) {
  sendPlayerStateEvent(
    scene,
    action,
    {
      playerStateData: {
        housing: housing as PlayerStateHousing
      }
    },
    playerNumber,
    {
      localOnlyInMultiplayer: true,
      suppressDuringSnapshotRestore: true
    }
  );
}

export function listenToSelectionEvents(scene: Scene): Observable<ProbableWafflePlayerDataChangeEvent> | undefined {
  if (!(scene instanceof ProbableWaffleScene)) throw new Error("Scene is not of type ProbableWaffleScene");
  if (scene.isSpectator) return getSpectatorSelectionState(scene).events.asObservable();
  const player = getPlayer(scene);
  return scene.communicator.playerChanged?.onWithFilter(
    (p) => p.data.playerNumber === player?.playerNumber && p.property.startsWith("selection.")
  );
}

export function getSelectedActors(scene: Phaser.Scene): Phaser.GameObjects.GameObject[] {
  if (!(scene instanceof GameProbableWaffleScene)) throw new Error("Scene is not of type GameProbableWaffleScene");
  const selectionGuids = scene.isSpectator
    ? getSpectatorSelectionState(scene).actorIds
    : getPlayer(scene)?.getSelection();
  if (!selectionGuids) return [];
  return scene.children.getChildren().filter((child) => {
    const idComponent = getActorComponent(child, IdComponent);
    if (!idComponent || !idComponent.id) return false;
    if (!selectionGuids.includes(idComponent.id)) return false;
    const healthComponent = getActorComponent(child, HealthComponent);
    if (healthComponent && healthComponent.killed) return false;
    const visionComponent = getActorComponent(child, VisionComponent);
    // noinspection RedundantIfStatementJS
    if (visionComponent && !visionComponent.visibilityByCurrentPlayer) return false;

    return true;
  });
}

export function getSelectableSceneChildren(scene: Phaser.Scene): Phaser.GameObjects.GameObject[] {
  return scene.children.list.filter(
    (actor) =>
      hasActorComponent(actor, SelectableComponent) &&
      hasActorComponent(actor, IdComponent) &&
      actor.getData("campaign.selectable") !== false &&
      (!(scene instanceof ProbableWaffleScene) ||
        scene.baseGameData.replayPerspectivePlayerNumber === undefined ||
        getGameObjectVisibility(actor)?.visible !== false)
  );
}

/**
 * Priority list:
 * - Attack
 * - Production
 * - Gatherer
 */
export function sortActorsByPriority(actors: Phaser.GameObjects.GameObject[]): Phaser.GameObjects.GameObject[] {
  return actors.sort((a, b) => {
    const attackComponent = getActorComponent(a, AttackComponent);
    if (attackComponent) return -1;
    const productionComponent = getActorComponent(a, ProductionComponent);
    if (productionComponent) return -1;
    const gathererComponent = getActorComponent(a, GathererComponent);
    if (gathererComponent) return -1;
    return 1;
  });
}

export function getPlayers(scene: Scene): ProbableWafflePlayer[] {
  if (!(scene instanceof BaseScene)) throw new Error("Scene is not of type BaseScene");
  return scene.baseGameData.gameInstance.players;
}
