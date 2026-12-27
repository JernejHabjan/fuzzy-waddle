/// <reference types="@angular/localize" />

import { provideHttpClient, withInterceptors, withXhr } from "@angular/common/http";
import { enableProdMode, importProvidersFrom } from "@angular/core";
import { bootstrapApplication, BrowserModule } from "@angular/platform-browser";
import {
  provideRouter,
  type Routes,
  withComponentInputBinding,
  withHashLocation,
  withRouterConfig
} from "@angular/router";
import { ServiceWorkerModule } from "@angular/service-worker";
import { environment } from "@fuzzy-waddle/environments/environment";
import { probableWaffleRoutes } from "@fuzzy-waddle/probable-waffle-interface/probable-waffle.routes";
import { SocketIoModule } from "ngx-socket-io";
import { accessTokenInterceptor } from "@fuzzy-waddle/platform-identity/client/auth/access-token.interceptor";
import { loginRoute } from "@fuzzy-waddle/platform-identity/client/login/login.route";
import { AuthGuard } from "@fuzzy-waddle/platform-identity/client/auth/auth.guard";
import { authReadyInterceptor } from "@fuzzy-waddle/platform-identity/client/auth/auth-ready.interceptor";
import { DESKTOP_AUTH_BRIDGE } from "@fuzzy-waddle/platform-identity/client/auth/desktop-auth-bridge";
import { GAME_APP_CONFIG } from "@fuzzy-waddle/platform-game-host/angular/game-app-config";
import { TauriService } from "@fuzzy-waddle/platform-game-host/angular/services/tauri.service";
import { provideAppBackNavigation } from "@fuzzy-waddle/platform-game-host/angular/services/app-back.service";
import { serverHealthInterceptor } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.interceptor";
import { AppComponent } from "./app/app.component";

const routes = [
  loginRoute,
  { path: "", pathMatch: "full", redirectTo: "aota" },
  ...probableWaffleRoutes,
  { path: "**", redirectTo: "aota" }
] satisfies Routes;

if (environment.production) {
  enableProdMode();
}

const routerFeatures = [
  withComponentInputBinding(),
  withRouterConfig({ canceledNavigationResolution: "computed" }),
  ...(environment.distribution === "itch-web" ? [withHashLocation()] : [])
];

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(routes, ...routerFeatures),
    provideAppBackNavigation(),
    importProvidersFrom(
      BrowserModule,
      ServiceWorkerModule.register("ngsw-worker.js", { enabled: false }),
      SocketIoModule.forRoot(environment.socketIoConfig)
    ),
    AuthGuard,
    {
      provide: GAME_APP_CONFIG,
      useValue: {
        appId: "com.fuzzywaddle.probablewaffle",
        deepLinkScheme: "com.fuzzywaddle.probablewaffle",
        appName: "Ashes of the Ancients"
      }
    },
    { provide: DESKTOP_AUTH_BRIDGE, useExisting: TauriService },
    provideHttpClient(
      withXhr(),
      withInterceptors([authReadyInterceptor, accessTokenInterceptor, serverHealthInterceptor])
    )
  ]
}).catch((err) => console.error(err));
