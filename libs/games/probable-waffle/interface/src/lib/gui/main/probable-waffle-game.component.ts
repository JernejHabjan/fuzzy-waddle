import {
  ChangeDetectorRef,
  Component,
  inject,
  signal,
  type OnDestroy,
  type OnInit,
  ChangeDetectionStrategy
} from "@angular/core";
import {
  ProbableWaffleGameInstance,
  type ProbableWaffleGameInstanceData,
  ProbableWaffleUserInfo,
  type ReplayViewerSettings,
  type ObserverPlayerOverview
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleCommunicatorService } from "../../communicators/probable-waffle-communicator.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { AvatarProviderService } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service";
import type { ProbableWaffleGameData } from "@fuzzy-waddle/probable-waffle-phaser/core/probable-waffle-game-data";
import { probableWaffleGameConfig } from "@fuzzy-waddle/probable-waffle-phaser/world/const/game-config";
import { GameInstanceClientService } from "../../communicators/game-instance-client.service";
import { GameContainerComponent } from "@fuzzy-waddle/platform-game-host/game-container/game-container.component";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { Subscription } from "rxjs";
import { OptionsService } from "../options/options.service";
import { AchievementService } from "../../services/achievement/achievement.service";
import { GameSaveService } from "../../services/game-save/game-save.service";
import { environment } from "@fuzzy-waddle/environments/environment";
import { ReplayControlsComponent } from "./replay-controls.component";
import { ObserverOverviewComponent } from "./observer-overview.component";
import { DebugToolsPanelComponent } from "../debug-tools/debug-tools-panel.component";
import type { Game, Types } from "phaser";
import {
  clearMultiplayerBrowserTestHost,
  multiplayerBrowserTestRequested,
  publishMultiplayerBrowserTestHost
} from "./ai-multiplayer-browser-test-host";

@Component({
  templateUrl: "./probable-waffle-game.component.html",
  imports: [GameContainerComponent, DebugToolsPanelComponent, ReplayControlsComponent, ObserverOverviewComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: AngularHost.contentFlexFullHeight.class + " position-relative" }
})
export class ProbableWaffleGameComponent implements OnInit, OnDestroy {
  protected readonly showDebugTools = !environment.production;
  protected readonly gameplayVisible = signal(false);
  protected readonly observerOverview = signal<readonly ObserverPlayerOverview[]>([]);
  protected gameConfig?: Types.Core.GameConfig;
  protected gameData?: ProbableWaffleGameData;
  protected replayArchive?: ProbableWaffleGameInstanceData;
  protected readonly replayWorld = signal<ProbableWaffleGameData | undefined>(undefined);
  private sceneEventsSubscription?: Subscription;

  private readonly gameInstanceClientService = inject(GameInstanceClientService);
  private readonly communicatorService = inject(ProbableWaffleCommunicatorService);
  private readonly authService = inject(AuthService);
  private readonly avatarProviderService = inject(AvatarProviderService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly optionsService = inject(OptionsService);
  private readonly achievementService = inject(AchievementService);
  private readonly gameSaveService = inject(GameSaveService);
  private refreshSubscription?: Subscription;
  private multiplayerTestGame?: Game;

  hasActiveGame(): boolean {
    return this.gameInstanceClientService.gameInstance !== undefined;
  }

  leaveCurrentMatch(): Promise<void> {
    return this.gameInstanceClientService.leaveCurrentMatch();
  }

  ngOnInit(): void {
    void this.optionsService.init();
    this.setData();
    this.sceneEventsSubscription = this.communicatorService.allScenes.subscribe((event) => {
      if (event.name === "replay.rewind") this.rebuildReplay(event.data);
      if (event.name === "observer.overview") this.observerOverview.set(event.data);
      if (event.name === "gameplay.visibilityChanged") {
        this.gameplayVisible.set(event.data.visible);
        if (!event.data.visible) this.observerOverview.set([]);
      }
    });

    this.refreshSubscription = this.gameInstanceClientService.gameInstanceToGameComponentCommunicator.subscribe(
      (data) => {
        if (data === "refresh") {
          this.gameplayVisible.set(false);
          this.observerOverview.set([]);
          this.clearMultiplayerTestHost();
          this.gameData = undefined;
          this.cdr.detectChanges();
          setTimeout(() => {
            this.setData();
            this.cdr.detectChanges();
          }, 50);
        }
      }
    );
  }

  private setData() {
    const gameInstance = this.gameInstanceClientService.gameInstance;
    if (!gameInstance) return;

    // Derive seed from rndSeed for deterministic lock-stepping
    const seed = gameInstance.gameInstanceMetadata.data.rndSeed;
    const configuredPostBoot = probableWaffleGameConfig.callbacks?.postBoot;

    // Create game config with seed
    this.gameConfig = {
      ...probableWaffleGameConfig,
      seed: [seed.toString()],
      ...(multiplayerBrowserTestRequested()
        ? {
            callbacks: {
              ...probableWaffleGameConfig.callbacks,
              postBoot: (game: Game) => {
                configuredPostBoot?.(game);
                this.multiplayerTestGame = game;
                publishMultiplayerBrowserTestHost(game);
              }
            }
          }
        : {})
    };

    this.gameData = {
      gameInstance,
      communicator: this.communicatorService,
      components: [this.optionsService, this.achievementService, this.gameSaveService],
      user: new ProbableWaffleUserInfo(this.authService.userId, this.gameInstanceClientService.currentPlayerNumber),
      avatarProvider: this.avatarProviderService
    } as const;

    if (gameInstance.gameInstanceMetadata.isReplay()) {
      this.replayArchive ??= structuredClone(gameInstance.data);
      this.replayWorld.set(this.gameData);
    }
  }

  private rebuildReplay(settings: ReplayViewerSettings): void {
    const currentWorld = this.replayWorld();
    if (!currentWorld || !this.replayArchive) return;
    this.gameplayVisible.set(false);
    this.observerOverview.set([]);
    this.clearMultiplayerTestHost();
    // Route local gameplay events to the same restored instance the new canvas simulates.
    const archiveData = structuredClone(this.replayArchive);
    if (settings.keyframeTick !== undefined) {
      const keyframe = archiveData.gameInstanceMetadataData?.startOptions.replayData?.keyframes?.find(
        (candidate) => candidate.tick === settings.keyframeTick
      );
      if (keyframe && archiveData.gameInstanceMetadataData) {
        archiveData.gameStateData = structuredClone(keyframe.gameStateData);
        delete archiveData.gameStateData.pendingCommandBatches;
        archiveData.players = structuredClone(keyframe.players);
        archiveData.gameInstanceMetadataData.startOptions = {
          ...archiveData.gameInstanceMetadataData.startOptions,
          loadFromSave: true
        };
      }
    }
    const gameInstance = new ProbableWaffleGameInstance(archiveData);
    this.gameInstanceClientService.gameInstance = gameInstance;
    this.replayWorld.set({
      ...currentWorld,
      gameInstance,
      replayViewer: settings
    });
  }

  ngOnDestroy(): void {
    this.refreshSubscription?.unsubscribe();
    this.sceneEventsSubscription?.unsubscribe();
    this.clearMultiplayerTestHost();
  }

  private clearMultiplayerTestHost(): void {
    clearMultiplayerBrowserTestHost(this.multiplayerTestGame);
    this.multiplayerTestGame = undefined;
  }
}
