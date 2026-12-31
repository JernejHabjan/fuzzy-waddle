import type { OnInit } from "@angular/core";
import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { RouterOutlet } from "@angular/router";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { SwRefreshComponent } from "@fuzzy-waddle/platform-game-host/angular/components/sw-refresh/sw-refresh.component";
import { TauriSplashComponent } from "@fuzzy-waddle/platform-game-host/angular/components/tauri-splash/tauri-splash.component";
import { TauriTitlebarComponent } from "@fuzzy-waddle/platform-game-host/angular/components/tauri-titlebar/tauri-titlebar.component";
import { ToastContainerComponent } from "@fuzzy-waddle/platform-game-host/angular/components/toast-container.component";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { isTauri, isTauriDesktop, TauriService } from "@fuzzy-waddle/platform-game-host/angular/services/tauri.service";
import { ModerationAccessService } from "@fuzzy-waddle/platform-identity/client/profile-data/moderation-access.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { MusicPlayerComponent } from "./home/music/player/music-player.component";

@Component({
  selector: "fuzzy-waddle-portal-shell",
  templateUrl: "./portal-shell.component.html",
  styleUrls: ["./portal-shell.component.scss"],
  host: AngularHost.contentFlexFullHeight,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    SwRefreshComponent,
    ToastContainerComponent,
    TauriSplashComponent,
    TauriTitlebarComponent,
    MusicPlayerComponent
  ]
})
export class PortalShellComponent implements OnInit {
  protected readonly authService = inject(AuthService);
  private readonly serverHealthService = inject(ServerHealthService);
  protected readonly tauriService = inject(TauriService);
  protected readonly isTauri = isTauri;
  protected readonly isTauriDesktop = isTauriDesktop;

  /** Push content below the fixed title bar when it is visible (Tauri desktop, windowed mode). */
  protected readonly titlebarPadding = computed(() =>
    isTauriDesktop() && !this.tauriService.windowIsFullscreen() ? "32px" : "0"
  );

  constructor() {
    inject(ModerationAccessService);
  }

  ngOnInit(): void {
    // Don't block rendering - let health check and auth run in background
    // noinspection JSIgnoredPromiseFromCall
    this.serverHealthService.checkHealth();
    // noinspection JSIgnoredPromiseFromCall
    this.authService.autoSignIn();
    if (isTauriDesktop()) {
      // noinspection JSIgnoredPromiseFromCall
      this.tauriService.syncWindowState();
    }
    if (isTauri()) {
      // noinspection JSIgnoredPromiseFromCall
      this.tauriService.initDeepLinkListener();
    }
  }
}
