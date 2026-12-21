import type { ProbableWaffleGameInstanceData } from "./game-instance";
import { ProbableWaffleGameInstanceType } from "./game-instance-medatada";
import { ProbableWafflePlayerType } from "./probable-waffle-player-type";
import { ProbableWaffleLevels } from "../../probable-waffle/probable-waffle";
import { isProbableWaffleRecordedCommand } from "../../transport-guards";

export const SKIRMISH_REPLAY_COMPATIBILITY = "skirmish-tick-v1";
export const SKIRMISH_REPLAY_FORMAT = "2";
export const PROBABLE_WAFFLE_TICK_INTERVAL_MS = 50;

/** A loaded Skirmish begins its archive at the save boundary. A fresh match begins at zero. */
export function skirmishReplayStartTick(data: ProbableWaffleGameInstanceData): number {
  return data.gameInstanceMetadataData?.startOptions?.loadFromSave ? (data.gameStateData?.simulationTick ?? 0) : 0;
}

/** Keeps the recording and fixed command boundary restricted to local Skirmish. */
export function isLocalSkirmish(data: ProbableWaffleGameInstanceData): boolean {
  const metadata = data.gameInstanceMetadataData;
  return (
    metadata?.type === ProbableWaffleGameInstanceType.Skirmish &&
    !metadata.campaignContext &&
    !data.gameStateData?.campaignMission &&
    hasLocalRoster(data)
  );
}

function hasLocalRoster(data: ProbableWaffleGameInstanceData): boolean {
  const joined = (data.players ?? []).filter((player) => player.playerControllerData?.playerDefinition?.player.joined);
  return (
    joined.filter(
      (player) => player.playerControllerData?.playerDefinition?.playerType === ProbableWafflePlayerType.Human
    ).length <= 1 &&
    joined.every((player) => {
      const type = player.playerControllerData?.playerDefinition?.playerType;
      return type === ProbableWafflePlayerType.Human || type === ProbableWafflePlayerType.AI;
    })
  );
}

/** Replay metadata replaced the original session type in old archives, so the Skirmish compatibility tag is required. */
export function skirmishReplayCompatibilityError(data: ProbableWaffleGameInstanceData): string | undefined {
  const metadata = data.gameInstanceMetadataData;
  const replay = metadata?.startOptions?.replayData;
  if (
    metadata?.type !== ProbableWaffleGameInstanceType.Replay ||
    !replay ||
    metadata.campaignContext ||
    data.gameStateData?.campaignMission ||
    replay.campaignContext ||
    replay.campaignMissionInitialState ||
    !hasLocalRoster(data)
  ) {
    return "This recording is unavailable in the Skirmish replay viewer.";
  }
  if (replay.compatibilityVersion !== SKIRMISH_REPLAY_COMPATIBILITY || replay.version !== SKIRMISH_REPLAY_FORMAT) {
    return "This recording uses an older or unsupported replay format.";
  }
  const startTick = skirmishReplayStartTick(data);
  const endTick = replay.endTick;
  if (
    !metadata.gameInstanceId ||
    !Number.isFinite(replay.seed) ||
    replay.seed !== metadata.rndSeed ||
    replay.mapId === undefined ||
    !Object.hasOwn(ProbableWaffleLevels, replay.mapId) ||
    replay.mapId !== data.gameModeData?.map ||
    endTick === undefined ||
    !Number.isSafeInteger(endTick) ||
    !Number.isSafeInteger(startTick) ||
    startTick < 0 ||
    endTick < startTick ||
    !Array.isArray(replay.commands)
  ) {
    return "The recording has an invalid starting state or duration.";
  }

  const players = new Set(
    (data.players ?? []).map((player) => player.playerControllerData?.playerDefinition?.player.playerNumber)
  );
  const commandTicks = new Set<number>();
  let previousTick = startTick;
  const seen = new Set<string>();
  for (const batch of replay.commands) {
    if (
      !batch ||
      !Number.isSafeInteger(batch.tick) ||
      batch.tick <= startTick ||
      batch.tick < previousTick ||
      batch.tick > endTick ||
      !players.has(batch.playerNumber) ||
      !Array.isArray(batch.commands) ||
      batch.commands.length === 0
    ) {
      return "The recording contains an invalid command batch.";
    }
    previousTick = batch.tick;
    commandTicks.add(batch.tick);
    for (const command of batch.commands) {
      if (
        !isProbableWaffleRecordedCommand(command) ||
        command.tick !== batch.tick ||
        command.playerNumber !== batch.playerNumber ||
        !command.execution ||
        seen.has(command.execution.commandId)
      ) {
        return "The recording contains an invalid or repeated command.";
      }
      seen.add(command.execution.commandId);
    }
  }
  const digests = replay.debugData?.tickDigests;
  if (
    !Array.isArray(digests) ||
    digests.length !== commandTicks.size ||
    !digests.every((entry) => entry && typeof entry.digest === "string" && commandTicks.delete(entry.tick))
  ) {
    return "The recording has invalid command integrity data.";
  }
  if (
    !Array.isArray(replay.commandOutcomes) ||
    !replay.commandOutcomes.every((outcome) => outcome && seen.has(outcome.commandId))
  ) {
    return "The recording has invalid command outcomes.";
  }
  return undefined;
}
