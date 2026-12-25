import { Test, TestingModule } from "@nestjs/testing";
import { GameInstanceService } from "./game-instance.service";
import { GameInstanceGateway } from "./game-instance.gateway";
import { TextSanitizationService } from "@fuzzy-waddle/platform-chat/server/content-filters/text-sanitization.service";
import { GameInstanceGatewayStub } from "./game-instance.gateway.stub";
import { RoomServerService } from "../game-room/room-server.service";
import { roomServerServiceStub } from "../game-room/room-server.service.stub";
import { GameInstanceHolderService } from "./game-instance-holder.service";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import {
  ProbableWaffleCommunicators,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility
} from "@fuzzy-waddle/probable-waffle-protocol";

describe("GameInstanceService", () => {
  let service: GameInstanceService;
  let holder: GameInstanceHolderService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GameInstanceHolderService,
        GameInstanceService,
        {
          provide: GameInstanceGateway,
          useValue: GameInstanceGatewayStub
        },
        {
          provide: RoomServerService,
          useValue: roomServerServiceStub
        },
        TextSanitizationService
      ]
    }).compile();

    service = module.get<GameInstanceService>(GameInstanceService);
    holder = module.get<GameInstanceHolderService>(GameInstanceHolderService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("allows the migrated host to stop the game instance", () => {
    const gameInstance = {
      gameInstanceMetadata: {
        data: {
          gameInstanceId: "game-1"
        }
      },
      isHost: jest.fn((userId: string) => userId === "host-2")
    } as any;
    holder.addGameInstance(gameInstance);

    service.stopGameInstance("game-1" as any, { id: "host-2" } as any);

    expect(holder.findGameInstance("game-1" as any)).toBeUndefined();
  });

  it("only allows registered spectators to request their own catch-up snapshot", () => {
    const game = {
      gameInstanceMetadata: { data: { gameInstanceId: "game-1", sessionState: GameSessionState.InProgress } },
      isPlayer: jest.fn(() => false),
      isSpectator: jest.fn((id) => id === "viewer")
    } as any;
    holder.addGameInstance(game);
    const body = {
      gameInstanceId: "game-1",
      communicator: ProbableWaffleCommunicators.SnapshotRequest,
      payload: { gameInstanceId: "game-1", emitterUserId: "viewer", reason: "spectator-catch-up" }
    } as any;
    expect(() => service.ensureCanMutateGameInstance(body, { id: "viewer" } as any)).not.toThrow();
    expect(() => service.ensureCanMutateGameInstance(body, { id: "other" } as any)).toThrow();
    body.payload.reason = "reconnect";
    expect(() => service.ensureCanMutateGameInstance(body, { id: "viewer" } as any)).toThrow();
  });

  it("rejects private, finished, duplicate and cross-role spectator joins", () => {
    const game = {
      gameInstanceMetadata: {
        data: {
          gameInstanceId: "game-1",
          type: ProbableWaffleGameInstanceType.SelfHosted,
          visibility: ProbableWaffleGameInstanceVisibility.Public,
          sessionState: GameSessionState.InProgress
        }
      },
      isPlayer: jest.fn(() => false),
      isSpectator: jest.fn(() => false)
    } as any;
    holder.addGameInstance(game);
    const body = {
      gameInstanceId: "game-1",
      communicator: ProbableWaffleCommunicators.SpectatorDataChange,
      payload: { gameInstanceId: "game-1", emitterUserId: "viewer", property: "joined", data: { userId: "viewer" } }
    } as any;
    const user = { id: "viewer" } as any;
    expect(() => service.ensureCanMutateGameInstance(body, user)).not.toThrow();
    game.gameInstanceMetadata.data.visibility = ProbableWaffleGameInstanceVisibility.Private;
    expect(() => service.ensureCanMutateGameInstance(body, user)).toThrow();
    game.gameInstanceMetadata.data.visibility = ProbableWaffleGameInstanceVisibility.Public;
    game.gameInstanceMetadata.data.sessionState = GameSessionState.ToScoreScreen;
    expect(() => service.ensureCanMutateGameInstance(body, user)).toThrow();
    game.gameInstanceMetadata.data.sessionState = GameSessionState.InProgress;
    game.isSpectator.mockReturnValue(true);
    expect(() => service.ensureCanMutateGameInstance(body, user)).toThrow();
    game.isSpectator.mockReturnValue(false);
    game.isPlayer.mockReturnValue(true);
    expect(() => service.ensureCanMutateGameInstance(body, user)).toThrow();
  });

  it.each([GameSessionState.NotStarted, GameSessionState.InProgress])(
    "enforces a players-only public lobby in session state %s",
    async (sessionState) => {
      const host = { id: "host" } as Parameters<GameInstanceService["createGameInstance"]>[1];
      const guest = { ...host, id: "guest" };
      await service.createGameInstance(
        {
          gameInstanceId: "players-only",
          createdBy: host.id,
          name: "Players only",
          type: ProbableWaffleGameInstanceType.SelfHosted,
          visibility: ProbableWaffleGameInstanceVisibility.Public,
          sessionState,
          startOptions: {},
          rndSeed: 1,
          allowObservers: false
        },
        host
      );
      const game = holder.findGameInstance("players-only")!;
      expect(game.gameInstanceMetadata.data.allowObservers).toBe(false);
      expect(() => service.ensureCanJoinGameRoom("players-only", host)).not.toThrow();
      expect(service.shouldDeferGameRoomJoin("players-only", host)).toBe(false);
      expect(service.shouldDeferGameRoomJoin("players-only", guest)).toBe(sessionState === GameSessionState.NotStarted);
      expect(() => service.ensureCanJoinGameRoom("players-only", guest)).toThrow("Game instance access denied");
      expect(() =>
        service.ensureCanMutateGameInstance(
          {
            gameInstanceId: "players-only",
            communicator: ProbableWaffleCommunicators.SpectatorDataChange,
            payload: {
              gameInstanceId: "players-only",
              emitterUserId: guest.id,
              property: "joined",
              data: { userId: guest.id }
            }
          },
          guest
        )
      ).toThrow("Observers are disabled");
      const joinPlayer = (joinSnapshot?: typeof game.data) =>
        service.ensureCanMutateGameInstance(
          {
            gameInstanceId: "players-only",
            communicator: ProbableWaffleCommunicators.PlayerDataChange,
            payload: {
              gameInstanceId: "players-only",
              emitterUserId: guest.id,
              property: "joinedFromNetwork",
              joinSnapshot,
              data: { playerControllerData: { userId: guest.id } }
            }
          },
          guest
        );
      if (sessionState === GameSessionState.NotStarted) {
        expect(() => service.ensureCanAccessGameInstance(game, guest)).not.toThrow();
        expect(() => joinPlayer()).not.toThrow();
        expect(() => joinPlayer(game.data)).toThrow("Player join snapshots are server-authored");
      } else {
        expect(() => service.ensureCanAccessGameInstance(game, guest)).toThrow("Game instance access denied");
        expect(() => joinPlayer()).toThrow("Player join denied");
      }
    }
  );

  it("allows only the host to update terrainVisibility and only before the match starts", () => {
    const game = {
      gameInstanceMetadata: {
        data: {
          gameInstanceId: "vis-1",
          sessionState: GameSessionState.NotStarted
        }
      },
      isHost: jest.fn((userId: string) => userId === "host-1")
    } as any;
    holder.addGameInstance(game);
    const body = {
      gameInstanceId: "vis-1",
      communicator: ProbableWaffleCommunicators.GameModeDataChange,
      payload: {
        gameInstanceId: "vis-1",
        property: "terrainVisibility",
        data: { terrainVisibility: "hide-terrain" }
      }
    } as any;

    expect(() => service.ensureCanMutateGameInstance(body, { id: "host-1" } as any)).not.toThrow();
    expect(() => service.ensureCanMutateGameInstance(body, { id: "guest-1" } as any)).toThrow(
      "Only the host can update match rules"
    );

    game.gameInstanceMetadata.data.sessionState = GameSessionState.InProgress;
    expect(() => service.ensureCanMutateGameInstance(body, { id: "host-1" } as any)).toThrow(
      "Terrain visibility cannot be changed after the match starts"
    );

    const setupBody = {
      gameInstanceId: "vis-1",
      communicator: ProbableWaffleCommunicators.GameModeDataChange,
      payload: {
        gameInstanceId: "vis-1",
        property: "gatherRateMultiplier",
        data: { gatherRateMultiplier: 2 }
      }
    } as any;
    expect(() => service.ensureCanMutateGameInstance(setupBody, { id: "host-1" } as any)).toThrow(
      "Match setup options cannot be changed after the match starts"
    );
  });
});
