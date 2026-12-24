import type { Routes } from "@angular/router";
import { littleMuncherRoutes } from "./little-muncher.routes";

describe("littleMuncherRoutes", () => {
  const children = () =>
    (littleMuncherRoutes as Routes).find((route) => route.path === "little-muncher")?.children ?? [];

  it("exposes the game and high-score pages lazily under little-muncher", () => {
    const lazyPaths = children()
      .filter((route) => typeof route.loadComponent === "function")
      .map((route) => route.path);

    expect(lazyPaths).toEqual(["", "high-score"]);
  });

  it("redirects unknown little-muncher paths to the game home", () => {
    expect(children().at(-1)).toEqual({ path: "**", redirectTo: "" });
  });
});
