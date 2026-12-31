/// <reference types="@angular/localize" />

import { enableProdMode, importProvidersFrom, isDevMode } from "@angular/core";
import { isTauri } from "@fuzzy-waddle/platform-game-host/tauri";

import { environment } from "@fuzzy-waddle/environments/environment";
import { AppComponent } from "./app/app.component";
import { SocketIoModule } from "ngx-socket-io";
import { ServiceWorkerModule } from "@angular/service-worker";
import { bootstrapApplication, BrowserModule } from "@angular/platform-browser";
import { provideRouter, withComponentInputBinding, withRouterConfig } from "@angular/router";
import { accessTokenInterceptor } from "@fuzzy-waddle/platform-identity/client/auth/access-token.interceptor";
import { provideHttpClient, withInterceptors, withXhr } from "@angular/common/http";
import { AuthGuard } from "@fuzzy-waddle/platform-identity/client/auth/auth.guard";
import { authReadyInterceptor } from "@fuzzy-waddle/platform-identity/client/auth/auth-ready.interceptor";
import { portalRoutes } from "./app/app.routes";
import { PORTAL_GAME_CATALOG, PORTAL_MUSIC_TRACKS } from "./app/portal.catalog";
import { ModerationService } from "./app/data-access/moderation/moderation.service";
import { provideAppBackNavigation } from "@fuzzy-waddle/platform-game-host/angular/services/app-back.service";
import { serverHealthInterceptor } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.interceptor";
import {
  GAME_CATALOG,
  MUSIC_TRACKS,
  PORTAL_MODERATION_SUMMARY,
  PORTAL_NAV_EXTRA_COMPONENTS
} from "@fuzzy-waddle/platform-portal-shell";

if (environment.production) {
  enableProdMode();
}

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(
      portalRoutes,
      withComponentInputBinding(),
      withRouterConfig({ canceledNavigationResolution: "computed" })
    ),
    provideAppBackNavigation(),
    { provide: GAME_CATALOG, useValue: PORTAL_GAME_CATALOG },
    { provide: MUSIC_TRACKS, useValue: PORTAL_MUSIC_TRACKS },
    // Restore the PORTAL_ANDROID_DOWNLOAD_URL provider when Android releases resume:
    // {
    //   provide: PORTAL_ANDROID_DOWNLOAD_URL,
    //   useValue: "https://github.com/JernejHabjan/fuzzy-waddle/releases/latest/download/fuzzy-waddle-android.apk"
    // },
    { provide: PORTAL_MODERATION_SUMMARY, useExisting: ModerationService },
    {
      provide: PORTAL_NAV_EXTRA_COMPONENTS,
      useValue: [
        () => import("./app/home/chat/home-chat/home-chat.component").then((m) => m.HomeChatComponent),
        () => import("./app/social/friends-panel.component").then((m) => m.FriendsPanelComponent)
      ]
    },
    importProvidersFrom(
      BrowserModule,
      ServiceWorkerModule.register("ngsw-worker.js", {
        // Disable in dev mode and in Tauri — Tauri has no web server to serve
        // ngsw-worker.js from, so registration would always 404.
        enabled: !isDevMode() && !isTauri(),
        // Register the ServiceWorker as soon as the application is stable
        // or after 30 seconds (whichever comes first).
        registrationStrategy: "registerWhenStable:30000"
      }),
      SocketIoModule.forRoot(environment.socketIoConfig)
    ),
    AuthGuard,
    provideHttpClient(
      withXhr(),
      withInterceptors([authReadyInterceptor, accessTokenInterceptor, serverHealthInterceptor])
    )
  ]
}).catch((err) => console.error(err));
