import type { Routes } from "@angular/router";
import { AuthGuard } from "@fuzzy-waddle/platform-identity/client/auth/auth.guard";
import { AppRoleGuard } from "@fuzzy-waddle/platform-identity/client/auth/app-role.guard";
import { dungeonCrawlerRoutes } from "@fuzzy-waddle/dungeon-crawler-interface/dungeon-crawler.routes";
import { flySquasherRoutes } from "@fuzzy-waddle/fly-squasher-interface/fly-squasher.routes";
import { littleMuncherRoutes } from "@fuzzy-waddle/little-muncher-interface/little-muncher.routes";
import { trumpDefenseRoutes } from "@fuzzy-waddle/trump-defense-interface/trump-defense.routes";
import { buildPortalRoutes } from "@fuzzy-waddle/platform-portal-shell";
import { probableWaffleRoutes } from "@fuzzy-waddle/probable-waffle-interface/probable-waffle.routes";

// useHash: true // not needed
// when deployed, set a rewrite rule for SPA application:
// source: "/*"
// destination: "/index.html"
// action: "rewrite"
// docs for render.com: https://render.com/docs/deploy-create-react-app#using-client-side-routing
// docs for azure: https://learn.microsoft.com/en-us/azure/static-web-apps/configuration?WT.mc_id=javascript-17844-cxa#fallback-routes
export const portalRoutes: Routes = buildPortalRoutes({
  extraRoutes: [
    {
      path: "moderation",
      loadComponent: () => import("./home/moderation/moderation.component").then((m) => m.ModerationComponent),
      canActivate: [AuthGuard, AppRoleGuard]
    }
  ],
  gameRoutes: [
    ...littleMuncherRoutes,
    ...probableWaffleRoutes,
    ...flySquasherRoutes,
    ...dungeonCrawlerRoutes,
    ...trumpDefenseRoutes
  ]
});
