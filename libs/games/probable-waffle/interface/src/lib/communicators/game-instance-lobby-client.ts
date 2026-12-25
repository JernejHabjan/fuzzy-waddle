import { Injectable } from "@angular/core";
import { filter, firstValueFrom, Observable, of, timeout, timer } from "rxjs";
import { environment } from "@fuzzy-waddle/environments/environment";
import {
  createPlayerLobbyDefinition,
  GameSetupHelpers,
  getMapMaxPlayers,
  getRandomFactionType,
  type PlayerLobbyDefinition,
  type PositionPlayerDefinition,
  ProbableWaffleAiDifficulty,
  type ProbableWaffleDataChangeEventProperty,
  type ProbableWaffleGameFoundEvent,
  ProbableWaffleGameInstance,
  type ProbableWaffleGameInstanceData,
  ProbableWaffleGameInstanceEvent,
  type ProbableWaffleGameInstanceMetadataData,
  ProbableWaffleGameInstanceType,
  ProbableWaffleLevels,
  type ProbableWaffleGameModeData,
  type ProbableWafflePlayerDataChangeEventPayload,
  type ProbableWafflePlayerDataChangeEventProperty,
  ProbableWafflePlayerType,
  type ProbableWaffleSpectatorData,
  type ProbableWaffleSpectatorDataChangeEventProperty,
  type RequestGameSearchForMatchMakingDto
} from "@fuzzy-waddle/probable-waffle-protocol";
import { type GameInstanceId, GameSessionState, type PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import { map } from "rxjs/operators";
import type { MatchmakingOptions } from "../gui/online/matchmaking/matchmaking-options";
import { GameInstanceEventClient } from "./game-instance-event-client";
/** Owns lobby membership, matchmaking and navigation over the same subscribed client instance. */
@Injectable()
export abstract class GameInstanceLobbyClient extends GameInstanceEventClient {
  private skirmishRoleChangeInProgress = false;
  private startingMatch = false;
  private skirmishRoleDraft?: {
    match: ProbableWaffleGameInstance;
    playerNumber: PlayerNumber;
    definition: PositionPlayerDefinition;
  };

  /** Switches one local lobby slot without treating setup removal as leaving the match. */
  async setSkirmishObserver(watch: boolean): Promise<void> {
    const match = this.gameInstance;
    if (!match || match.gameInstanceMetadata.data.type !== ProbableWaffleGameInstanceType.Skirmish) {
      throw new Error("Observer setup is only available in Skirmish.");
    }
    if (this.skirmishRoleChangeInProgress || this.startingMatch) return;
    const observing = match.isSpectator(this.authService.userId);
    if (observing === watch) return;
    this.skirmishRoleChangeInProgress = true;
    try {
      const displayName = await this.getCurrentPlayerName();
      const ensureMatch = () => {
        if (this.gameInstance !== match) throw new Error("The local match was replaced.");
      };
      ensureMatch();
      const previousPlayers = [...match.players];
      const previousSpectators = [...match.spectators];
      const previousNumber = this.currentPlayerNumber;
      try {
        if (watch) {
          const human = match.players.find((p) => p.playerNumber === this.currentPlayerNumber);
          const definition = human?.playerController.data.playerDefinition;
          if (!human || human.playerNumber === undefined || !definition) throw new Error("Human slot not found.");
          const draft = { match, playerNumber: human.playerNumber, definition: structuredClone(definition) };
          await this.spectatorChanged("joined", { userId: this.authService.userId!, displayName });
          ensureMatch();
          this.selfExitInProgress = true;
          try {
            await this.removePlayer(human.playerNumber);
          } finally {
            this.selfExitInProgress = false;
          }
          ensureMatch();
          const aiDefinition = structuredClone(definition);
          aiDefinition.playerType = ProbableWafflePlayerType.AI;
          aiDefinition.difficulty = definition.difficulty ?? ProbableWaffleAiDifficulty.Medium;
          aiDefinition.player.playerName = `Player ${aiDefinition.player.playerNumber}`;
          await this.addSelfOrAiPlayer(aiDefinition);
          ensureMatch();
          this.skirmishRoleDraft = draft;
          this.stopAutosaveTimer();
        } else {
          const draft = this.skirmishRoleDraft;
          if (!draft || draft.match !== match) throw new Error("The original player slot is unavailable.");
          const slot = match.getPlayerByNumber(draft.playerNumber);
          if (slot && slot.playerController.data.playerDefinition?.playerType !== ProbableWafflePlayerType.AI) {
            throw new Error("The original player slot is occupied.");
          }
          const map = match.gameMode?.data.map;
          const mapInfo = map === undefined ? undefined : ProbableWaffleLevels[map]?.mapInfo;
          const capacity = mapInfo === undefined ? undefined : getMapMaxPlayers(mapInfo);
          if (!slot && capacity !== undefined && match.players.length >= capacity) {
            throw new Error("There is no free slot for the player on this map.");
          }
          if (slot) await this.removePlayer(draft.playerNumber);
          ensureMatch();
          await this.spectatorChanged("left", { userId: this.authService.userId! });
          ensureMatch();
          const definition = structuredClone(draft.definition);
          if (
            match.players.some(
              (player) =>
                player.playerController.data.playerDefinition?.player.playerPosition ===
                definition.player.playerPosition
            )
          ) {
            definition.player.playerPosition = GameSetupHelpers.getFirstFreePosition(match.players);
          }
          await this.addSelfOrAiPlayer({ ...definition, playerType: ProbableWafflePlayerType.Human });
          ensureMatch();
          this.skirmishRoleDraft = undefined;
          this.startAutosaveTimer();
        }
      } catch (error) {
        if (this.gameInstance === match) {
          match.players = previousPlayers;
          match.spectators = previousSpectators;
          this.currentPlayerNumber = previousNumber;
        }
        throw error;
      }
    } finally {
      this.skirmishRoleChangeInProgress = false;
    }
  }
  /** Complete faction and team assignment against the lobby that requested the start. */
  async startGame(signal?: AbortSignal): Promise<void> {
    if (this.skirmishRoleChangeInProgress || this.startingMatch) throw new Error("Match setup is already in progress.");
    this.startingMatch = true;
    try {
      const match = this.gameInstance;
      if (!match) throw new Error("There is no game to start.");
      const ensureMatch = () => {
        signal?.throwIfAborted();
        if (this.gameInstance !== match) throw new Error("The local match was replaced.");
      };
      await this.assignMissingFactionTypes(match, ensureMatch);
      await this.assignMissingTeams(match, ensureMatch);

      ensureMatch();
      await this.gameInstanceMetadataChanged("sessionState", { sessionState: GameSessionState.MovingPlayersToGame });
    } finally {
      this.startingMatch = false;
    }
  }

  private async assignMissingFactionTypes(match: ProbableWaffleGameInstance, ensureMatch: () => void) {
    const players = match.players;
    for (const player of players) {
      if (!player.playerController.data.playerDefinition!.factionType) {
        ensureMatch();
        const factionType = getRandomFactionType();
        await this.playerChanged(
          "playerController.data.playerDefinition.factionType" as ProbableWafflePlayerDataChangeEventProperty,
          {
            playerNumber: player.playerNumber,
            playerControllerData: { playerDefinition: { factionType } as PositionPlayerDefinition }
          }
        );
      }
    }
  }

  private async assignMissingTeams(match: ProbableWaffleGameInstance, ensureMatch: () => void) {
    const players = match.players;
    const teamsSet = new Set(players.map((p) => p.playerController.data.playerDefinition!.team));
    for (const player of players) {
      if (player.playerController.data.playerDefinition!.team === undefined) {
        ensureMatch();
        // assign first free team
        let team = 1;
        while (teamsSet.has(team)) {
          team++;
        }
        teamsSet.add(team);
        await this.playerChanged(
          "playerController.data.playerDefinition.team" as ProbableWafflePlayerDataChangeEventProperty,
          {
            playerNumber: player.playerNumber,
            playerControllerData: { playerDefinition: { team } as PositionPlayerDefinition }
          }
        );
      }
    }
  }

  async gameInstanceMetadataChanged(
    property: ProbableWaffleDataChangeEventProperty<ProbableWaffleGameInstanceMetadataData>,
    data: Partial<ProbableWaffleGameInstanceMetadataData>
  ): Promise<void> {
    if (!this.currentGameInstanceId) return;

    this.probableWaffleCommunicatorService.gameInstanceMetadataChanged?.send({
      property: property,
      gameInstanceId: this.currentGameInstanceId,
      emitterUserId: this.authService.userId,
      data
    });
  }

  async gameModeChanged(
    property: ProbableWaffleDataChangeEventProperty<ProbableWaffleGameModeData>,
    gameModeData: Partial<ProbableWaffleGameModeData>
  ): Promise<void> {
    if (!this.currentGameInstanceId) return;

    this.probableWaffleCommunicatorService.gameModeChanged?.send({
      property: property,
      gameInstanceId: this.currentGameInstanceId,
      emitterUserId: this.authService.userId,
      data: gameModeData
    });
  }

  async playerChanged(
    property: ProbableWafflePlayerDataChangeEventProperty,
    data: ProbableWafflePlayerDataChangeEventPayload
  ) {
    if (!this.currentGameInstanceId) return;

    const payload = {
      property: property,
      gameInstanceId: this.currentGameInstanceId,
      emitterUserId: this.authService.userId,
      data
    };

    if (property === "joinedFromNetwork") {
      this.probableWaffleCommunicatorService.playerChanged?.sendToServer(payload);
      return;
    }

    this.probableWaffleCommunicatorService.playerChanged?.send(payload);
  }

  protected async spectatorChanged(
    property: ProbableWaffleSpectatorDataChangeEventProperty,
    data: Partial<ProbableWaffleSpectatorData>
  ) {
    if (!this.currentGameInstanceId) return;

    this.probableWaffleCommunicatorService.spectatorChanged?.send({
      property: property,
      gameInstanceId: this.currentGameInstanceId,
      emitterUserId: this.authService.userId,
      data
    });
  }

  /**
   * game instance is fully prepared on server, we're just joining it
   */
  async joinGameInstanceAsPlayerForMatchmaking(gameInstanceId: GameInstanceId): Promise<void> {
    const gameInstanceData = (await this.getGameInstanceData(gameInstanceId))!;
    this.gameInstance = new ProbableWaffleGameInstance(gameInstanceData);
    this.syncCurrentPlayerNumberFromGameInstance();
    await this.startListeningToGameInstanceEvents();
  }

  /** Wait for server-assigned membership before the caller opens the lobby and enables player controls. */
  async joinGameInstanceAsPlayer(gameInstanceId: GameInstanceId): Promise<void> {
    if (this.currentGameInstanceId) throw new Error("Game instance already exists");
    const userId = this.authService.userId;
    if (!userId || !this.authService.isAuthenticated || !this.serverHealthService.serverAvailable) {
      throw new Error("Not authenticated or server not available");
    }

    const gameInstanceData = await this.getGameInstanceData(gameInstanceId);
    if (!gameInstanceData) throw new Error("Game instance not found");
    if (this.currentGameInstanceId) throw new Error("Game instance already exists");

    const instance = new ProbableWaffleGameInstance(gameInstanceData);
    this.gameInstance = instance;
    this.syncCurrentPlayerNumberFromGameInstance();
    try {
      await this.startListeningToGameInstanceEvents();
      if (this.gameInstance !== instance) throw new Error("The local match was replaced.");
      if (this.currentPlayerNumber !== undefined) return;

      const playerName = await this.getCurrentPlayerName();
      if (this.gameInstance !== instance) throw new Error("The local match was replaced.");
      // The server may apply the join before this socket receives room broadcasts.
      const confirmed = firstValueFrom(
        this.lobbyStateChanges.pipe(
          filter(() => this.gameInstance === instance && this.currentPlayerNumber !== undefined),
          timeout({ first: 2000, with: () => of(undefined) }),
          map(() => this.gameInstance === instance && this.currentPlayerNumber !== undefined)
        )
      );
      await this.playerChanged("joinedFromNetwork", { playerControllerData: { userId }, playerName });
      if (await confirmed) return;

      const refreshed = await this.getGameInstanceData(gameInstanceId);
      if (this.gameInstance !== instance) throw new Error("The local match was replaced.");
      if (this.currentPlayerNumber !== undefined) return;
      const joined = refreshed && new ProbableWaffleGameInstance(refreshed);
      if (!joined?.isPlayer(userId)) throw new Error("The server did not confirm your player slot.");

      this.gameInstance = joined;
      this.syncCurrentPlayerNumberFromGameInstance();
    } catch (error) {
      if (this.gameInstance === instance) await this.cleanupLocalGameState();
      throw error;
    }
  }

  async addSelfAsPlayer(overrides: Partial<PositionPlayerDefinition> = {}): Promise<PositionPlayerDefinition> {
    const gameInstance = this.gameInstance;
    if (!gameInstance) throw new Error("Game instance not found in addSelfAsPlayer in GameInstanceClientService");
    const firstFreePlayerNumber = GameSetupHelpers.getFirstFreePlayerNumber(gameInstance.players);
    const firstFreePosition = GameSetupHelpers.getFirstFreePosition(gameInstance.players);
    const playerDefinition = {
      ...overrides,
      player: createPlayerLobbyDefinition(firstFreePlayerNumber, firstFreePosition, await this.getCurrentPlayerName()),
      playerType: ProbableWafflePlayerType.Human
    } satisfies PositionPlayerDefinition;

    await this.addSelfOrAiPlayer(playerDefinition);
    return playerDefinition;
  }

  async addAiPlayer(
    position?: number,
    overrides: Partial<PositionPlayerDefinition> = {}
  ): Promise<PositionPlayerDefinition> {
    const gameInstance = this.gameInstance;
    if (!gameInstance) throw new Error("Game instance not found in addAiPlayer in GameInstanceClientService");
    const firstFreePlayerNumber = GameSetupHelpers.getFirstFreePlayerNumber(gameInstance.players);
    const firstFreePosition = GameSetupHelpers.getFirstFreePosition(gameInstance.players);
    const playerDefinition = {
      ...overrides,
      player: createPlayerLobbyDefinition(firstFreePlayerNumber, position ?? firstFreePosition),
      playerType: ProbableWafflePlayerType.AI,
      difficulty: overrides.difficulty ?? ProbableWaffleAiDifficulty.Medium
    } satisfies PositionPlayerDefinition;

    await this.addSelfOrAiPlayer(playerDefinition);

    return playerDefinition;
  }

  async joinGameInstanceAsSpectator(gameInstanceId: GameInstanceId): Promise<void> {
    if (this.currentGameInstanceId) throw new Error("Game instance already exists");
    if (!this.authService.isAuthenticated || !this.serverHealthService.serverAvailable)
      throw new Error("Not authenticated or server not available");

    const gameInstanceData = await this.getGameInstanceData(gameInstanceId);
    if (!gameInstanceData)
      throw new Error("Game instance not found in joinGameInstanceAsSpectator in GameInstanceClientService");
    if (this.currentGameInstanceId) throw new Error("Game instance already exists");
    const userId = this.authService.userId;
    if (!userId) throw new Error("Not authenticated");
    const instance = new ProbableWaffleGameInstance(gameInstanceData);
    if (instance.gameInstanceMetadata.data.allowObservers === false) {
      throw new Error("Observers are disabled for this lobby.");
    }
    if (instance.isPlayer(userId)) throw new Error("A player cannot join as a spectator.");
    this.gameInstance = instance;
    this.syncCurrentPlayerNumberFromGameInstance();
    this.spectatorJoinPending = instance;
    try {
      await this.startListeningToGameInstanceEvents();
      if (this.gameInstance !== instance) throw new Error("The local match was replaced.");
      if (!instance.isSpectator(userId)) await this.addSelfAsSpectator();
      for (let attempt = 0; attempt < 8; attempt++) {
        const refreshed = await this.getGameInstanceData(gameInstanceId);
        if (this.gameInstance !== instance) throw new Error("The local match was replaced.");
        if (refreshed && new ProbableWaffleGameInstance(refreshed).isSpectator(userId)) {
          // A socket transition may have overtaken the HTTP response.
          const current = instance.gameInstanceMetadata.data.sessionState ?? GameSessionState.NotStarted;
          const confirmed = refreshed.gameInstanceMetadataData?.sessionState ?? GameSessionState.NotStarted;
          instance.gameInstanceMetadata.data.sessionState = Math.max(current, confirmed);
          if (instance.gameInstanceMetadata.data.sessionState >= GameSessionState.ToScoreScreen) {
            await this.spectatorChanged("left", { userId });
            throw new Error("The match has already finished.");
          }
          return;
        }
        await firstValueFrom(timer(250));
      }
      throw new Error("The server did not confirm spectator membership.");
    } catch (error) {
      if (this.gameInstance === instance) await this.cleanupLocalGameState();
      throw error;
    } finally {
      if (this.spectatorJoinPending === instance) this.spectatorJoinPending = undefined;
    }
  }

  async getGameInstanceData(gameInstanceId: GameInstanceId): Promise<ProbableWaffleGameInstanceData | null> {
    if (!this.authService.isAuthenticated || !this.serverHealthService.serverAvailable)
      throw new Error("Not authenticated or server not available");

    const url = environment.api + "api/probable-waffle/get-game-instance";
    return await firstValueFrom(
      this.httpClient.get<ProbableWaffleGameInstanceData | null>(url, { params: { gameInstanceId } })
    );
  }

  async navigateToLobbyOrDirectlyToGame(): Promise<void> {
    if (!this.gameInstance)
      throw new Error("Game instance not found in navigateToLobbyOrDirectlyToGame in GameInstanceClientService");
    const sessionState = this.gameInstance.gameInstanceMetadata.data.sessionState;
    const isSpectator = this.gameInstance.spectators.some(
      (spectator) => spectator.data.userId === this.authService.userId
    );
    switch (this.getNormalizedGameInstanceType()) {
      case ProbableWaffleGameInstanceType.SelfHosted:
        if (isSpectator && sessionState !== GameSessionState.NotStarted) {
          await this.router.navigate(["aota/game"]);
          break;
        }
        // join lobby
        await this.router.navigate(["aota/lobby"]);
        break;
      case ProbableWaffleGameInstanceType.Skirmish:
        // replaceUrl: true - we don't want to go back to skirmish page
        await this.router.navigate(["aota/lobby"], { replaceUrl: true });
        break;
      case ProbableWaffleGameInstanceType.Matchmaking:
      case ProbableWaffleGameInstanceType.InstantGame:
      case ProbableWaffleGameInstanceType.Replay:
        // directly to game
        await this.router.navigate(["aota/game"]);
        break;
      default:
        console.warn(
          "[GameInstanceClientService] Unknown game instance type, defaulting to direct game navigation:",
          this.gameInstance.gameInstanceMetadata!.data.type
        );
        await this.router.navigate(["aota/game"]);
        break;
    }
  }

  async navigateDirectlyToGame(): Promise<void> {
    if (!this.gameInstance)
      throw new Error("Game instance not found in navigateDirectlyToGame in GameInstanceClientService");
    await this.router.navigate(["aota/game"]);
  }

  async playerSlotOpened(playerDefinition?: PositionPlayerDefinition): Promise<void> {
    const firstFreePlayerNumber = GameSetupHelpers.getFirstFreePlayerNumber(this.gameInstance!.players);
    const firstFreePosition = GameSetupHelpers.getFirstFreePosition(this.gameInstance!.players);
    await this.playerChanged("joined", {
      playerControllerData: {
        playerDefinition:
          playerDefinition ??
          ({
            player: {
              playerNumber: firstFreePlayerNumber,
              playerName: "Player " + firstFreePlayerNumber,
              playerPosition: firstFreePosition,
              joined: false
            } satisfies PlayerLobbyDefinition,
            playerType: ProbableWafflePlayerType.NetworkOpen
          } satisfies PositionPlayerDefinition)
      }
    });
  }

  async removePlayer(playerNumber: PlayerNumber): Promise<void> {
    await this.playerChanged("left", {
      playerControllerData: {
        playerDefinition: {
          player: {
            playerNumber
          } as PlayerLobbyDefinition
        } as PositionPlayerDefinition
      }
    });
  }

  async disconnectSelfFromCurrentGame(): Promise<void> {
    if (!this.gameInstance || this.selfExitInProgress) {
      return;
    }

    this.selfExitInProgress = true;
    if (this.currentPlayerNumber !== undefined) {
      await this.removePlayer(this.currentPlayerNumber);
      return;
    }

    const isSpectator = this.gameInstance.spectators.some((s) => s.data.userId === this.authService.userId);
    if (isSpectator && this.authService.userId) {
      await this.spectatorChanged("left", { userId: this.authService.userId });
    }
  }

  protected async addSelfOrAiPlayer(playerDefinition: PositionPlayerDefinition): Promise<void> {
    if (!this.currentGameInstanceId) return;

    const playerNumber = playerDefinition.player.playerNumber;
    const player = this.gameInstance!.players.find((p) => p.playerNumber === playerNumber);
    if (player) throw new Error("Player already exists");
    const userId = playerDefinition.playerType === ProbableWafflePlayerType.Human ? this.authService.userId : null;
    await this.playerChanged("joined", {
      playerControllerData: {
        playerDefinition,
        userId
      }
    });
  }

  protected async getCurrentPlayerName(): Promise<string> {
    try {
      const profile = await this.currentUserProfileService.getCurrentUserProfile();
      return profile?.displayName || this.authService.fullName || "Player";
    } catch {
      // A profile refresh must not prevent an authenticated player from joining a lobby.
      return this.authService.fullName || "Player";
    }
  }

  /** A delayed profile lookup must only join the match that requested it. */
  async addSelfAsSpectator(signal?: AbortSignal): Promise<void> {
    const match = this.gameInstance;
    const displayName = await this.getCurrentPlayerName();
    signal?.throwIfAborted();
    if (this.gameInstance !== match) throw new Error("The local match was replaced.");
    await this.spectatorChanged("joined", {
      userId: this.authService.userId!,
      displayName
    });
  }

  async getGameFoundListener(): Promise<Observable<ProbableWaffleGameFoundEvent>> {
    const socket = await this.authenticatedSocketService.getSocket();
    return socket!.fromEvent<ProbableWaffleGameFoundEvent, any>(ProbableWaffleGameInstanceEvent.GameFound).pipe(
      filter((data) => data.userIds.includes(this.authService.userId!)),
      map((data) => data)
    );
  }

  async requestGameSearchForMatchmaking(matchmakingOptions: MatchmakingOptions): Promise<void> {
    if (this.currentGameInstanceId) throw new Error("Game instance already exists");
    if (!this.authService.isAuthenticated || !this.serverHealthService.serverAvailable) return;
    const url = environment.api + "api/probable-waffle/matchmaking/request-game-search-for-matchmaking";
    const body: RequestGameSearchForMatchMakingDto = {
      mapPoolIds: matchmakingOptions.levels.filter((l) => l.checked).map((l) => l.id),
      factionType: matchmakingOptions.factionType,
      playerCount: matchmakingOptions.nrOfPlayers,
      partyRevision: matchmakingOptions.partyRevision,
      solo: matchmakingOptions.solo,
      teamConfiguration: matchmakingOptions.teamConfiguration
    };
    await firstValueFrom(this.httpClient.post<void>(url, body));
  }

  async stopRequestGameSearchForMatchmaking(): Promise<void> {
    if (!this.authService.isAuthenticated || !this.serverHealthService.serverAvailable) return;
    const url = environment.api + "api/probable-waffle/matchmaking/stop-request-game-search-for-matchmaking";
    await firstValueFrom(this.httpClient.delete<void>(url, {}));
  }
}
