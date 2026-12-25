import {
  Component,
  HostListener,
  inject,
  type OnDestroy,
  type OnInit,
  ViewEncapsulation,
  ChangeDetectionStrategy
} from "@angular/core";
import { GameInstanceClientService } from "../../communicators/game-instance-client.service";
import { UserInstanceService } from "@fuzzy-waddle/platform-identity/client/profile/user-instance.service";
import { RouterOutlet } from "@angular/router";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { TauriService } from "@fuzzy-waddle/platform-game-host/angular/services/tauri.service";

@Component({
  templateUrl: "./probable-waffle.component.html",
  styleUrls: ["./probable-waffle.component.scss"],
  imports: [RouterOutlet],
  // The lazy-loaded AOTA theme stylesheet needs to reach routed children under this shell,
  // so these route-scoped styles must stay global instead of using Angular's scoped attributes.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.Eager,
  host: {
    ...AngularHost.contentFlexFullHeight,
    "(window:focus)": "onWindowFocus()",
    "(window:blur)": "onWindowBlur()"
  }
})
export class ProbableWaffleComponent implements OnInit, OnDestroy {
  private readonly gameInstanceClientService = inject(GameInstanceClientService);
  protected readonly userInstanceService = inject(UserInstanceService);
  private readonly tauriService = inject(TauriService);

  ngOnInit(): void {
    this.userInstanceService.setVisitedGame("aota");
    // noinspection JSIgnoredPromiseFromCall
    this.applyCursorGrab();
  }

  protected onWindowFocus(): void {
    // noinspection JSIgnoredPromiseFromCall
    this.applyCursorGrab();
  }

  /** Lock cursor only when running fullscreen — in windowed mode the cursor must be free. */
  private async applyCursorGrab(): Promise<void> {
    const fullscreen = await this.tauriService.isFullscreen();
    await this.tauriService.setCursorGrab(fullscreen);
  }

  /** Release cursor lock when the window loses focus (e.g. Alt+Tab). */
  protected onWindowBlur(): void {
    // noinspection JSIgnoredPromiseFromCall
    this.tauriService.releaseCursor();
  }

  @HostListener("window:pagehide")
  async onPageHide() {
    await this.gameInstanceClientService.disconnectSelfFromCurrentGame();
  }

  async ngOnDestroy(): Promise<void> {
    // Release cursor lock when leaving the game scene
    // noinspection ES6MissingAwait
    this.tauriService.releaseCursor();
    await this.onPageHide();
  }
}
