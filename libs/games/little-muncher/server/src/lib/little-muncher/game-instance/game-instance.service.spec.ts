import { Test, TestingModule } from "@nestjs/testing";
import { type User } from "@supabase/supabase-js";
import { LittleMuncherHillEnum } from "@fuzzy-waddle/little-muncher-protocol";
import { GameInstanceService } from "./game-instance.service";
import { GameInstanceGateway } from "./game-instance.gateway";
import { GameInstanceGatewayStub } from "./game-instance.gateway.stub";

describe("GameInstanceService", () => {
  let service: GameInstanceService;
  let emitSpectatorSpy: jest.Mock;
  let emitRoomSpy: jest.Mock;

  beforeEach(async () => {
    emitSpectatorSpy = jest.fn();
    emitRoomSpy = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GameInstanceService,
        {
          provide: GameInstanceGateway,
          useValue: {
            ...GameInstanceGatewayStub,
            emitSpectator: emitSpectatorSpy,
            emitRoom: emitRoomSpy
          }
        }
      ]
    }).compile();

    service = module.get<GameInstanceService>(GameInstanceService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("stores seed on startLevel and emits spectator join/leave lifecycle events", async () => {
    const hostUser = { id: "host-1" } as User;
    const spectatorUser = { id: "spec-1" } as User;

    await service.startGame({ gameInstanceId: "gi-100" }, hostUser);
    await service.startLevel(
      {
        gameInstanceId: "gi-100",
        level: { hill: LittleMuncherHillEnum.Stefka },
        player_ids: [hostUser.id],
        seed: "shared-seed-42"
      },
      hostUser
    );

    const joinedData = await service.spectatorJoined({ gameInstanceId: "gi-100" }, spectatorUser);
    expect(joinedData.gameStateData?.seed).toBe("shared-seed-42");
    expect(emitSpectatorSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        gameInstanceId: "gi-100",
        user_id: spectatorUser.id,
        action: "joined"
      })
    );

    await service.spectatorLeft({ gameInstanceId: "gi-100" }, spectatorUser);
    expect(emitSpectatorSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        gameInstanceId: "gi-100",
        user_id: spectatorUser.id,
        action: "left"
      })
    );
  });
});
