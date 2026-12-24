import type { Routes } from "@angular/router";
import { LevelGuard } from "./choose-level/level.guard";
import { flySquasherRoutes } from "./fly-squasher.routes";

describe("flySquasherRoutes", () => {
  const children = () => (flySquasherRoutes as Routes).find((route) => route.path === "fly-squasher")?.children ?? [];

  it("exposes every game page lazily under fly-squasher", () => {
    const lazyPaths = children()
      .filter((route) => typeof route.loadComponent === "function")
      .map((route) => route.path);

    expect(lazyPaths).toEqual(["", "choose-level", "play/:level", "high-score", "options"]);
  });

  it("guards only the play route with LevelGuard", () => {
    const guarded = children().filter((route) => route.canActivate?.length);

    expect(guarded.map((route) => route.path)).toEqual(["play/:level"]);
    expect(guarded[0]?.canActivate).toEqual([LevelGuard]);
  });

  it("redirects unknown fly-squasher paths to the game home", () => {
    expect(children().at(-1)).toEqual({ path: "**", redirectTo: "" });
  });
});
