import type { Routes } from "@angular/router";

/** TD2016 routes, owned by the game so every host app (portal, mobile) composes the same tree. */
export const trumpDefenseRoutes = [
  {
    path: "trump-defense",
    loadComponent: () => import("./trump-defense.component").then((m) => m.TrumpDefenseComponent)
  }
] satisfies Routes;
