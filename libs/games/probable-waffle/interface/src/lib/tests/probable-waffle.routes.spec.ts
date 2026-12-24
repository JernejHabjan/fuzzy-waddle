import { TestBed } from "@angular/core/testing";
import {
  provideRouter,
  RedirectCommand,
  Router,
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
  type Routes
} from "@angular/router";
import { GameExitConfirmationService } from "@fuzzy-waddle/platform-game-host/angular/services/game-exit-confirmation.service";
import { GameInstanceGuard } from "../gui/online/lobby-page/game-instance.guard";
import { lazyGameInstanceGuard, probableWaffleRoutes } from "../probable-waffle.routes";

describe("probableWaffleRoutes", () => {
  const gameInstanceGuard = {
    canActivate: jest.fn()
  };
  const gameExit = { confirm: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: GameInstanceGuard, useValue: gameInstanceGuard },
        { provide: GameExitConfirmationService, useValue: gameExit }
      ]
    });
  });

  it.each(["lobby", "score-screen", "game"])("lazily guards the %s route", (path) => {
    const routes: Routes = probableWaffleRoutes;
    const gameRoutes = routes
      .find((route) => route.path === "aota")
      ?.children?.find((route) => route.path === "")?.children;

    expect(gameRoutes?.find((route) => route.path === path)?.canActivate).toEqual([lazyGameInstanceGuard]);
  });

  it.each([true, false])("forwards a %s result from GameInstanceGuard", async (allowed) => {
    const route = {} as ActivatedRouteSnapshot;
    const state = {} as RouterStateSnapshot;
    gameInstanceGuard.canActivate.mockResolvedValue(allowed);

    const result = TestBed.runInInjectionContext(() => lazyGameInstanceGuard(route, state));

    await expect(result).resolves.toBe(allowed);
    expect(gameInstanceGuard.canActivate).toHaveBeenCalledWith(route, state);
  });

  it("exposes the learn route publicly under aota without requiring an active game instance", () => {
    const routes: Routes = probableWaffleRoutes;
    const gameRoutes = routes
      .find((route) => route.path === "aota")
      ?.children?.find((route) => route.path === "")?.children;

    const learnRoute = gameRoutes?.find((route) => route.path === "learn");
    expect(learnRoute).toBeDefined();
    expect(typeof learnRoute?.loadComponent).toBe("function");
    expect(learnRoute?.canActivate).toBeUndefined();
  });

  it.each([
    ["imperative", false, true],
    ["popstate", false, false],
    ["popstate", true, "/aota"]
  ] as const)("handles %s exits from an active match", async (trigger, confirmed, expected) => {
    const routes: Routes = probableWaffleRoutes;
    const gameRoute = routes[0].children?.[0].children?.find((route) => route.path === "game");
    const guard = gameRoute?.canDeactivate?.[0];
    if (typeof guard !== "function") throw new Error("Missing match exit guard");
    const router = TestBed.inject(Router);
    jest
      .spyOn(router, "currentNavigation")
      .mockReturnValue({ id: 1, trigger } as ReturnType<Router["currentNavigation"]>);
    gameExit.confirm.mockResolvedValue(confirmed);
    const match = { hasActiveGame: () => true, leaveCurrentMatch: jest.fn().mockResolvedValue(undefined) };
    const route = {} as ActivatedRouteSnapshot;
    const state = { url: "/aota/game" } as RouterStateSnapshot;
    const previous = { url: "/aota/lobby" } as RouterStateSnapshot;

    const result = await TestBed.runInInjectionContext(() => guard(match, route, state, previous));
    expect(result instanceof RedirectCommand ? result.redirectTo.toString() : result).toBe(expected);
    expect(gameExit.confirm).toHaveBeenCalledTimes(trigger === "popstate" ? 1 : 0);
    expect(match.leaveCurrentMatch).toHaveBeenCalledTimes(confirmed ? 1 : 0);
  });
});
