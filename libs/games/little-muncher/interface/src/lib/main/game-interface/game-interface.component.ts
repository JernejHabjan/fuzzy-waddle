import { ChangeDetectorRef, Component, inject, type OnDestroy, type OnInit, ChangeDetectionStrategy } from "@angular/core";
import type { ModalConfig } from "@fuzzy-waddle/platform-game-host/angular/components/modal/modal-config";
import type { Subscription } from "rxjs";
import { faPause, faPlay } from "@fortawesome/free-solid-svg-icons";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { LittleMuncherHillEnum, LittleMuncherHills } from "@fuzzy-waddle/little-muncher-protocol";
import { PreventNavigateBack } from "@fuzzy-waddle/platform-game-host/angular/handlers/prevent-navigate-back";
import { Router } from "@angular/router";
import { GameInstanceClientService } from "../communicators/game-instance-client.service";
import { LittleMuncherCommunicatorService } from "../communicators/little-muncher-communicator.service";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { WrapPipe } from "@fuzzy-waddle/platform-game-host/angular/pipes/wrap.pipe";
import { LeaveButtonComponent } from "@fuzzy-waddle/platform-game-host/angular/components/leave-button/leave-button.component";
import { HighScoreService } from "../../high-score/high-score.service";
import { SpectateService } from "../../home/spectate/spectate.service";

@Component({
  selector: "little-muncher-game-interface",
  templateUrl: "./game-interface.component.html",
  styleUrls: ["./game-interface.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FaIconComponent, WrapPipe, LeaveButtonComponent]
})
export class GameInterfaceComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly gameInstanceClientService = inject(GameInstanceClientService);
  private readonly communicatorService = inject(LittleMuncherCommunicatorService);
  private readonly highScoreService = inject(HighScoreService);
  private readonly spectateService = inject(SpectateService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly router = inject(Router);

  protected score = 0;
  protected remaining = 0;
  protected readonly faPause = faPause;
  protected readonly faPlay = faPlay;
  protected paused = false;
  protected isPlayer = false;
  private preventNavigateBack = new PreventNavigateBack(this.router);
  protected readonly leaveModalConfirm: ModalConfig = {
    modalTitle: "Leave the game?",
    dismissButtonLabel: "Continue",
    closeButtonLabel: "Leave",
    onClose: async () => {
      const gameInstanceId = this.gameInstanceClientService.gameInstanceId;
      if (this.isPlayer) {
        await this.gameInstanceClientService.stopLevel("localAndRemote");
      } else {
        if (gameInstanceId) {
          await this.spectateService.leaveRoom(gameInstanceId);
        }
        await this.gameInstanceClientService.stopLevel("local");
      }
      this.preventNavigateBack.allowNavigateBack();
      this.changeDetectorRef.markForCheck();
    }
  };
  private scoreSubscription?: Subscription;
  private remainingSubscription?: Subscription;
  private pauseSubscription?: Subscription;

  ngOnInit(): void {
    this.manageUiElementVisibility();
    this.manageScore();
    this.manageRemaining();
    this.managePause();
  }

  private manageUiElementVisibility() {
    if (!this.gameInstanceClientService.gameInstance) {
      return;
    }
    this.isPlayer = this.gameInstanceClientService.gameInstance.isPlayer(this.authService.userId);
  }

  private manageScore() {
    if (!this.gameInstanceClientService.gameInstance?.players.length) {
      return;
    }
    // set initial score:
    this.score = this.gameInstanceClientService.gameInstance.players[0]!.playerState.data.score;
    this.scoreSubscription = this.communicatorService.score?.on.subscribe(async (event) => {
      this.score = event.score;
      if (event.stage === "final" && this.isPlayer) {
        const hill = this.getHill();
        if (!hill) return;
        await this.highScoreService.postScore(Math.floor(this.score), hill);
      }
      this.changeDetectorRef.detectChanges();
    });
  }

  private manageRemaining() {
    const hill = this.getHill();
    const gameState = this.gameInstanceClientService.gameInstance?.gameState;
    if (!hill || !gameState) {
      return;
    }
    // set initial remaining:
    this.remaining = this.getRemaining(hill, gameState.data.climbedHeight);
    this.remainingSubscription = this.communicatorService.timeClimbing?.on.subscribe((event) => {
      if (!hill) return;
      this.remaining = this.getRemaining(hill, event.timeClimbing);
      this.changeDetectorRef.detectChanges();
    });
  }

  private getHill(): LittleMuncherHillEnum | null {
    return this.gameInstanceClientService.gameInstance?.gameMode?.data.hill || null;
  }

  private getRemaining(hillType: LittleMuncherHillEnum, timeClimbing: number): number {
    const hill = LittleMuncherHills[hillType];
    const res = hill.height - timeClimbing;
    return res >= 0 ? res : 0;
  }

  private managePause() {
    if (!this.gameInstanceClientService.gameInstance?.gameState) {
      return;
    }
    // set initial pause:
    this.paused = this.gameInstanceClientService.gameInstance.gameState.data.pause;
    this.pauseSubscription = this.communicatorService.pause?.on.subscribe((event) => {
      this.paused = event.pause;
      this.changeDetectorRef.detectChanges();
    });
  }

  ngOnDestroy(): void {
    this.scoreSubscription?.unsubscribe();
    this.remainingSubscription?.unsubscribe();
    this.pauseSubscription?.unsubscribe();
  }

  protected pauseToggle() {
    this.paused = !this.paused;
    this.communicatorService.pause?.send({ pause: this.paused });
  }
}
