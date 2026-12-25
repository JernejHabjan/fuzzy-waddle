import type { ProbableWaffleGameInstanceData } from "./game-instance";
import {
  ProbableWaffleGameInstanceType,
  type ProbableWaffleReplayKeyframe
} from "./game-instance-medatada";
import { ProbableWafflePlayerType } from "./probable-waffle-player-type";
import { ProbableWaffleLevels } from "../../probable-waffle/probable-waffle";
import { isProbableWaffleRecordedCommand } from "../../transport-guards";

export const SKIRMISH_REPLAY_COMPATIBILITY = "skirmish-tick-v2";
export const SKIRMISH_REPLAY_FORMAT = "3";
export const PROBABLE_WAFFLE_TICK_INTERVAL_MS = 50;
/** Default keyframe capture cadence (60 seconds at 20 Hz). */
export const SKIRMISH_REPLAY_KEYFRAME_INTERVAL_TICKS = 1200;
/** Upper bound on stored keyframes per archive; older intervals double when exceeded. */
export const SKIRMISH_REPLAY_MAX_KEYFRAMES = 24;

/** Returns the latest keyframe at or before `targetTick`, or undefined when none qualifies. */
export function findReplayKeyframeForTick(
  keyframes: readonly ProbableWaffleReplayKeyframe[] | undefined,
  targetTick: number
): ProbableWaffleReplayKeyframe | undefined {
  if (!keyframes?.length) return undefined;
  let best: ProbableWaffleReplayKeyframe | undefined;
  for (const keyframe of keyframes) {
    if (keyframe.tick <= targetTick) best = keyframe;
    else break;
  }
  return best;
}

/** A loaded Skirmish begins its archive at the save boundary. A fresh match begins at zero. */
export function skirmishReplayStartTick(data: ProbableWaffleGameInstanceData): number {
  return data.gameInstanceMetadataData?.startOptions?.loadFromSave ? (data.gameStateData?.simulationTick ?? 0) : 0;
}

/** Keeps the local Skirmish command bus restricted to single-human/AI Skirmish sessions. */
export function isLocalSkirmish(data: ProbableWaffleGameInstanceData): boolean {
  const metadata = data.gameInstanceMetadataData;
  return (
    metadata?.type === ProbableWaffleGameInstanceType.Skirmish &&
    !metadata.campaignContext &&
    !data.gameStateData?.campaignMission &&
    hasLocalRoster(data)
  );
}

/** Allows replay recording for local Skirmish and multiplayer matches (excluding Campaign and Replay sessions). */
export function isRecordableReplayMatch(data: ProbableWaffleGameInstanceData): boolean {
  const metadata = data.gameInstanceMetadataData;
  const type = metadata?.type;
  return (
    (type === ProbableWaffleGameInstanceType.Skirmish ||
      type === ProbableWaffleGameInstanceType.Matchmaking ||
      type === ProbableWaffleGameInstanceType.SelfHosted ||
      type === ProbableWaffleGameInstanceType.InstantGame) &&
    !metadata?.campaignContext &&
    !data.gameStateData?.campaignMission &&
    hasReplayRoster(data)
  );
}

function hasLocalRoster(data: ProbableWaffleGameInstanceData): boolean {
  const joined = (data.players ?? []).filter((player) => player.playerControllerData?.playerDefinition?.player.joined);
  return (
    joined.filter(
      (player) => player.playerControllerData?.playerDefinition?.playerType === ProbableWafflePlayerType.Human
    ).length <= 1 &&
    hasReplayRoster(data)
  );
}

function hasReplayRoster(data: ProbableWaffleGameInstanceData): boolean {
  const joined = (data.players ?? []).filter((player) => player.playerControllerData?.playerDefinition?.player.joined);
  return joined.every((player) => {
    const type = player.playerControllerData?.playerDefinition?.playerType;
    return type === ProbableWafflePlayerType.Human || type === ProbableWafflePlayerType.AI;
  });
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
    !hasReplayRoster(data)
  ) {
    return "This recording is unavailable in the replay viewer.";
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
  if (replay.keyframes !== undefined) {
    if (!Array.isArray(replay.keyframes)) {
      return "The recording has invalid replay keyframes.";
    }
    let previousKeyframeTick = startTick;
    for (const keyframe of replay.keyframes) {
      if (
        !keyframe ||
        !Number.isSafeInteger(keyframe.tick) ||
        keyframe.tick <= previousKeyframeTick ||
        keyframe.tick > endTick ||
        !keyframe.gameStateData ||
        keyframe.gameStateData.simulationTick !== keyframe.tick ||
        !Array.isArray(keyframe.players)
      ) {
        return "The recording has invalid replay keyframes.";
      }
      previousKeyframeTick = keyframe.tick;
    }
  }
  return undefined;
}
