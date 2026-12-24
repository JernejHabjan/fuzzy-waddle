import type { Routes } from "@angular/router";
import { dungeonCrawlerRoutes } from "./dungeon-crawler.routes";

describe("dungeonCrawlerRoutes", () => {
  it("lazily loads the game at dungeon-crawler and redirects unknown child paths home", () => {
    const children = (dungeonCrawlerRoutes as Routes).find((route) => route.path === "dungeon-crawler")?.children;

    expect(children).toHaveLength(2);
    expect(children?.[0]?.path).toBe("");
    expect(typeof children?.[0]?.loadComponent).toBe("function");
    expect(children?.[1]).toEqual({ path: "**", redirectTo: "" });
  });
});
