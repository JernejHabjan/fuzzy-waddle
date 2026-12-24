import type { Routes } from "@angular/router";

/** Dungeon Crawler routes, owned by the game so every host app (portal, mobile) composes the same tree. */
export const dungeonCrawlerRoutes = [
  {
    path: "dungeon-crawler",
    children: [
      {
        path: "",
        loadComponent: () => import("./dungeon-crawler.component").then((m) => m.DungeonCrawlerComponent)
      },
      { path: "**", redirectTo: "" }
    ]
  }
] satisfies Routes;
