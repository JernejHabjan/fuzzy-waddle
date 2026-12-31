import type { CanActivateFn, Routes } from "@angular/router";
import { AuthGuard } from "@fuzzy-waddle/platform-identity/client/auth/auth.guard";
import { loginRoute } from "@fuzzy-waddle/platform-identity/client/login/login.route";
import { musicTrailingSlashRoute } from "./home/music/music-trailing-slash.route";
import { resolveMusicTrack } from "./home/music/track/resolve-music-track";
import { MUSIC_LIBRARY_PATH } from "./music-track";

export interface PortalRoutesOptions {
  gameRoutes: Routes;
  extraRoutes?: Routes;
  homeCanActivate?: CanActivateFn[];
}

export function buildPortalRoutes(options: PortalRoutesOptions): Routes {
  return [
    loginRoute,
    {
      path: "",
      loadComponent: () => import("./home/page/home-page.component").then((m) => m.HomePageComponent),
      ...(options.homeCanActivate?.length ? { canActivate: options.homeCanActivate } : {})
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
    musicTrailingSlashRoute,
    {
      path: MUSIC_LIBRARY_PATH,
      loadComponent: () => import("./home/music/music.component").then((m) => m.MusicComponent)
    },
    {
      path: `${MUSIC_LIBRARY_PATH}/:slug`,
      resolve: { track: resolveMusicTrack },
      loadComponent: () =>
        import("./home/music/track/music-track-page.component").then((m) => m.MusicTrackPageComponent)
    },
    {
      path: "attributions",
      loadComponent: () => import("./home/attribution/attribution.component").then((m) => m.AttributionComponent)
    },
    ...(options.extraRoutes ?? []),
    ...options.gameRoutes,
    {
      path: "**",
      redirectTo: ""
    }
  ];
}
