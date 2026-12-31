import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import PreloadBarUpdaterScript from "@fuzzy-waddle/platform-game-host/phaser/script-nodes/PreloadBarUpdaterScript";
/* START-USER-IMPORTS */
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import type { Subscription } from "rxjs";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getCommunicator } from "../../../data/scene-data";
import { ReadyBarrier } from "../../services/multiplayer/ready-barrier.service";
import { AOTA_LOGO_ATLAS_KEY, AotaLogo } from "../../../prefabs/gui/AotaLogo";
import { CampaignLoadingView } from "./campaign-loading-view";
import { buildLoadingScreenModel, type LoadingScreenModel } from "./loading-screen-model";
import { MatchLoadingView } from "./match-loading-view";
/* END-USER-IMPORTS */

export default class PreloadProbableWaffle extends ProbableWaffleScene {
  constructor() {
    super("PreloadProbableWaffle");

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  editorCreate(): void {
    // progressBar
    const progressBar = this.add.rectangle(553.0120849609375, 361, 256, 20);
    progressBar.setOrigin(0, 0);
    progressBar.isFilled = true;
    progressBar.fillColor = 14737632;

    // preloadUpdater
    new PreloadBarUpdaterScript(progressBar);

    // progressBarBg
    const progressBarBg = this.add.rectangle(553.0120849609375, 361, 256, 20);
    progressBarBg.setOrigin(0, 0);
    progressBarBg.fillColor = 14737632;
    progressBarBg.isStroked = true;

    // loadingText
    const loadingText = this.add.text(552.0120849609375, 329, "", {});
    loadingText.text = "Loading...";
    loadingText.setStyle({ color: "#e0e0e0", fontFamily: "disposabledroid", fontSize: "40px", resolution: 10 });

    this.progressBar = progressBar;
    this.progressBarBg = progressBarBg;
    this.loadingText = loadingText;

    this.events.emit("scene-awake");
  }

  private progressBar!: Phaser.GameObjects.Rectangle;
  private progressBarBg!: Phaser.GameObjects.Rectangle;
  private loadingText!: Phaser.GameObjects.Text;

  /* START-USER-CODE */

  private loadingModel?: LoadingScreenModel;
  private campaignView?: CampaignLoadingView;
  private matchView?: MatchLoadingView;
  private aotaLogo?: AotaLogo;
  private readonly loadingSubscriptions: Subscription[] = [];
  private hasStartedMapScene = false;
  private awaitingCampaignContinue = false;
  private isWaitingForPeers = false;
  private isStartingMatch = false;
  private launchedMapSceneKey?: string;

  override preload() {
    this.hasStartedMapScene = false;
    this.awaitingCampaignContinue = false;
    this.isWaitingForPeers = false;
    this.isStartingMatch = false;
    this.launchedMapSceneKey = undefined;

    const mapInfo = this.mapInfo;
    if (!mapInfo?.loader) {
      throw new Error(
        "Probable Waffle cannot preload because the game instance has no valid map. Configure gameMode.map before navigating to the game."
      );
    }

    this.loadingModel = buildLoadingScreenModel(this.baseGameData.gameInstance, mapInfo);
    if (this.loadingModel.mode === "campaign") {
      this.campaignView = new CampaignLoadingView(this, this.loadingModel);
    } else {
      this.matchView = new MatchLoadingView(this, this.loadingModel);
    }

    this.editorCreate();
    this.progressBarBg.setDepth(10);
    this.progressBar.setDepth(11);
    this.loadingText.setDepth(12);
    this.loadingText.setFontSize(22);

    if (this.textures?.exists(AOTA_LOGO_ATLAS_KEY)) {
      this.aotaLogo = this.add.existing(new AotaLogo(this, 0, 0));
      this.aotaLogo.setOrigin(1, 0).setDepth(12);
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanupLoadingScreen, this);
    this.loadingSubscriptions.push(this.onResize.subscribe(() => this.center()));
    this.load.on(Phaser.Loader.Events.PROGRESS, this.handleLoadProgress, this);

    if (this.loadingModel.isNetworkedMultiplayer) {
      this.subscribeToPeerReadiness();
    }

    this.center();

    this.load.pack("asset-pack", "assets/probable-waffle/asset-packers/asset-pack-probable-waffle.json");
    this.load.pack(
      "asset-pack-tivara-magician-male",
      "assets/probable-waffle/asset-packers/asset-pack-tivara-magician-male.json"
    );
    if (this.loadingModel.mode === "campaign" || mapInfo.loader.mapSceneKey === "MapRiverCrossing") {
      this.load.pack(
        "asset-pack-campaign-maurai",
        "assets/probable-waffle/asset-packers/asset-pack-campaign-maurai.json"
      );
      this.load.pack(
        "asset-pack-campaign-garunn",
        "assets/probable-waffle/asset-packers/asset-pack-campaign-garunn.json"
      );
      this.load.pack(
        "asset-pack-campaign-sivra",
        "assets/probable-waffle/asset-packers/asset-pack-campaign-sivra.json"
      );
      this.load.pack(
        "asset-pack-campaign-skardin",
        "assets/probable-waffle/asset-packers/asset-pack-campaign-skardin.json"
      );
    }
    this.load.pack(
      "asset-pack-map",
      "assets/probable-waffle/asset-packers/maps/" + mapInfo.loader.mapLoaderAssetPackPath
    );
  }

  center() {
    const width = this.cameras.main.width;
    const height = this.cameras.main.height;

    this.campaignView?.layout(width, height);
    this.matchView?.layout(width, height);

    const compact = width < 760 || height < 460;
    this.loadingText.setFontSize(compact ? 16 : 22);
    const barWidth = this.progressBarBg.width;
    const barHeight = this.progressBarBg.height;
    const barX = Math.round(width / 2 - barWidth / 2);
    const barY = Math.round(height - barHeight - 28);

    this.progressBar.x = barX;
    this.progressBar.y = barY;
    this.progressBarBg.x = barX;
    this.progressBarBg.y = barY;

    this.loadingText.x = Math.round(width / 2 - this.loadingText.width / 2);
    this.loadingText.y = barY - this.loadingText.height - 8;

    if (this.aotaLogo) {
      const outerMarginX = Math.max(24, Math.min(72, Math.round(width * 0.055)));
      const contentWidth = Math.min(1180, width - outerMarginX * 2);
      const rightEdge = Math.round((width + contentWidth) / 2);
      const headerY = Math.max(22, Math.round(height * 0.05));

      this.aotaLogo.setVisible(!compact).setScale(1.75);
      this.aotaLogo.setPosition(rightEdge, headerY + 4);
    }
  }

  override create() {
    const model = this.loadingModel;
    if (model?.requiresContinueToStart && this.campaignView) {
      this.enterCampaignContinueGate();
      return;
    }

    if (model?.isNetworkedMultiplayer && this.matchView) {
      this.enterMultiplayerSyncWait();
      return;
    }

    this.startMapScene();
  }

  private enterCampaignContinueGate(): void {
    this.awaitingCampaignContinue = true;
    this.progressBar.setVisible(false);
    this.progressBarBg.setVisible(false);
    this.loadingText.setVisible(false);
    this.campaignView?.showContinuePrompt(() => this.handleContinuePressed());
    this.input.keyboard?.once("keydown-SPACE", this.handleContinuePressed, this);
  }

  private handleContinuePressed(): void {
    if (!this.awaitingCampaignContinue) {
      return;
    }
    this.awaitingCampaignContinue = false;
    this.startMapScene();
  }

  private subscribeToPeerReadiness(): void {
    const communicator = getCommunicator(this);
    if (!communicator.playerChanged) {
      return;
    }
    this.loadingSubscriptions.push(
      communicator.playerChanged.on.subscribe((event) => {
        if (event.property !== ReadyBarrier.READY_PROPERTY) return;
        const key = event.emitterUserId
          ? `user:${event.emitterUserId}`
          : event.data.playerNumber !== undefined
            ? `player:${event.data.playerNumber}`
            : null;
        if (!key) return;
        this.matchView?.setPlayerReady(key);
        if (this.isWaitingForPeers) {
          this.updateMultiplayerWaitingLabel();
        }
      })
    );
  }

  private enterMultiplayerSyncWait(): void {
    const communicator = getCommunicator(this);
    const currentSessionState = this.baseGameData.gameInstance.gameInstanceMetadata.data.sessionState;
    if (
      !communicator.gameInstanceMetadataChanged ||
      currentSessionState === GameSessionState.InProgress ||
      currentSessionState === GameSessionState.ToScoreScreen ||
      currentSessionState === GameSessionState.Stopped
    ) {
      this.startMapScene();
      return;
    }

    this.isWaitingForPeers = true;
    this.isStartingMatch = currentSessionState === GameSessionState.StartingTheGame;

    const localReadyKey = this.getLocalReadyKey();
    if (localReadyKey) {
      this.matchView?.setPlayerReady(localReadyKey);
    }
    this.updateMultiplayerWaitingLabel();

    this.loadingSubscriptions.push(
      communicator.gameInstanceMetadataChanged.on.subscribe((event) => {
        if (event.property !== "sessionState") return;
        if (event.data.sessionState === GameSessionState.StartingTheGame) {
          this.isStartingMatch = true;
          this.updateMultiplayerWaitingLabel();
          return;
        }
        if (
          event.data.sessionState === GameSessionState.InProgress ||
          event.data.sessionState === GameSessionState.ToScoreScreen ||
          event.data.sessionState === GameSessionState.Stopped
        ) {
          this.scene.stop();
        }
      })
    );

    // Launch the map scene behind PreloadProbableWaffle so ReadyBarrier runs while the loading screen stays visible.
    this.hasStartedMapScene = true;
    this.launchedMapSceneKey = this.mapInfo.loader.mapSceneKey;
    const mapScene = this.scene.get(this.launchedMapSceneKey);
    mapScene?.events.once(Phaser.Scenes.Events.CREATE, this.keepOnTop, this);
    this.scene.launch(this.launchedMapSceneKey);
    this.keepOnTop();
  }

  private keepOnTop(): void {
    this.scene.bringToTop("PreloadProbableWaffle");
  }

  private updateMultiplayerWaitingLabel(): void {
    if (!this.matchView) return;
    const ready = this.matchView.readyHumanCount;
    const total = this.matchView.totalHumanCount;
    const label =
      this.isStartingMatch || total <= 1 ? "Starting match..." : `Waiting for players (${ready}/${total})...`;
    this.loadingText.setText(label);
    this.loadingText.x = Math.round(this.cameras.main.width / 2 - this.loadingText.width / 2);
  }

  private getLocalReadyKey(): string | null {
    if (this.userId) {
      return `user:${this.userId}`;
    }
    const playerNumber = this.playerOrNull?.playerNumber;
    return playerNumber !== undefined ? `player:${playerNumber}` : null;
  }

  private startMapScene(): void {
    if (this.hasStartedMapScene) {
      return;
    }
    this.hasStartedMapScene = true;
    this.scene.start(this.mapInfo.loader.mapSceneKey);
  }

  private handleLoadProgress(value: number): void {
    const percent = Math.round(value * 100);
    this.loadingText.setText(`Loading... ${percent}%`);
    this.loadingText.x = Math.round(this.cameras.main.width / 2 - this.loadingText.width / 2);
  }

  private cleanupLoadingScreen(): void {
    this.awaitingCampaignContinue = false;
    this.isWaitingForPeers = false;
    this.isStartingMatch = false;
    if (this.launchedMapSceneKey) {
      this.scene.get(this.launchedMapSceneKey)?.events.off(Phaser.Scenes.Events.CREATE, this.keepOnTop, this);
      this.launchedMapSceneKey = undefined;
    }
    this.load.off(Phaser.Loader.Events.PROGRESS, this.handleLoadProgress, this);
    this.input.keyboard?.off("keydown-SPACE", this.handleContinuePressed, this);
    this.loadingSubscriptions.forEach((subscription) => subscription.unsubscribe());
    this.loadingSubscriptions.length = 0;
    this.campaignView?.destroy();
    this.campaignView = undefined;
    this.matchView?.destroy();
    this.matchView = undefined;
    this.aotaLogo?.destroy();
    this.aotaLogo = undefined;
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
