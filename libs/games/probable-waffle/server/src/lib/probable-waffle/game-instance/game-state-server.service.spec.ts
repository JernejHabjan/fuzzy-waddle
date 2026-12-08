import { Test, TestingModule } from "@nestjs/testing";
import { GameStateServerService } from "./game-state-server.service";
import { GameInstanceService } from "./game-instance.service";
import { GameInstanceServiceStub } from "./game-instance.service.stub";
import { GameCommandValidatorService } from "./multiplayer/game-command-validator.service";
import { PauseStateValidatorService } from "./multiplayer/pause-state-validator.service";
import { PlayerStateValidatorService } from "./multiplayer/player-state-validator.service";
import { MinimapSignalValidatorService } from "./multiplayer/minimap-signal-validator.service";
import { ProbableWaffleCommunicators } from "@fuzzy-waddle/probable-waffle-protocol";

describe("GameStateServerService", () => {
  let service: GameStateServerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GameStateServerService,
        GameCommandValidatorService,
        PlayerStateValidatorService,
        PauseStateValidatorService,
        MinimapSignalValidatorService,
        { provide: GameInstanceService, useValue: GameInstanceServiceStub }
      ]
    }).compile();

    service = module.get<GameStateServerService>(GameStateServerService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("routes a host snapshot only to a participant in the same game", () => {
    const game = {
      gameInstanceMetadata: { data: { gameInstanceId: "game", currentHostUserId: "host" } },
      isPlayer: (id: string) => id === "host",
      isSpectator: (id: string) => id === "viewer"
    };
    const lookup = jest.spyOn(GameInstanceServiceStub, "findGameInstance").mockReturnValue(game as never);
    const payload = { gameInstanceId: "game", emitterUserId: "host", targetUserId: "viewer", snapshot: { tick: 1 } };
    const event = {
      gameInstanceId: "game",
      communicator: ProbableWaffleCommunicators.SnapshotResponse,
      payload
    } as never;
    try {
      expect(service.updateGameState(event, { id: "host" } as never)).toEqual({ success: true });
      payload.targetUserId = "outsider";
      expect(service.updateGameState(event, { id: "host" } as never)).toEqual({ success: false, relayEmpty: false });
      payload.targetUserId = "viewer";
      expect(service.updateGameState(event, { id: "other" } as never)).toEqual({ success: false, relayEmpty: false });
    } finally {
      lookup.mockRestore();
    }
  });
});
