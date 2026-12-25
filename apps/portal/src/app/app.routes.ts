import { inject } from "@angular/core";
import { Router, type Routes } from "@angular/router";
import { loginRoute } from "@fuzzy-waddle/platform-identity/client/login/login.route";
import { AuthGuard } from "@fuzzy-waddle/platform-identity/client/auth/auth.guard";
import { AppRoleGuard } from "@fuzzy-waddle/platform-identity/client/auth/app-role.guard";
import { dungeonCrawlerRoutes } from "@fuzzy-waddle/dungeon-crawler-interface/dungeon-crawler.routes";
import { flySquasherRoutes } from "@fuzzy-waddle/fly-squasher-interface/fly-squasher.routes";
import { littleMuncherRoutes } from "@fuzzy-waddle/little-muncher-interface/little-muncher.routes";
import { trumpDefenseRoutes } from "@fuzzy-waddle/trump-defense-interface/trump-defense.routes";
import { isTauri } from "@fuzzy-waddle/platform-game-host/tauri";
import { probableWaffleRoutes } from "@fuzzy-waddle/probable-waffle-interface/probable-waffle.routes";

/** In Tauri the only published game is Probable Waffle — redirect root to /aota. */
const tauriHomeRedirect = () => (isTauri() ? inject(Router).createUrlTree(["/aota"]) : true);

// useHash: true // not needed
// when deployed, set a rewrite rule for SPA application:
// source: "/*"
// destination: "/index.html"
// action: "rewrite"
// docs for render.com: https://render.com/docs/deploy-create-react-app#using-client-side-routing
// docs for azure: https://learn.microsoft.com/en-us/azure/static-web-apps/configuration?WT.mc_id=javascript-17844-cxa#fallback-routes
export const portalRoutes = [
  loginRoute,
  {
    path: "",
    loadComponent: () => import("./home/page/home-page.component").then((m) => m.HomePageComponent),
    canActivate: [tauriHomeRedirect]
  },
  {
    path: "profile",
    loadComponent: () =>
      import("@fuzzy-waddle/platform-identity/client/profile/profile.component").then((m) => m.ProfileComponent),
    canActivate: [AuthGuard]
  },
  {
    path: "profile/:userId",
    loadComponent: () =>
      import("@fuzzy-waddle/platform-identity/client/profile/profile.component").then((m) => m.ProfileComponent),
    canActivate: [AuthGuard]
  },
  {
    path: "music",
    loadComponent: () => import("./home/music/music.component").then((m) => m.MusicComponent)
  },
  {
    path: "attributions",
    loadComponent: () => import("./home/attribution/attribution.component").then((m) => m.AttributionComponent)
  },
  {
    path: "moderation",
    loadComponent: () => import("./home/moderation/moderation.component").then((m) => m.ModerationComponent),
    canActivate: [AuthGuard, AppRoleGuard]
  },
  ...littleMuncherRoutes,
  ...probableWaffleRoutes,
  ...flySquasherRoutes,
  ...dungeonCrawlerRoutes,
  ...trumpDefenseRoutes,
  {
    path: "**",
    redirectTo: ""
  }
] satisfies Routes;
