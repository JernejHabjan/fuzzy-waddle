import {
  type DifficultyModifiers,
  type MapTuning,
  type PositionPlayerDefinition,
  type ProbableWaffleDataChangeEventProperty,
  type ProbableWaffleGameFoundEvent,
  ProbableWaffleGameInstance,
  type ProbableWaffleGameInstanceData,
  type ProbableWaffleGameInstanceMetadataData,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  type ProbableWaffleGameModeData,
  type ProbableWaffleGameStateData
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { GameInstanceId, PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import { NEVER, Observable, Subject } from "rxjs";
import { type GameInstanceClientServiceInterface } from "./game-instance-client.service.interface";
import type { MatchmakingOptions } from "../gui/online/matchmaking/matchmaking-options";

export const gameInstanceClientServiceStub = {
  gameInstance: undefined as ProbableWaffleGameInstance | undefined,
  lobbyStateChanges: NEVER,
  gameInstanceToGameComponentCommunicator: new Subject<"refresh">(),
  get currentGameInstanceId(): string | null {
    return null;
  },
  async createGameInstance(
    name: string,
    visibility: ProbableWaffleGameInstanceVisibility,
    type: ProbableWaffleGameInstanceType,
    options?: { localOnly?: true; allowObservers?: boolean }
  ): Promise<ProbableWaffleGameInstance> {
    const instance = new ProbableWaffleGameInstance({
      gameInstanceMetadataData: {
        name,
        createdBy: "1",
        type,
        visibility,
        allowObservers: options?.allowObservers,
        startOptions: {},
        rndSeed: 1
      } satisfies ProbableWaffleGameInstanceMetadataData,
      gameModeData: {
        tieConditions: {
          maximumTimeLimitInMinutes: 60
        },
        winConditions: {
          noEnemyPlayersLeft: true
        },
        loseConditions: {
          allBuildingsMustBeEliminated: true
        },
        mapTuning: { unitCap: 100 } satisfies MapTuning,
        difficultyModifiers: {} satisfies DifficultyModifiers,
        startingResources: "standard",
        gatherRateMultiplier: 1,
        dayNightMode: "default"
      } satisfies ProbableWaffleGameModeData,
      gameStateData: {} as ProbableWaffleGameStateData
    });
    this.gameInstance = instance;
    return instance;
  },
  async stopGameInstance(): Promise<void> {
    return Promise.resolve();
  },
  async disconnectSelfFromCurrentGame(): Promise<void> {
    return Promise.resolve();
  },
  async startGame(): Promise<void> {
    return Promise.resolve();
  },
  async setSkirmishObserver(_watch: boolean): Promise<void> {
    return Promise.resolve();
  },
  async joinGameInstanceAsSpectator(): Promise<void> {
    return Promise.resolve();
  },
  async joinGameInstanceAsPlayerForMatchmaking(gameInstanceId: GameInstanceId): Promise<void> {
    return Promise.resolve();
  },
  async joinGameInstanceAsPlayer(): Promise<void> {
    return Promise.resolve();
  },
  async gameModeChanged(
    property: ProbableWaffleDataChangeEventProperty<ProbableWaffleGameModeData>,
    gameModeData: Partial<ProbableWaffleGameModeData>
  ): Promise<void> {
    return Promise.resolve();
  },
  async playerSlotOpened(playerDefinition?: PositionPlayerDefinition): Promise<void> {
    return Promise.resolve();
  },
  async removePlayer(playerNumber: PlayerNumber): Promise<void> {
    return Promise.resolve();
  },
  async addSelfAsSpectator(): Promise<void> {
    return Promise.resolve();
  },
  getGameFoundListener(): Promise<Observable<ProbableWaffleGameFoundEvent>> {
    return Promise.resolve(new Observable<ProbableWaffleGameFoundEvent>());
  },
  async requestGameSearchForMatchmaking(matchmakingOptions: MatchmakingOptions): Promise<void> {
    return Promise.resolve();
  },
  async stopRequestGameSearchForMatchmaking(): Promise<void> {
    return Promise.resolve();
  },
  async navigateToLobbyOrDirectlyToGame(): Promise<void> {
    return Promise.resolve();
  },
  async getGameInstanceData(gameInstanceId: GameInstanceId): Promise<ProbableWaffleGameInstanceData | null> {
    return Promise.resolve(null);
  },
  async addAiPlayer(): Promise<PositionPlayerDefinition> {
    this.gameInstance?.addPlayer(this.gameInstance?.initPlayer({} as any));
    return Promise.resolve({} as PositionPlayerDefinition);
  },
  async addSelfAsPlayer(): Promise<PositionPlayerDefinition> {
    this.gameInstance?.addPlayer(this.gameInstance?.initPlayer({} as any));
    return Promise.resolve({} as PositionPlayerDefinition);
  },
  async gameInstanceMetadataChanged(
    property: ProbableWaffleDataChangeEventProperty<ProbableWaffleGameInstanceMetadataData>,
    data: Partial<ProbableWaffleGameInstanceMetadataData>
  ): Promise<void> {
    return Promise.resolve();
  },
  async loadSavedGameData(
    gameInstanceData: ProbableWaffleGameInstanceData,
    _campaignSaveContext?: unknown
  ): Promise<void> {
    return Promise.resolve();
  },
  async saveGameInstance(data: Record<string, any>): Promise<void> {
    return Promise.resolve();
  },
  requestCheckpointAutosave(checkpointId: string): void {},
  async startReplay(gameInstanceData: ProbableWaffleGameInstanceData): Promise<void> {
    return Promise.resolve();
  },
  async leaveLobby(): Promise<void> {
    return Promise.resolve();
  },
  async leaveScoreScreen(navigateHome: boolean = true): Promise<void> {
    return Promise.resolve();
  }
} satisfies GameInstanceClientServiceInterface;
