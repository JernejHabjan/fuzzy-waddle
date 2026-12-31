import { TestBed } from "@angular/core/testing";
import { Router, type ActivatedRouteSnapshot, type RouterStateSnapshot } from "@angular/router";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { GameInstanceGuard } from "./game-instance.guard";

describe("GameInstanceGuard", () => {
  const router = { navigate: jest.fn().mockResolvedValue(true) };
  const gameInstanceClientService = { gameInstance: undefined as object | undefined };

  beforeEach(() => {
    jest.clearAllMocks();
    gameInstanceClientService.gameInstance = undefined;
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: GameInstanceClientService, useValue: gameInstanceClientService }
      ]
    });
  });

  it("allows navigation when a game instance exists", async () => {
    gameInstanceClientService.gameInstance = {};

    await expect(
      TestBed.inject(GameInstanceGuard).canActivate({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    ).resolves.toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it("redirects to /aota when no game instance exists", async () => {
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation();

    await expect(
      TestBed.inject(GameInstanceGuard).canActivate({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    ).resolves.toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(["/aota"]);
    consoleErrorSpy.mockRestore();
  });
});
