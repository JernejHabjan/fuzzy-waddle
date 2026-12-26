/// <reference types="@angular/localize" />

import { provideHttpClient, withInterceptors, withXhr } from "@angular/common/http";
import { enableProdMode, importProvidersFrom } from "@angular/core";
import { bootstrapApplication, BrowserModule } from "@angular/platform-browser";
import { provideRouter, withComponentInputBinding, withRouterConfig } from "@angular/router";
import { ServiceWorkerModule } from "@angular/service-worker";
import { environment } from "@fuzzy-waddle/environments/environment";
import { provideAppBackNavigation } from "@fuzzy-waddle/platform-game-host/angular/services/app-back.service";
import { GAME_APP_CONFIG } from "@fuzzy-waddle/platform-game-host/angular/game-app-config";
import { serverHealthInterceptor } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.interceptor";
import { TauriService } from "@fuzzy-waddle/platform-game-host/angular/services/tauri.service";
import { accessTokenInterceptor } from "@fuzzy-waddle/platform-identity/client/auth/access-token.interceptor";
import { AuthGuard } from "@fuzzy-waddle/platform-identity/client/auth/auth.guard";
import { authReadyInterceptor } from "@fuzzy-waddle/platform-identity/client/auth/auth-ready.interceptor";
import { DESKTOP_AUTH_BRIDGE } from "@fuzzy-waddle/platform-identity/client/auth/desktop-auth-bridge";
import { SocketIoModule } from "ngx-socket-io";
import { AppComponent } from "./app/app.component";
import { mobileRoutes } from "./app/app.routes";

if (environment.production) {
  enableProdMode();
}

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(
      mobileRoutes,
      withComponentInputBinding(),
      withRouterConfig({ canceledNavigationResolution: "computed" })
    ),
    provideAppBackNavigation(),
    {
      provide: GAME_APP_CONFIG,
      useValue: {
        appId: "com.fuzzywaddle.app",
        deepLinkScheme: "com.fuzzywaddle.app",
        appName: "Fuzzy Waddle"
      }
    },
    { provide: DESKTOP_AUTH_BRIDGE, useExisting: TauriService },
    importProvidersFrom(
      BrowserModule,
      ServiceWorkerModule.register("ngsw-worker.js", { enabled: false }),
      SocketIoModule.forRoot(environment.socketIoConfig)
    ),
    AuthGuard,
    provideHttpClient(
      withXhr(),
      withInterceptors([authReadyInterceptor, accessTokenInterceptor, serverHealthInterceptor])
    )
  ]
}).catch((err) => console.error(err));
