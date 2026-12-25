import type { Routes } from "@angular/router";
import { confirmGameExit } from "@fuzzy-waddle/platform-game-host/angular/guards/confirm-game-exit.guard";
import { LevelGuard } from "./choose-level/level.guard";

/** Fly Squasher routes, owned by the game so every host app (portal, mobile) composes the same tree. */
export const flySquasherRoutes = [
  {
    path: "fly-squasher",
    children: [
      {
        path: "",
        loadComponent: () => import("./home/home.component").then((m) => m.HomeComponent)
      },
      {
        path: "choose-level",
        loadComponent: () => import("./choose-level/choose-level.component").then((m) => m.ChooseLevelComponent)
      },
      {
        path: "play/:level",
        loadComponent: () => import("./main/main.component").then((m) => m.MainComponent),
        canActivate: [LevelGuard],
        canDeactivate: [confirmGameExit]
      },
      {
        path: "high-score",
        loadComponent: () => import("./high-score/high-score.component").then((m) => m.HighScoreComponent)
      },
      {
        path: "options",
        loadComponent: () => import("./options/options.component").then((m) => m.OptionsComponent)
      },
      { path: "**", redirectTo: "" }
    ]
  }
] satisfies Routes;
