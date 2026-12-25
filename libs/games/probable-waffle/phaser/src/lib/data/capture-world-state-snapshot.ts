import {
  type ProbableWaffleGameInstanceData,
  ProbableWafflePlayerType
} from "@fuzzy-waddle/probable-waffle-protocol";
import type GameProbableWaffleScene from "../world/scenes/GameProbableWaffleScene";
import { getSceneComponent, getSceneService, getSceneSystem } from "../world/services/scene-component-helpers";
import { SceneActorCreator } from "../world/services/scene-actor-creator";
import { AoeZoneManager } from "../entity/systems/aoe-zone-manager";
import { TechTreeService } from "./tech-tree/tech-tree.service";
import { SelectionGroupsComponent } from "../player/human-controller/selection-groups.component";
import { CameraMovementHandler } from "../player/human-controller/cameraMovementHandler";
import { AiPlayerHandler } from "../player/ai-controller/commands/ai-player-handler";
import { SimulationTickService } from "../world/services/simulation-tick.service";
import { RandomService } from "../world/services/random.service";
import { CommandBusService } from "../world/services/multiplayer/command-bus.service";
import { SummonExpiryService } from "../entity/systems/summon-expiry.service";
import { DayNightCycleService } from "../world/services/day-night/day-night-cycle.service";

/**
 * Synchronizes all live scene services into `gameInstance` and returns a detached clone.
 * Shared by manual/auto saves and periodic Skirmish replay keyframes so both restore identically.
 */
export function captureWorldStateSnapshot(scene: GameProbableWaffleScene): ProbableWaffleGameInstanceData {
  const sceneActorCreator = getSceneService(scene, SceneActorCreator);
  if (!sceneActorCreator) throw new Error("SceneActorCreator not found");
  sceneActorCreator.saveAllKnownActorsToGameState();

  saveCurrentPlayerData(scene);
  saveAiPlayersState(scene);
  saveAoeZones(scene);
  saveResearchState(scene);
  saveRandomState(scene);
  saveCommandAuthority(scene);

  const gameState = scene.baseGameData.gameInstance.gameState;
  const tickService = getSceneService(scene, SimulationTickService);
  if (gameState && tickService) gameState.data.simulationTick = tickService.currentTick;
  const dayNightCycleService = getSceneService(scene, DayNightCycleService);
  if (gameState && dayNightCycleService) {
    gameState.data.dayNightElapsedMs = dayNightCycleService.getElapsedMs();
  }

  return structuredClone(scene.baseGameData.gameInstance.data);
}

function saveCurrentPlayerData(scene: GameProbableWaffleScene): void {
  const currentPlayer = scene.playerOrNull;
  if (!currentPlayer) return;

  const playerDefinition = currentPlayer.playerController.data.playerDefinition;
  if (!playerDefinition || playerDefinition.playerType !== ProbableWafflePlayerType.Human) return;

  const cameraMovementHandler = getSceneComponent(scene, CameraMovementHandler);
  if (cameraMovementHandler) {
    currentPlayer.playerController.data.cameraState = cameraMovementHandler.getCameraState();
  }

  const selectionGroupsComponent = getSceneComponent(scene, SelectionGroupsComponent);
  if (selectionGroupsComponent) {
    currentPlayer.playerController.data.selectionGroups = selectionGroupsComponent.getGroups();
  }
}

function saveAiPlayersState(scene: GameProbableWaffleScene): void {
  if (!scene.isHost) return;
  const aiPlayerHandler = getSceneSystem(scene, AiPlayerHandler);
  if (!aiPlayerHandler) return;

  scene.players.forEach((player) => {
    const playerDefinition = player.playerController.data.playerDefinition;
    if (!playerDefinition || playerDefinition.playerType !== ProbableWafflePlayerType.AI) return;
    const playerNumber = player.playerNumber;
    if (playerNumber === undefined) return;
    const aiController = aiPlayerHandler.getAiPlayerController(playerNumber);
    if (aiController) {
      player.playerState.data.aiBehaviorTreeState = aiController.getSaveState();
    }
  });
}

function saveAoeZones(scene: GameProbableWaffleScene): void {
  const aoeZoneManager = getSceneService(scene, AoeZoneManager);
  if (!aoeZoneManager || !scene.baseGameData.gameInstance.gameState) return;
  scene.baseGameData.gameInstance.gameState.data.aoeZones = aoeZoneManager.getData();
}

function saveResearchState(scene: GameProbableWaffleScene): void {
  const techTreeService = getSceneService(scene, TechTreeService);
  if (!techTreeService || !scene.baseGameData.gameInstance.gameState) return;
  const playerResearch: Record<number, string[]> = {};
  for (const [playerNumber, researchTypes] of techTreeService.getResearchData()) {
    playerResearch[playerNumber] = researchTypes;
  }
  scene.baseGameData.gameInstance.gameState.data.playerResearch = playerResearch;
}

function saveRandomState(scene: GameProbableWaffleScene): void {
  const gameState = scene.baseGameData.gameInstance.gameState;
  const randomService = getSceneService(scene, RandomService);
  if (gameState && randomService) gameState.data.randomState = randomService.getState();
}

function saveCommandAuthority(scene: GameProbableWaffleScene): void {
  const gameState = scene.baseGameData.gameInstance.gameState;
  if (!gameState) return;
  const commandBus = getSceneService(scene, CommandBusService);
  const summonExpiries = getSceneService(scene, SummonExpiryService);
  if (commandBus) {
    gameState.data.commandAuthority = commandBus.getAuthorityState();
    gameState.data.pendingCommandBatches = commandBus.getPendingCommandBatches();
  }
  if (summonExpiries) gameState.data.summonExpiries = summonExpiries.getData();
}
