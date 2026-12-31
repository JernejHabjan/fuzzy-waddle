import { Location } from "@angular/common";
import { TestBed } from "@angular/core/testing";
import { NavigationEnd, NavigationStart, Router, type Navigation } from "@angular/router";
import { Subject } from "rxjs";
import { AppBackService, provideAppBackNavigation } from "./app-back.service";

describe("AppBackService", () => {
  const events = new Subject<NavigationEnd | NavigationStart>();
  const location = {
    back: jest.fn(),
    getState: jest.fn(),
    path: jest.fn(),
    replaceState: jest.fn()
  };
  const router = {
    currentNavigation: jest.fn(),
    events,
    navigateByUrl: jest.fn().mockResolvedValue(true)
  };
  let back: AppBackService;

  function finishNavigation(
    path: string,
    trigger: Navigation["trigger"] = "imperative",
    extras: Navigation["extras"] = {},
    state: object = { navigationId: 1 },
    startingState: object = state
  ): void {
    router.currentNavigation.mockReturnValue({ trigger, extras });
    location.getState.mockReturnValue(startingState);
    events.next(new NavigationStart(1, path, trigger));
    location.path.mockReturnValue(path);
    location.getState.mockReturnValue(state);
    events.next(new NavigationEnd(1, path, path));
  }

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: Location, useValue: location },
        { provide: Router, useValue: router },
        provideAppBackNavigation()
      ]
    });
    back = TestBed.inject(AppBackService);
  });

  it("uses the supplied fallback for a direct entry", () => {
    finishNavigation("/aota/match-history");
    back.back("/aota");

    expect(location.back).not.toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith("/aota", { replaceUrl: true });
  });

  it("goes directly to the selected destination when history is disabled", () => {
    finishNavigation("/music");
    finishNavigation("/aota");

    back.back("/", false);

    expect(location.back).not.toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith("/", { replaceUrl: true });
  });

  it("returns to the previous in-app entry after a push and stops at the initial entry", () => {
    finishNavigation("/aota");
    finishNavigation("/aota/match-history");
    expect(location.replaceState).toHaveBeenLastCalledWith("/aota/match-history", "", {
      navigationId: 1,
      fuzzyWaddlePreviousPage: true
    });

    back.back("/aota");
    expect(location.back).toHaveBeenCalledTimes(1);

    finishNavigation("/aota", "popstate", {}, { fuzzyWaddlePreviousPage: false });
    back.back("/");
    expect(location.back).toHaveBeenCalledTimes(1);
    expect(router.navigateByUrl).toHaveBeenCalledWith("/", { replaceUrl: true });
  });

  it("preserves an existing previous entry on reload", () => {
    finishNavigation("/aota/match-history", "imperative", {}, { fuzzyWaddlePreviousPage: true });
    back.back("/aota");
    expect(location.back).toHaveBeenCalledTimes(1);
  });

  it("does not create a previous entry when a navigation replaces the first route", () => {
    finishNavigation("/aota/match-history");
    finishNavigation("/aota", "imperative", { replaceUrl: true });
    back.back("/");

    expect(location.back).not.toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith("/", { replaceUrl: true });
  });

  it("uses the popped entry's history when a guard redirects Back", () => {
    finishNavigation("/aota/skirmish");
    finishNavigation("/aota/game");
    finishNavigation("/aota", "imperative", { replaceUrl: true }, {}, { fuzzyWaddlePreviousPage: false });
    back.back("/");

    expect(location.back).not.toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith("/", { replaceUrl: true });
  });
});
