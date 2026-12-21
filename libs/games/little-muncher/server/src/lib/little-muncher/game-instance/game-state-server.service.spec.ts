import { Test, TestingModule } from "@nestjs/testing";
import { type User } from "@supabase/supabase-js";
import {
  LittleMuncherGameInstance,
  LittleMuncherHillEnum,
  type LittleMuncherCommunicatorWorldSyncEvent
} from "@fuzzy-waddle/little-muncher-protocol";
import { GameStateServerService } from "./game-state-server.service";
import { GameInstanceService } from "./game-instance.service";
import { GameInstanceServiceStub } from "./game-instance.service.stub";

describe("GameStateServerService", () => {
  let service: GameStateServerService;
  let gameInstance: LittleMuncherGameInstance;
  const playerUser = { id: "player-1" } as User;
  const spectatorUser = { id: "spectator-1" } as User;

  beforeEach(async () => {
    gameInstance = new LittleMuncherGameInstance({
      gameInstanceMetadataData: { gameInstanceId: "gi-1", createdBy: playerUser.id },
      players: [{ playerControllerData: { userId: playerUser.id } }]
    });
    gameInstance.initGame({ hill: LittleMuncherHillEnum.Stefka }, "seed-1");

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GameStateServerService,
        {
          provide: GameInstanceService,
          useValue: {
            ...GameInstanceServiceStub,
            findGameInstance: (id: string) => (id === "gi-1" ? gameInstance : undefined)
          }
        }
      ]
    }).compile();

    service = module.get<GameStateServerService>(GameStateServerService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("caches worldSync snapshots from the active player", () => {
    const snapshot: LittleMuncherCommunicatorWorldSyncEvent = {
      seed: "seed-1",
      simTimeMs: 500,
      objects: [{ id: 1, kind: "obstacle", type: "rock", xNorm: 0.4, yNorm: 0.25, bounced: false }],
      health: 3,
      poweredUp: false,
      worldSpeedPerFrame: 0.5,
      scrollSpeedNormPerMs: 0.0005,
      characterXNorm: 0.5,
      characterAnim: "character-walk-back",
      bgScrollNorm: -0.25
    };

    const ok = service.updateGameState(
      { gameInstanceId: "gi-1", communicator: "worldSync", payload: snapshot },
      playerUser
    );

    expect(ok).toBe(true);
    expect(gameInstance.gameState?.data.worldSnapshot).toEqual(snapshot);
  });

  it("rejects worldSync snapshots from non-players", () => {
    const ok = service.updateGameState(
      {
        gameInstanceId: "gi-1",
        communicator: "worldSync",
        payload: {
          seed: "bad",
          simTimeMs: 0,
          objects: [],
          health: 3,
          poweredUp: false,
          worldSpeedPerFrame: 0.5,
          scrollSpeedNormPerMs: 0.0005,
          characterXNorm: 0.5,
          bgScrollNorm: 0
        }
      },
      spectatorUser
    );

    expect(ok).toBe(false);
    expect(gameInstance.gameState?.data.worldSnapshot).toBeUndefined();
  });

  it("clears worldSnapshot and updates seed on reset", () => {
    gameInstance.gameState!.data.worldSnapshot = {
      seed: "seed-1",
      simTimeMs: 1000,
      objects: [{ id: 2, kind: "powerUp", type: "cake1", xNorm: 0.5, yNorm: 0.5, bounced: false }],
      health: 2,
      poweredUp: true,
      worldSpeedPerFrame: 1,
      scrollSpeedNormPerMs: 0.001,
      characterXNorm: 0.5,
      bgScrollNorm: -1
    };

    const ok = service.updateGameState(
      { gameInstanceId: "gi-1", communicator: "reset", payload: { reset: true, seed: "seed-2" } },
      playerUser
    );

    expect(ok).toBe(true);
    expect(gameInstance.gameState?.data.worldSnapshot).toBeUndefined();
    expect(gameInstance.gameState?.data.seed).toBe("seed-2");
  });
});
