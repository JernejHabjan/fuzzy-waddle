import type { Routes } from "@angular/router";
import { confirmGameExit } from "@fuzzy-waddle/platform-game-host/angular/guards/confirm-game-exit.guard";

/** Dungeon Crawler routes, owned by the game so every host app (portal, mobile) composes the same tree. */
export const dungeonCrawlerRoutes = [
  {
    path: "dungeon-crawler",
    children: [
      {
        path: "",
        canDeactivate: [confirmGameExit],
        loadComponent: () => import("./dungeon-crawler.component").then((m) => m.DungeonCrawlerComponent)
      },
      { path: "**", redirectTo: "" }
    ]
  }
] satisfies Routes;
