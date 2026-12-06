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
});
