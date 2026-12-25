import type { ProbableWaffleGameModeData } from "../game-instance/probable-waffle/game-mode";
import type {
  FactionType,
  ProbableWafflePlayerControllerData,
  ProbableWafflePlayerStateData
} from "../game-instance/probable-waffle/player";
import { ProbableWaffleMapEnum } from "./probable-waffle";
import type { ProbableWaffleSpectatorData } from "../game-instance/probable-waffle/spectator";
import type { GameInstanceDataDto } from "@fuzzy-waddle/platform-game-sessions";
import type {
  ProbableWaffleGameInstance,
  ProbableWaffleGameInstanceData
} from "../game-instance/probable-waffle/game-instance";
import type { GameInstanceId, PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";

export interface ProbableWaffleStartLevelDto extends GameInstanceDataDto {
  gameInstanceId: GameInstanceId;
}

export interface ProbableWaffleChangeGameModeDto extends GameInstanceDataDto {
  gameInstanceId: GameInstanceId;
  gameModeData: ProbableWaffleGameModeData;
}

export interface ProbableWaffleAddPlayerDto extends GameInstanceDataDto {
  gameInstanceId: GameInstanceId;
  player: {
    stateData: ProbableWafflePlayerStateData;
    controllerData: ProbableWafflePlayerControllerData;
  };
}

export interface ProbableWaffleAddSpectatorDto extends GameInstanceDataDto {
  gameInstanceId: GameInstanceId;
  spectator: {
    data: ProbableWaffleSpectatorData;
  };
}

export interface ProbableWaffleGetRoomsDto {
  maps: ProbableWaffleMapEnum[] | null;
}

export interface ProbableWafflePlayerLeftDto extends GameInstanceDataDto {
  gameInstanceId: GameInstanceId;
  playerNumber: PlayerNumber;
}

export interface RequestGameSearchForMatchMakingDto {
  mapPoolIds: number[];
  factionType: FactionType | null;
  teamConfiguration?: MatchmakingTeamConfiguration;
  playerCount?: number;
  partyRevision?: number;
  solo?: boolean;
}

export interface LobbyAdmissionInvitation {
  id: string;
  gameInstanceId: GameInstanceId;
  lobbyName: string;
  expiresAt: string;
}

export const LobbyAdmissionInvitationEvent = "probable-waffle:lobby-invitation";
export const MatchmakingStatusChangedEvent = "probable-waffle:matchmaking-status-changed";

export type MatchmakingSearchStatus =
  | { state: "idle" | "queued" }
  | {
      state: "confirming";
      proposalId: string;
      leaderId: string;
      leaderName: string;
      mode: MatchmakingTeamConfiguration;
      playerCount: number;
      approvedCount: number;
      totalCount: number;
      viewerApproved: boolean;
      expiresAt: string;
    }
  | { state: "matched"; gameInstanceId: GameInstanceId };

export enum MatchmakingTeamConfiguration {
  FreeForAll = "FFA", // Each player on their own team
  TwoVsTwo = "2v2", // 2 teams of 2 players
  ThreeVsThree = "3v3", // 2 teams of 3 players
  FourVsFour = "4v4" // 2 teams of 4 players
}

export enum ProbableWaffleGatewayRoomTypes {
  ProbableWaffleGameInstance = "probable_waffle_gi_"
}

export interface PendingMatchmakingGameInstance {
  gameInstance: ProbableWaffleGameInstance;
  commonMapPoolIds: number[];
  teamConfiguration: MatchmakingTeamConfiguration;
}
