import Phaser from "phaser";
import { ObjectNames, ProbableWaffleGameCommandTypes, type ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import { type PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import { getActorComponent } from "../actor-component";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { CommandBusService } from "../../world/services/multiplayer/command-bus.service";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { findProductionBuildingGameObjectWithLeastRemainingTime } from "../../entity/components/production/production-helpers";

function getCommandBus(scene: Phaser.Scene): CommandBusService | null {
  return getSceneService(scene, CommandBusService) ?? null;
}

export function dispatchProductionCommand(
  scene: Phaser.Scene,
  actors: Phaser.GameObjects.GameObject[],
  playerNumber: PlayerNumber,
  actorName: ObjectNames
): boolean {
  const targetBuilding = findProductionBuildingGameObjectWithLeastRemainingTime(actors);
  const actorId = targetBuilding ? getActorComponent(targetBuilding, IdComponent)?.id : undefined;
  const commandBus = getCommandBus(scene);
  if (!actorId || !commandBus) {
    return false;
  }

  const receipt = commandBus.dispatch({
    type: ProbableWaffleGameCommandTypes.Production,
    playerNumber,
    actorIds: [actorId],
    actorName
  });
  return receipt.status === "dispatched";
}

export function dispatchResearchCommand(
  scene: Phaser.Scene,
  building: Phaser.GameObjects.GameObject,
  playerNumber: PlayerNumber,
  researchType: ResearchType
): boolean {
  const actorId = getActorComponent(building, IdComponent)?.id;
  const commandBus = getCommandBus(scene);
  if (!actorId || !commandBus) {
    return false;
  }

  const receipt = commandBus.dispatch({
    type: ProbableWaffleGameCommandTypes.Research,
    playerNumber,
    actorIds: [actorId],
    researchType
  });
  return receipt.status === "dispatched";
}

export function dispatchCancelProductionCommand(
  scene: Phaser.Scene,
  building: Phaser.GameObjects.GameObject,
  playerNumber: PlayerNumber,
  queueIndex: number
): boolean {
  const actorId = getActorComponent(building, IdComponent)?.id;
  const commandBus = getCommandBus(scene);
  if (!actorId || !commandBus) {
    return false;
  }

  const receipt = commandBus.dispatch({
    type: ProbableWaffleGameCommandTypes.CancelProduction,
    playerNumber,
    actorIds: [actorId],
    queueIndex
  });
  return receipt.status === "dispatched";
}

export function dispatchCancelResearchCommand(
  scene: Phaser.Scene,
  building: Phaser.GameObjects.GameObject,
  playerNumber: PlayerNumber
): boolean {
  const actorId = getActorComponent(building, IdComponent)?.id;
  const commandBus = getCommandBus(scene);
  if (!actorId || !commandBus) {
    return false;
  }

  const receipt = commandBus.dispatch({
    type: ProbableWaffleGameCommandTypes.CancelResearch,
    playerNumber,
    actorIds: [actorId]
  });
  return receipt.status === "dispatched";
}

export function dispatchGateControlCommand(
  scene: Phaser.Scene,
  gates: Phaser.GameObjects.GameObject[],
  playerNumber: PlayerNumber,
  action: "open" | "close" | "toggle" | "auto"
): boolean {
  const actorIds = gates
    .map((gate) => getActorComponent(gate, IdComponent)?.id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  const commandBus = getCommandBus(scene);
  if (actorIds.length === 0 || !commandBus) {
    return false;
  }

  const receipt = commandBus.dispatch({
    type: ProbableWaffleGameCommandTypes.GateControl,
    playerNumber,
    actorIds,
    action
  });
  return receipt.status === "dispatched";
}
