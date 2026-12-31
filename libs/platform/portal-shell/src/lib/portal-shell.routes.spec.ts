import type { CanActivateFn, Routes } from "@angular/router";
import { AuthGuard } from "@fuzzy-waddle/platform-identity/client/auth/auth.guard";
import { loginRoute } from "@fuzzy-waddle/platform-identity/client/login/login.route";
import { buildPortalRoutes } from "./portal-shell.routes";

describe("buildPortalRoutes", () => {
  it("builds shell routes with game routes, extra routes, and wildcard fallback", () => {
    const homeGuard: CanActivateFn = () => true;
    const extraRoutes: Routes = [{ path: "moderation", redirectTo: "" }];
    const gameRoutes: Routes = [
      { path: "fly-squasher", redirectTo: "" },
      { path: "trump-defense", redirectTo: "" }
    ];

    const routes = buildPortalRoutes({
      homeCanActivate: [homeGuard],
      extraRoutes,
      gameRoutes
    });

    expect(routes[0]).toBe(loginRoute);
    expect(routes.map((route) => route.path)).toEqual([
      loginRoute.path,
      "",
      "profile",
      "profile/:userId",
      undefined,
      "music",
      "music/:slug",
      "attributions",
      "moderation",
      "fly-squasher",
      "trump-defense",
      "**"
    ]);
    expect(routes[1]?.canActivate).toEqual([homeGuard]);
    expect(routes[2]?.canActivate).toEqual([AuthGuard]);
    expect(routes[3]?.canActivate).toEqual([AuthGuard]);
    expect(routes.at(-1)).toEqual({ path: "**", redirectTo: "" });
  });

  it("omits home guards when none are supplied", () => {
    const routes = buildPortalRoutes({ gameRoutes: [] });

    expect(routes[1]?.canActivate).toBeUndefined();
  });
});
