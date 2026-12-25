import type { Routes } from "@angular/router";
import { confirmGameExit } from "@fuzzy-waddle/platform-game-host/angular/guards/confirm-game-exit.guard";

/** TD2016 routes, owned by the game so every host app (portal, mobile) composes the same tree. */
export const trumpDefenseRoutes = [
  {
    path: "trump-defense",
    canDeactivate: [confirmGameExit],
    loadComponent: () => import("./trump-defense.component").then((m) => m.TrumpDefenseComponent)
  }
] satisfies Routes;
