import type { Routes } from "@angular/router";
import { confirmGameExit } from "@fuzzy-waddle/platform-game-host/angular/guards/confirm-game-exit.guard";

/** Little Muncher routes, owned by the game so every host app (portal, mobile) composes the same tree. */
export const littleMuncherRoutes = [
  {
    path: "little-muncher",
    children: [
      {
        path: "",
        canDeactivate: [confirmGameExit],
        loadComponent: async () => {
          // Phaser 4's ESM entry does not expose the global Rex Swipe requires.
          const phaserModule = await import("phaser");
          Reflect.set(globalThis, "Phaser", phaserModule.default);

          const { LittleMuncherComponent } = await import("./little-muncher.component");
          return LittleMuncherComponent;
        }
      },
      {
        path: "high-score",
        loadComponent: () => import("./high-score/high-score.component").then((m) => m.HighScoreComponent)
      },
      { path: "**", redirectTo: "" }
    ]
  }
] satisfies Routes;
