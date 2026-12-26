import type { CanActivateFn, Routes } from "@angular/router";
import { AuthGuard } from "@fuzzy-waddle/platform-identity/client/auth/auth.guard";
import { loginRoute } from "@fuzzy-waddle/platform-identity/client/login/login.route";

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
    {
      path: "music",
      loadComponent: () => import("./home/music/music.component").then((m) => m.MusicComponent)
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
