import { TestBed } from "@angular/core/testing";

import { GameInstanceClientService } from "../game-instance-client.service";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import { provideRouter } from "@angular/router";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { serverHealthServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service.stub";
import { provideHttpClient } from "@angular/common/http";
import { GameSaveService } from "../../services/game-save/game-save.service";
import { SceneCommunicatorClientService } from "../scene-communicator-client.service";
import { NEVER, Subject, Subscription, type Observable } from "rxjs";
import type { ChatMessage } from "@fuzzy-waddle/platform-chat";
import { ChatService } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service";
import { chatServiceStub } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service.stub";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import {
  CAMPAIGN_MISSION_RUNTIME_SCHEMA_VERSION,
  FactionType,
  GameSaveScope,
  ProbableWaffleGameInstance,
  type ProbableWaffleGameInstanceData,
  ProbableWaffleGameState,
  ProbableWaffleAiDifficulty,
  ProbableWafflePlayerType,
  type ProbableWafflePlayerDataChangeEvent,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  ProbableWaffleTerrainVisibility
} from "@fuzzy-waddle/probable-waffle-protocol";

describe("GameInstanceClientService", () => {
  let service: GameInstanceClientService;
  const gameSaveService = { save: jest.fn() };

  beforeEach(() => {
    gameSaveService.save.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: authServiceStub },
        { provide: ChatService, useValue: chatServiceStub },
        { provide: GameSaveService, useValue: gameSaveService },
        { provide: ServerHealthService, useValue: serverHealthServiceStub }
      ]
    });
    service = TestBed.inject(GameInstanceClientService);
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });

  it("discards a chat listener resolved after the game's listeners are stopped", async () => {
    await service.createGameInstance(
      "Local match",
      ProbableWaffleGameInstanceVisibility.Private,
      ProbableWaffleGameInstanceType.Skirmish,
      { localOnly: true }
    );
    const user = jest.spyOn(authServiceStub, "userId", "get").mockReturnValue("player");
    const stream = new Subject<ChatMessage>();
    const subscribe = jest.spyOn(stream, "subscribe");
    let provideListener: (value: Observable<ChatMessage>) => void = () => undefined;
    const listener = jest
      .spyOn(TestBed.inject(ChatService), "getMessageListener")
      .mockReturnValueOnce(new Promise((resolve) => (provideListener = resolve)));
    try {
      service.listenToChatMessagesForNotifications();
      expect(listener).toHaveBeenCalledWith(service.currentGameInstanceId);
      await Reflect.get(service, "stopListeningToGameInstanceEvents").call(service);
      provideListener(stream);
      await Promise.resolve();
      expect(subscribe).not.toHaveBeenCalled();
    } finally {
      user.mockRestore();
      listener.mockRestore();
    }
  });

  it("does not register explicit local previews with the server and keeps their selected AI difficulty", async () => {
    const authentication = jest.spyOn(authServiceStub, "isAuthenticated", "get").mockReturnValue(true);
    const server = TestBed.inject(ServerHealthService);
    const availability = jest.spyOn(server, "serverAvailable", "get").mockReturnValue(true);
    try {
      await service.createGameInstance(
        "AI preview",
        ProbableWaffleGameInstanceVisibility.Private,
        ProbableWaffleGameInstanceType.InstantGame,
        { localOnly: true }
      );
      expect(service.gameInstance?.gameMode?.data.terrainVisibility).toBe(ProbableWaffleTerrainVisibility.MapExplored);
      const ai = await service.addAiPlayer(undefined, { difficulty: ProbableWaffleAiDifficulty.Easy });
      expect(ai.difficulty).toBe(ProbableWaffleAiDifficulty.Easy);
      TestBed.inject(HttpTestingController).expectNone((request) => request.url.endsWith("/start-game"));
    } finally {
      authentication.mockRestore();
      availability.mockRestore();
    }
  });

  it("switches a guest Skirmish between play and watch without leaving the lobby", async () => {
    await service.createGameInstance(
      "Skirmish",
      ProbableWaffleGameInstanceVisibility.Private,
      ProbableWaffleGameInstanceType.Skirmish,
      { localOnly: true }
    );
    await service.addSelfAsPlayer({ team: 1 });
    await service.addAiPlayer(undefined, { team: 2 });
    const match = service.gameInstance;
    await service.setSkirmishObserver(true);
    expect(service.gameInstance).toBe(match);
    expect(service.currentPlayerNumber).toBeUndefined();
    expect(match?.isSpectator(null)).toBe(true);
    expect(
      match?.players.every(
        (player) => player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.AI
      )
    ).toBe(true);
    await service.setSkirmishObserver(false);
    expect(service.gameInstance).toBe(match);
    expect(service.currentPlayerNumber).toBeDefined();
    expect(match?.isSpectator(null)).toBe(false);
    expect(
      match?.players.filter(
        (player) => player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.Human
      )
    ).toHaveLength(1);
  });

  it("keeps signed-in Skirmish watching local", async () => {
    const user = jest.spyOn(authServiceStub, "userId", "get").mockReturnValue("host");
    const auth = jest.spyOn(authServiceStub, "isAuthenticated", "get").mockReturnValue(true);
    const health = jest.spyOn(TestBed.inject(ServerHealthService), "serverAvailable", "get").mockReturnValue(true);
    const profile = jest
      .spyOn(TestBed.inject(CurrentUserProfileService), "getCurrentUserProfile")
      .mockResolvedValue({ displayName: "Jernej" } as never);
    try {
      await service.createGameInstance(
        "Skirmish",
        ProbableWaffleGameInstanceVisibility.Private,
        ProbableWaffleGameInstanceType.Skirmish,
        { localOnly: true }
      );
      await service.addSelfAsPlayer();
      await service.addAiPlayer();
      await service.setSkirmishObserver(true);
      expect(service.gameInstance?.isSpectator("host")).toBe(true);
      expect(service.currentPlayerNumber).toBeUndefined();
      expect(
        service.gameInstance?.players.some(
          (player) => player.playerController.data.playerDefinition?.player.playerName === "Jernej"
        )
      ).toBe(false);
      expect(service.gameInstance?.spectators[0]?.data.displayName).toBe("Jernej");
      TestBed.inject(HttpTestingController).expectNone((request) => request.url.endsWith("/start-game"));
    } finally {
      user.mockRestore();
      auth.mockRestore();
      health.mockRestore();
      profile.mockRestore();
    }
  });

  it.each(["socket", "socket baseline", "snapshot", "rejected"] as const)(
    "confirms lobby membership via %s before opening it",
    async (route) => {
      jest.useFakeTimers();
      const auth = jest.spyOn(authServiceStub, "isAuthenticated", "get").mockReturnValue(true);
      const user = jest.spyOn(authServiceStub, "userId", "get").mockReturnValue("guest");
      const health = jest.spyOn(TestBed.inject(ServerHealthService), "serverAvailable", "get").mockReturnValue(true);
      const profile = jest
        .spyOn(TestBed.inject(CurrentUserProfileService), "getCurrentUserProfile")
        .mockResolvedValue(null);
      const players = new Subject<ProbableWafflePlayerDataChangeEvent>();
      const scenes = TestBed.inject(SceneCommunicatorClientService);
      const connect = jest.spyOn(scenes, "createCommunicators").mockResolvedValue({
        gameInstanceObservable: NEVER,
        gameModeObservable: NEVER,
        playerObservable: players,
        spectatorObservable: NEVER,
        gameStateObservable: NEVER
      });
      const disconnect = jest.spyOn(scenes, "destroyCommunicators").mockResolvedValue();
      const lobby = new ProbableWaffleGameInstance();
      lobby.gameInstanceMetadata.data.gameInstanceId = "game";
      lobby.gameInstanceMetadata.data.type = ProbableWaffleGameInstanceType.SelfHosted;
      const definition = {
        player: { playerNumber: 2, joined: false },
        playerType: ProbableWafflePlayerType.NetworkOpen
      };
      lobby.addPlayer(lobby.initPlayer({ userId: null, playerDefinition: definition }));
      const snapshot = jest.spyOn(service, "getGameInstanceData").mockImplementation(async () => lobby.data);
      const sent = jest.spyOn(service, "playerChanged").mockResolvedValue();
      try {
        const joining = service.joinGameInstanceAsPlayer("game");
        const complete = jest.fn(() => "joined");
        const outcome = joining.then(complete, (error: Error) => error.message);
        await jest.advanceTimersByTimeAsync(0);
        expect(complete).not.toHaveBeenCalled();
        expect(sent).toHaveBeenCalledWith(
          "joinedFromNetwork",
          expect.objectContaining({
            playerControllerData: { userId: "guest" }
          })
        );
        expect(service.currentPlayerNumber).toBeUndefined();
        const echo = {
          gameInstanceId: "game",
          emitterUserId: "guest",
          property: "joinedFromNetwork",
          data: { playerControllerData: { userId: "guest" }, playerName: "Guest" }
        } satisfies ProbableWafflePlayerDataChangeEvent;
        if (route === "socket") players.next(echo);
        if (route === "socket baseline") {
          const admitted = new ProbableWaffleGameInstance(structuredClone(lobby.data));
          const firstSlot = admitted.getPlayerByNumber(2)?.playerController.data;
          if (!firstSlot?.playerDefinition) throw new Error("Expected first player slot");
          firstSlot.userId = "other-guest";
          firstSlot.playerDefinition.playerType = ProbableWafflePlayerType.Human;
          admitted.addPlayer(
            admitted.initPlayer({
              userId: "guest",
              playerDefinition: {
                player: { playerNumber: 3, joined: true },
                playerType: ProbableWafflePlayerType.Human
              }
            })
          );
          players.next({ ...echo, joinSnapshot: admitted.data });
          expect(service.currentPlayerNumber).toBe(3);
          expect(service.gameInstance?.getPlayerByNumber(2)?.playerController.data.userId).toBe("other-guest");
        }
        if (route === "snapshot") {
          const slot = lobby.getPlayerByNumber(2)?.playerController.data;
          if (!slot?.playerDefinition) throw new Error("Expected open player slot");
          slot.userId = "guest";
          slot.playerDefinition.playerType = ProbableWafflePlayerType.Human;
          slot.playerDefinition.player.joined = true;
        }
        await jest.advanceTimersByTimeAsync(2000);
        if (route === "rejected") {
          expect(await outcome).toBe("The server did not confirm your player slot.");
          expect(service.gameInstance).toBeUndefined();
        } else {
          expect(await outcome).toBe("joined");
          const expectedPlayerNumber = route === "socket baseline" ? 3 : 2;
          expect(service.currentPlayerNumber).toBe(expectedPlayerNumber);
          expect(
            service.gameInstance?.getPlayerByNumber(expectedPlayerNumber)?.playerController.data.playerDefinition
              ?.playerType
          ).toBe(ProbableWafflePlayerType.Human);
          // A delayed echo must not consume another slot or throw after snapshot recovery.
          if (route === "snapshot") players.next(echo);
        }
        expect(snapshot).toHaveBeenCalledTimes(route === "socket" || route === "socket baseline" ? 1 : 2);
      } finally {
        players.complete();
        for (const mock of [auth, user, health, profile, connect, disconnect, snapshot, sent]) mock.mockRestore();
        jest.useRealTimers();
      }
    }
  );

  it("opens a caller-configured player slot without replacing its faction or team", async () => {
    service.gameInstance = new ProbableWaffleGameInstance();
    const playerDefinition = {
      player: { playerNumber: 1, playerName: "Scenario opponent", playerPosition: 0, joined: false },
      playerType: ProbableWafflePlayerType.NetworkOpen,
      factionType: FactionType.Skaduwee,
      team: 1
    };
    const changed = jest.spyOn(service, "playerChanged").mockResolvedValue();

    try {
      await service.playerSlotOpened(playerDefinition);

      expect(changed).toHaveBeenCalledWith("joined", {
        playerControllerData: { playerDefinition }
      });
    } finally {
      changed.mockRestore();
    }
  });

  it("rejects a spectator join after its match is replaced during profile lookup", async () => {
    let releaseProfile!: () => void;
    const profile = jest.spyOn(TestBed.inject(CurrentUserProfileService), "getCurrentUserProfile").mockImplementation(
      () =>
        new Promise((resolve) => {
          releaseProfile = () => resolve(null);
        })
    );
    try {
      service.gameInstance = new ProbableWaffleGameInstance();
      const joining = service.addSelfAsSpectator();
      service.gameInstance = new ProbableWaffleGameInstance();
      releaseProfile();
      await expect(joining).rejects.toThrow("The local match was replaced.");
    } finally {
      profile.mockRestore();
    }
  });

  it("confirms spectator membership and adopts a match that started during join", async () => {
    const auth = jest.spyOn(authServiceStub, "isAuthenticated", "get").mockReturnValue(true);
    const user = jest.spyOn(authServiceStub, "userId", "get").mockReturnValue("viewer");
    const health = jest.spyOn(TestBed.inject(ServerHealthService), "serverAvailable", "get").mockReturnValue(true);
    const scenes = TestBed.inject(SceneCommunicatorClientService);
    const connect = jest.spyOn(scenes, "createCommunicators").mockResolvedValue({
      gameInstanceObservable: NEVER,
      gameModeObservable: NEVER,
      playerObservable: NEVER,
      spectatorObservable: NEVER,
      gameStateObservable: NEVER
    });
    const disconnect = jest.spyOn(scenes, "destroyCommunicators").mockResolvedValue();
    const lobby = new ProbableWaffleGameInstance();
    lobby.gameInstanceMetadata.data.gameInstanceId = "game";
    lobby.gameInstanceMetadata.data.type = ProbableWaffleGameInstanceType.SelfHosted;
    const confirmed = new ProbableWaffleGameInstance(lobby.data);
    confirmed.gameInstanceMetadata.data.sessionState = GameSessionState.InProgress;
    confirmed.addSpectator(confirmed.initSpectator({ userId: "viewer", displayName: "Viewer" }));
    const fetch = jest
      .spyOn(service, "getGameInstanceData")
      .mockResolvedValueOnce(lobby.data)
      .mockResolvedValue(confirmed.data);
    const add = jest.spyOn(service, "addSelfAsSpectator").mockImplementation(async () => {
      const current = service.gameInstance!;
      current.addSpectator(current.initSpectator({ userId: "viewer", displayName: "Viewer" }));
    });
    try {
      await service.joinGameInstanceAsSpectator("game");
      expect(service.gameInstance?.isSpectator("viewer")).toBe(true);
      expect(service.gameInstance?.gameInstanceMetadata.data.sessionState).toBe(GameSessionState.InProgress);
    } finally {
      for (const mock of [auth, user, health, connect, disconnect, fetch, add]) mock.mockRestore();
    }
  });

  it("sends the observer policy with the hosted lobby creation request", async () => {
    const authentication = jest.spyOn(authServiceStub, "isAuthenticated", "get").mockReturnValue(true);
    const availability = jest
      .spyOn(TestBed.inject(ServerHealthService), "serverAvailable", "get")
      .mockReturnValue(true);
    const listen = jest
      .spyOn(service, "startListeningToGameInstanceEvents" as never)
      .mockResolvedValue(undefined as never);
    try {
      const creating = service.createGameInstance(
        "Players only",
        ProbableWaffleGameInstanceVisibility.Public,
        ProbableWaffleGameInstanceType.SelfHosted,
        { allowObservers: false }
      );
      const request = TestBed.inject(HttpTestingController).expectOne((req) => req.url.endsWith("/start-game"));
      expect(request.request.body.allowObservers).toBe(false);
      request.flush(null);
      expect((await creating).gameInstanceMetadata.data.allowObservers).toBe(false);
    } finally {
      listen.mockRestore();
      authentication.mockRestore();
      availability.mockRestore();
    }
  });

  it("does not replace a newer match when a spectator lookup finishes late", async () => {
    const auth = jest.spyOn(authServiceStub, "isAuthenticated", "get").mockReturnValue(true);
    const health = jest.spyOn(TestBed.inject(ServerHealthService), "serverAvailable", "get").mockReturnValue(true);
    let release!: (value: ProbableWaffleGameInstanceData) => void;
    const fetch = jest.spyOn(service, "getGameInstanceData").mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        })
    );
    try {
      const joining = service.joinGameInstanceAsSpectator("old");
      const replacement = new ProbableWaffleGameInstance();
      replacement.gameInstanceMetadata.data.gameInstanceId = "new";
      service.gameInstance = replacement;
      release(new ProbableWaffleGameInstance().data);
      await expect(joining).rejects.toThrow("Game instance already exists");
      expect(service.gameInstance).toBe(replacement);
    } finally {
      auth.mockRestore();
      health.mockRestore();
      fetch.mockRestore();
    }
  });

  it("does not start a replacement match during lobby setup", async () => {
    service.gameInstance = new ProbableWaffleGameInstance();
    const changed = jest.spyOn(service, "gameInstanceMetadataChanged");
    const starting = service.startGame();
    service.gameInstance = new ProbableWaffleGameInstance();
    await expect(starting).rejects.toThrow("The local match was replaced.");
    expect(changed).not.toHaveBeenCalled();
  });

  it.each([1, 2])("restores the unique offline human slot with %s AI players", (aiCount) => {
    const game = new ProbableWaffleGameInstance();
    game.gameInstanceMetadata.data.type = ProbableWaffleGameInstanceType.Skirmish;
    for (let index = 0; index <= aiCount; index++) {
      game.players.push(
        game.initPlayer({
          userId: null,
          playerDefinition: {
            player: { playerNumber: index + 1, joined: true },
            playerType: index === aiCount ? ProbableWafflePlayerType.Human : ProbableWafflePlayerType.AI
          }
        })
      );
    }
    service.gameInstance = game;
    (
      service as unknown as { syncCurrentPlayerNumberFromGameInstance(): void }
    ).syncCurrentPlayerNumberFromGameInstance();
    expect(service.currentPlayerNumber).toBe(aiCount + 1);
  });

  it("preserves a new match if an older instance cleanup finishes after replacement", async () => {
    let release: (() => void) | undefined;
    jest.spyOn(TestBed.inject(SceneCommunicatorClientService), "destroyCommunicators").mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        })
    );
    const original = { marker: "old" } as unknown as ProbableWaffleGameInstance;
    const replacement = { marker: "new" } as unknown as ProbableWaffleGameInstance;
    const listener = new Subscription();
    service.gameInstance = original;
    Reflect.set(service, "communicatorInstanceId", "old");
    Reflect.set(service, "communicatorSubscriptions", [listener]);
    const cleanup = (service as unknown as { cleanupLocalGameState(): Promise<void> }).cleanupLocalGameState();
    expect(listener.closed).toBe(true);
    service.gameInstance = replacement;
    service.currentPlayerNumber = 7;
    if (!release) throw new Error("Old cleanup did not reach storage boundary");
    release();
    await cleanup;
    expect(service.gameInstance).toBe(replacement);
    expect(service.currentPlayerNumber).toBe(7);
  });

  it("uses the captured world rather than later live state after thumbnail and naming delays", async () => {
    const instance = new ProbableWaffleGameInstance();
    instance.gameState = new ProbableWaffleGameState({ actors: [], pause: false, score: 0, simulationTick: 900 });
    service.gameInstance = instance;
    const captured = { ...instance.data, gameStateData: structuredClone(instance.gameState.data) };
    captured.gameStateData.simulationTick = 200;
    await service.saveGameInstance({
      kind: "manual",
      name: "Captured boundary",
      thumbnail: "image",
      gameInstanceData: captured
    });
    captured.gameStateData.simulationTick = 1000;
    expect(gameSaveService.save).toHaveBeenCalledWith(
      expect.objectContaining({
        gameInstanceData: expect.objectContaining({ gameStateData: expect.objectContaining({ simulationTick: 200 }) })
      })
    );
  });

  it("persists instant-game saves through the shared game-save service", async () => {
    service.gameInstance = new ProbableWaffleGameInstance({
      gameInstanceMetadataData: {
        createdBy: null,
        name: "Instant game",
        type: ProbableWaffleGameInstanceType.InstantGame,
        visibility: ProbableWaffleGameInstanceVisibility.Private,
        startOptions: {},
        rndSeed: 1
      }
    });

    await service.saveGameInstance({ kind: "manual", name: "Instant save", thumbnail: "thumbnail" });

    expect(gameSaveService.save).toHaveBeenCalledWith(
      expect.objectContaining({ scope: GameSaveScope.Skirmish, name: "Instant save", thumbnail: "thumbnail" })
    );
  });

  it("persists campaign content identity in the searchable save context", async () => {
    service.gameInstance = new ProbableWaffleGameInstance({
      gameInstanceMetadataData: {
        createdBy: null,
        name: "Dreams",
        type: ProbableWaffleGameInstanceType.Campaign,
        visibility: ProbableWaffleGameInstanceVisibility.Private,
        startOptions: {},
        rndSeed: 1,
        campaignContext: {
          campaignId: "ashes-of-the-ancients",
          catalogVersion: 1,
          chapterId: "prologue",
          missionId: "dreams",
          missionRevision: 1,
          runId: "run-1",
          selectedLoadoutIds: ["primary"],
          loadoutSnapshotHash: "12345678"
        }
      }
    });

    await service.saveGameInstance({ kind: "manual", name: "Dream checkpoint", thumbnail: "" });

    expect(gameSaveService.save).toHaveBeenCalledWith(
      expect.objectContaining({
        scope: GameSaveScope.Campaign,
        campaign: expect.objectContaining({
          campaignId: "ashes-of-the-ancients",
          chapterId: "prologue",
          missionId: "dreams",
          missionRevision: 1,
          runId: "run-1",
          runtimeSchemaVersion: CAMPAIGN_MISSION_RUNTIME_SCHEMA_VERSION,
          profileRevision: 0,
          selectedLoadoutIds: ["primary"],
          loadoutSnapshotHash: "12345678",
          participantCount: 1
        })
      })
    );
  });
});
