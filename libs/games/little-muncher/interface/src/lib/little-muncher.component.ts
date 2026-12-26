import {
  ChangeDetectorRef,
  Component,
  HostListener,
  inject,
  type OnDestroy,
  type OnInit,
  ChangeDetectionStrategy
} from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import { type LittleMuncherGameCreate } from "@fuzzy-waddle/little-muncher-protocol";
import { faSpinner } from "@fortawesome/free-solid-svg-icons";
import { SpectateService } from "./home/spectate/spectate.service";
import { Subscription } from "rxjs";
import { GameInstanceClientService } from "./main/communicators/game-instance-client.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { UserInstanceService } from "@fuzzy-waddle/platform-identity/client/profile/user-instance.service";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { HomeComponent } from "./home/home.component";
import { MainComponent } from "./main/main.component";
import { NgbToast } from "@ng-bootstrap/ng-bootstrap";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { PortraitPromptState } from "@fuzzy-waddle/platform-game-host/angular/state/portrait-prompt-state";

@Component({
  templateUrl: "./little-muncher.component.html",
  styleUrls: ["./little-muncher.component.scss"],
  imports: [FaIconComponent, HomeComponent, MainComponent, NgbToast],
  changeDetection: ChangeDetectionStrategy.Eager,
  host: {
    ...AngularHost.contentFlexFullHeight,
    "(window:resize)": "portraitPrompt.refresh()",
    "(window:orientationchange)": "portraitPrompt.refresh()"
  }
})
export class LittleMuncherComponent implements OnInit, OnDestroy {
  protected readonly portraitPrompt = new PortraitPromptState();
  protected readonly faSpinner = faSpinner;
  protected loading = false;
  private spectatorDisconnectedSubscription?: Subscription;
  protected toastData = {
    show: false,
    title: "",
    text: ""
  };
  protected spectatorLeftDialog = {
    show: false,
    text: ""
  };
  protected readonly userInstanceService = inject(UserInstanceService);
  protected readonly gameInstanceClientService = inject(GameInstanceClientService);
  private readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly spectateService = inject(SpectateService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);

  @HostListener("window:pagehide")
  async onPageHide() {
    await this.leaveSpectatingIfActive();
    await this.gameInstanceClientService.stopGame();
  }

  async startLevel(gameCreate: LittleMuncherGameCreate): Promise<void> {
    this.loading = true;
    this.changeDetectorRef.markForCheck();
    try {
      await this.gameInstanceClientService.startLevel(gameCreate);
    } finally {
      this.loading = false;
      this.changeDetectorRef.markForCheck();
    }
  }

  async ngOnDestroy(): Promise<void> {
    await this.leaveSpectatingIfActive();
    await this.gameInstanceClientService.stopGame();
    this.spectateService.destroy();
    this.spectatorDisconnectedSubscription?.unsubscribe();
  }

  hasActiveGame(): boolean {
    return this.loading || Boolean(this.gameInstanceClientService.gameInstance?.gameMode && !this.notPlaying);
  }

  private async leaveSpectatingIfActive(): Promise<void> {
    const gameInstance = this.gameInstanceClientService.gameInstance;
    const gameInstanceId = this.gameInstanceClientService.gameInstanceId;
    if (gameInstanceId && gameInstance?.isSpectator(this.authService.userId)) {
      await this.spectateService.leaveRoom(gameInstanceId);
    }
  }

  async ngOnInit(): Promise<void> {
    this.userInstanceService.setVisitedGame("little-muncher");
    await this.gameInstanceClientService.startGame();
    this.changeDetectorRef.markForCheck();
    await this.spectateService.listenToRoomEvents();
    this.spectatorDisconnectedSubscription = this.spectateService.spectatorDisconnected.subscribe(() => {
      const playerName = this.spectateService.disconnectedPlayerName;
      this.spectatorLeftDialog = {
        show: true,
        text: playerName ? `${playerName} left the game.` : "The player left the game."
      };
      this.changeDetectorRef.markForCheck();
    });

    const spectateId = this.route.snapshot?.queryParamMap?.get("spectate");
    if (spectateId) {
      try {
        await this.spectateService.joinRoom(spectateId);
      } catch {
        this.toastData = {
          show: true,
          title: "Cannot Spectate",
          text: "That Little Muncher game is no longer available to watch."
        };
      }
      this.changeDetectorRef.markForCheck();
    }
  }

  protected dismissSpectatorLeftDialog(): void {
    this.spectatorLeftDialog = { show: false, text: "" };
    this.changeDetectorRef.markForCheck();
  }

  protected async leaveAfterSpectatorDisconnect(): Promise<void> {
    this.spectatorLeftDialog = { show: false, text: "" };
    await this.router.navigate(["/"]);
  }

  get notPlaying() {
    const currentState = this.gameInstanceClientService.gameInstance!.gameInstanceMetadata!.data.sessionState!;
    return currentState === GameSessionState.NotStarted;
  }
}
