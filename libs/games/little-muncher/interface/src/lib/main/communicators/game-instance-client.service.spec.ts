import { TestBed } from "@angular/core/testing";
import { GameInstanceClientService } from "./game-instance-client.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { provideHttpClientTesting, HttpTestingController } from "@angular/common/http/testing";
import { provideHttpClient } from "@angular/common/http";
import { LittleMuncherHillEnum } from "@fuzzy-waddle/little-muncher-protocol";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { serverHealthServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service.stub";

describe("GameInstanceClientService", () => {
  let service: GameInstanceClientService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authServiceStub },
        { provide: ServerHealthService, useValue: { ...serverHealthServiceStub, serverAvailable: false } }
      ]
    });
    service = TestBed.inject(GameInstanceClientService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });

  it("generates a local seed and starts level without server calls when offline", async () => {
    await service.startGame();
    await service.startLevel({
      level: { hill: LittleMuncherHillEnum.Stefka },
      player_ids: []
    });

    expect(service.gameInstance?.gameState?.data.seed).toBeTruthy();
    expect(service.gameInstance?.gameInstanceMetadata.data.sessionState).toBe(GameSessionState.InProgress);
  });

  it("restores own game instance after leaving spectator mode", async () => {
    await service.startGame();
    const ownId = service.gameInstanceId;

    await service.openLevelSpectator({
      gameInstanceMetadataData: {
        gameInstanceId: "other-game",
        createdBy: "other-user",
        sessionState: GameSessionState.InProgress
      },
      players: [{ playerControllerData: { userId: "other-user" } }],
      spectators: [{ userId: authServiceStub.userId }],
      gameModeData: { hill: LittleMuncherHillEnum.Stefka },
      gameStateData: { climbedHeight: 10, score: 50, pause: false, seed: "other-seed" }
    });

    expect(service.gameInstanceId).toBe("other-game");

    await service.stopLevel("local");
    expect(service.gameInstanceId).toBe(ownId);
  });
});
