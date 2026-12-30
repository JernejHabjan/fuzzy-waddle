import Phaser from "phaser";
// You can write more code here
/* START OF COMPILED CODE */
import ActorActions from "../../../prefabs/gui/buttons/ActorActions";
import ActorInfoContainer from "../../../prefabs/gui/labels/ActorInfoContainer";
import Minimap from "../../../prefabs/gui/Minimap";
import GameActions from "../../../prefabs/gui/buttons/GameActions";
import Resources from "../../../prefabs/gui/labels/Resources";
import GameSpeedModifier from "../../../prefabs/gui/buttons/GameSpeedModifier";
import HudMessages from "../../../prefabs/gui/labels/HudMessages";
import GroupContainer from "../../../prefabs/gui/labels/GroupContainer";
import IdleWorkersButton from "../../../prefabs/gui/buttons/IdleWorkersButton";
import ChatButton from "../../../prefabs/gui/buttons/ChatButton";
import ChatNotification from "../../../prefabs/gui/labels/ChatNotification";
import DayNightClockLabel from "../../../prefabs/gui/labels/DayNightClockLabel";
import CampaignObjectivesHud from "../../../prefabs/gui/campaign/CampaignObjectivesHud";
import CampaignCinematicHud from "../../../prefabs/gui/campaign/CampaignCinematicHud";
/* START-USER-IMPORTS */
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { HudGameState } from "../../../hud/hud-game-state";
import { HudElementVisibilityHandler } from "../../../hud/hud-element-visibility.handler";
import { CursorHandler } from "../../../player/human-controller/cursor.handler";
import { MultiSelectionHandler } from "../../../player/human-controller/multi-selection.handler";
import { ProbableWaffleGameInstanceType, ProbableWafflePlayerType } from "@fuzzy-waddle/probable-waffle-protocol";
import { getGameObjectBounds } from "../../../data/game-object-helper";
import { filter, first, Subscription } from "rxjs";
import { environment } from "@fuzzy-waddle/environments/environment";
import ConfirmationDialog from "../../../prefabs/gui/dialogs/ConfirmationDialog";
import SurrenderDialog from "../../../prefabs/gui/SurrenderDialog";
import { getCurrentPlayerNumber, getPlayer, getPlayers } from "../../../data/scene-data";
import { ConnectionRecoveryService } from "../../services/recovery/connection-recovery.service";
import type { CampaignMissionDirector } from "../../../campaign/campaign-mission-director";
import CampaignDeveloperPanel from "../../../prefabs/gui/campaign/CampaignDeveloperPanel";
import HudDiagnostics from "../../../prefabs/gui/labels/HudDiagnostics";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { MinimapSignalController } from "../../../player/human-controller/minimap-signal-controller";
import { getSceneInitializers, getSceneService } from "../../services/scene-component-helpers";
import { resolveHudElementVisibility } from "./hud-visibility-state";
import { FlatViewService } from "../../services/flat-view/flat-view.service";
import { resolveHudFactionSkin } from "../../../prefabs/gui/hud-faction-skin";
import MatchTimerLabel from "../../../prefabs/gui/labels/MatchTimerLabel";
/* END-USER-IMPORTS */

export default class HudProbableWaffle extends ProbableWaffleScene {
  constructor() {
    super("HudProbableWaffle");

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  /**
   * Builds the editor-authored HUD composition and registers campaign HUD prefabs alongside existing skirmish surfaces.
   * It keeps the paired scene asset as the source of layout structure and delegates runtime state to projection stores.
   */
  editorCreate(): void {
    // actor_actions_container
    const actor_actions_container = new ActorActions(this, 1280, 720);
    this.add.existing(actor_actions_container);

    // actor_info_container
    const actor_info_container = new ActorInfoContainer(this, 1024, 720);
    this.add.existing(actor_info_container);
    actor_info_container.scaleX = 2.2;
    actor_info_container.scaleY = 2.2;

    // minimap_container
    const minimap_container = new Minimap(this, 0, 720);
    this.add.existing(minimap_container);

    // game_actions_container
    const game_actions_container = new GameActions(this, 1280, 2);
    this.add.existing(game_actions_container);

    // resources_container
    const resources_container = new Resources(this, 16, 17);
    this.add.existing(resources_container);

    // gameSpeedModifier
    const gameSpeedModifier = new GameSpeedModifier(this, 13, 486);
    this.add.existing(gameSpeedModifier);

    // hudMessages
    const hudMessages = new HudMessages(this, 6, 472);
    this.add.existing(hudMessages);
    hudMessages.setStyle({});

    // groupContainer
    const groupContainer = new GroupContainer(this, 552, 541);
    this.add.existing(groupContainer);

    // idleWorkersButton
    const idleWorkersButton = new IdleWorkersButton(this, 13, 520);
    this.add.existing(idleWorkersButton);

    // chatButton
    const chatButton = new ChatButton(this, 386, 489);
    this.add.existing(chatButton);

    // chatNotification
    const chatNotification = new ChatNotification(this, 7, 434);
    this.add.existing(chatNotification);

    // dayNightClockLabel
    const dayNightClockLabel = new DayNightClockLabel(this, 13, 692);
    this.add.existing(dayNightClockLabel);

    // campaignObjectivesHud
    const campaignObjectivesHud = new CampaignObjectivesHud(this, 920, 70);
    this.add.existing(campaignObjectivesHud);

    // campaignCinematicHud
    const campaignCinematicHud = new CampaignCinematicHud(this, 0, 0);
    this.add.existing(campaignCinematicHud);

    // hudDiagnostics
    const hudDiagnostics = new HudDiagnostics(this, 1264, 92);
    this.add.existing(hudDiagnostics);

    // confirmationDialog
    const confirmationDialog = new ConfirmationDialog(this, 640, 360);
    this.add.existing(confirmationDialog);

    // surrenderDialog
    const surrenderDialog = new SurrenderDialog(this, 640, 360);
    this.add.existing(surrenderDialog);

    // lists
    const hudElements: Array<any> = [];

    this.actor_actions_container = actor_actions_container;
    this.actor_info_container = actor_info_container;
    this.minimap_container = minimap_container;
    this.game_actions_container = game_actions_container;
    this.resources_container = resources_container;
    this.gameSpeedModifier = gameSpeedModifier;
    this.hudMessages = hudMessages;
    this.groupContainer = groupContainer;
    this.idleWorkersButton = idleWorkersButton;
    this.chatButton = chatButton;
    this.chatNotification = chatNotification;
    this.dayNightClockLabel = dayNightClockLabel;
    this.campaignObjectivesHud = campaignObjectivesHud;
    this.campaignCinematicHud = campaignCinematicHud;
    this.hudDiagnostics = hudDiagnostics;
    this.confirmationDialog = confirmationDialog;
    this.surrenderDialog = surrenderDialog;
    this.hudElements = hudElements;

    this.events.emit("scene-awake");
  }

  public actor_actions_container!: ActorActions;
  private actor_info_container!: ActorInfoContainer;
  private minimap_container!: Minimap;
  private game_actions_container!: GameActions;
  private resources_container!: Resources;
  private gameSpeedModifier!: GameSpeedModifier;
  private hudMessages!: HudMessages;
  private groupContainer!: GroupContainer;
  private idleWorkersButton!: IdleWorkersButton;
  private chatButton!: ChatButton;
  private chatNotification!: ChatNotification;
  private dayNightClockLabel!: DayNightClockLabel;
  private campaignObjectivesHud!: CampaignObjectivesHud;
  private campaignCinematicHud!: CampaignCinematicHud;
  private hudDiagnostics!: HudDiagnostics;
  public confirmationDialog!: ConfirmationDialog;
  public surrenderDialog!: SurrenderDialog;
  private hudElements!: Array<any>;

  /* START-USER-CODE */
  private saveGameSubscription?: Subscription;
  private shutdownSubscription?: Subscription;
  private campaignDebugToggleSubscription?: Subscription;
  private readonly actorInfoSmallScreenBreakpoint = 1200;
  private readonly dayNightClockBottomMargin = 14;
  private cursorHandler?: CursorHandler;
  private connectionRecovery?: ConnectionRecoveryService;
  private campaignUiSuppressed = false;
  private observerViewActive = false;
  private campaignObjectivesReady = false;
  private hudCreated = false;
  private factionSkinSubscription?: Subscription;
  private campaignDeveloperPanel?: CampaignDeveloperPanel;
  private campaignMissionDirector?: CampaignMissionDirector;
  private campaignUiInitializationScheduled = false;
  private minimapSignalButton?: Phaser.GameObjects.Container;
  private minimapSignalButtonBg?: Phaser.GameObjects.NineSlice;
  private minimapSignalTooltip?: Phaser.GameObjects.Text;
  private flatViewButton?: Phaser.GameObjects.Container;
  private flatViewButtonBg?: Phaser.GameObjects.NineSlice;
  private flatViewTooltip?: Phaser.GameObjects.Text;
  private flatViewSubscription?: Subscription;
  private flatViewInitSubscription?: Subscription;
  private matchTimerLabel?: MatchTimerLabel;

  probableWaffleScene?: ProbableWaffleScene;
  override preload() {
    this.load.pack("asset-pack-gui", "assets/probable-waffle/asset-packers/asset-pack-probable-waffle-gui.json");
  }

  override create() {
    this.observerViewActive = Boolean(this.probableWaffleScene?.isSpectator);
    this.hudCreated = true;
    this.editorCreate();
    this.minimap_container.add([this.gameSpeedModifier, this.idleWorkersButton, this.chatButton]);
    // The campaign director clears selection when it changes the controlled player.
    this.factionSkinSubscription = this.communicator.allScenes
      .pipe(filter((event) => event.name === "selection.deselect"))
      .subscribe(() => this.refreshFactionSkin());

    this.resources_container.setScenarioPresentationPolicy(
      this.probableWaffleScene?.baseGameData.gameInstance.gameMode?.data.scenarioPresentation
    );

    // resize the scene to match the screen size
    this.scale.on("resize", this.resize, this);
    this.resize({ height: this.scale.height, width: this.scale.width });

    new HudGameState(this, this.probableWaffleScene!);
    new HudElementVisibilityHandler(this, this.hudElements);
    this.cursorHandler = new CursorHandler(this);
    this.sceneGameData.components.push(new MultiSelectionHandler(this, this.probableWaffleScene!), this.cursorHandler);

    this.minimap_container.initializeWithParentScene(this.probableWaffleScene!, this);

    this.hudMessages.setup(this.probableWaffleScene!);

    this.idleWorkersButton.setup(this.probableWaffleScene!);
    this.dayNightClockLabel.initializeWithParentScene(this.probableWaffleScene!);
    this.matchTimerLabel = new MatchTimerLabel(this, this.scale.width / 2, 26);
    this.add.existing(this.matchTimerLabel);
    this.matchTimerLabel.initializeWithParentScene(this.probableWaffleScene!);
    this.chatNotification.initializeWithParentScene(this.probableWaffleScene!, this.chatButton);
    this.hudDiagnostics.setup(this.probableWaffleScene!);
    this.createMinimapSignalButton();
    this.createFlatViewButton();
    this.bindFlatViewService();
    this.updatePositionOfUiElements();

    // Initialize cursor handler with main scene for hover detection
    if (this.probableWaffleScene && this.cursorHandler) {
      this.cursorHandler.initializeWithMainScene(this.probableWaffleScene);
    }
  }

  initializeWithParentScene(probableWaffleScene: ProbableWaffleScene) {
    this.probableWaffleScene = probableWaffleScene;
    this.observerViewActive = probableWaffleScene.isSpectator;
    if (this.hudCreated && this.resources_container?.scene) {
      this.resources_container.setScenarioPresentationPolicy(
        probableWaffleScene.baseGameData.gameInstance.gameMode?.data.scenarioPresentation
      );
      this.matchTimerLabel?.initializeWithParentScene(probableWaffleScene);
      this.applyHudVisibility();
    }
    this.bindFlatViewService();
    this.subscribeToSaveGameEvent();
    this.subscribeToSceneShutdown();

    this.connectionRecovery?.destroy();
    this.connectionRecovery = new ConnectionRecoveryService();
    this.connectionRecovery.init(this, probableWaffleScene);

    // Initialize cursor handler with main scene if it was created before the parent scene was set
    if (this.cursorHandler) {
      this.cursorHandler.initializeWithMainScene(probableWaffleScene);
    }

    this.initializeCampaignUiWhenSceneReady();
  }

  displayMinimapSignal(tile: Vector2Simple, color: number): void {
    this.minimap_container.displaySignal(tile, color);
  }

  refreshMinimapSignalButton(): void {
    this.applyHudVisibility();
  }

  /** Switches only local presentation after the player has been eliminated. */
  enterObserverView(): void {
    this.observerViewActive = true;
    this.applyHudVisibility();
  }

  initializeCampaignObjectives(director: CampaignMissionDirector): void {
    this.campaignMissionDirector = director;
    this.initializeCampaignUiWhenSceneReady();
  }

  initializeCampaignPresentation(director: CampaignMissionDirector): void {
    this.campaignMissionDirector = director;
    this.initializeCampaignUiWhenSceneReady();
  }

  /**
   * Campaign HUD children are created asynchronously when the HUD scene starts.
   * Wait for the parent scene's bootstrap signal before touching those children.
   */
  private initializeCampaignUiWhenSceneReady(): void {
    if (!this.probableWaffleScene || !this.campaignMissionDirector || this.campaignUiInitializationScheduled) return;

    this.campaignUiInitializationScheduled = true;
    this.events.once("scene-awake", this.setupCampaignUi, this);
  }

  private setupCampaignUi(): void {
    const director = this.campaignMissionDirector;
    if (!director) return;

    this.campaignObjectivesReady = true;
    this.campaignObjectivesHud.setup(director);
    this.campaignCinematicHud.setup(director);
    if (!environment.production) {
      if (!this.campaignDeveloperPanel) {
        this.campaignDeveloperPanel = new CampaignDeveloperPanel(this);
        this.add.existing(this.campaignDeveloperPanel);
      }
      this.campaignDeveloperPanel.setup(director);
      this.campaignDebugToggleSubscription?.unsubscribe();
      this.campaignDebugToggleSubscription = this.communicator.allScenes
        .pipe(filter((event) => event.name === "debug-tools.toggle-campaign-panel"))
        .subscribe((event) => {
          if (event.name === "debug-tools.toggle-campaign-panel") {
            this.campaignDeveloperPanel?.setPanelVisible(event.data.visible);
          }
        });
    }
    this.applyHudVisibility();
  }

  setCampaignUiSuppressed(suppressed: boolean): void {
    this.campaignUiSuppressed = suppressed;
    this.applyHudVisibility();
  }

  private applyHudVisibility() {
    if (!this.hudCreated || !this.resources_container?.scene) return;
    this.refreshFactionSkin();

    const nrOfRemainingHumanPlayers = this.probableWaffleScene
      ? getPlayers(this.probableWaffleScene).filter(
          (p) =>
            p.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.Human &&
            !p.playerController.data.leftOrKilled
        ).length
      : 0;

    const state = resolveHudElementVisibility({
      campaignUiSuppressed: this.campaignUiSuppressed,
      isObserverView: this.observerViewActive || Boolean(this.probableWaffleScene?.isSpectator),
      hasVisibleResources: this.resources_container.hasVisibleEntries(),
      sceneWidth: this.scale.width,
      actorInfoSmallScreenBreakpoint: this.actorInfoSmallScreenBreakpoint,
      minimapHideBreakpoint: this.minimap_container.minimapHideBreakpoint,
      isSinglePlayerSpeedSupported:
        this.gameType === ProbableWaffleGameInstanceType.InstantGame ||
        this.gameType === ProbableWaffleGameInstanceType.Replay ||
        this.gameType === ProbableWaffleGameInstanceType.Skirmish,
      isChatSupported:
        (this.gameType === ProbableWaffleGameInstanceType.Matchmaking ||
          this.gameType === ProbableWaffleGameInstanceType.SelfHosted) &&
        nrOfRemainingHumanPlayers > 1,
      hasCampaignObjectives: this.campaignObjectivesReady
    });

    this.actor_actions_container.setVisible(state.elements.actorActions);
    this.actor_info_container.setVisible(state.elements.actorInfo);
    this.minimap_container.setVisible(state.elements.minimap);
    this.game_actions_container.setVisible(state.elements.gameActions);
    this.resources_container.setVisible(state.elements.resources);
    this.gameSpeedModifier.setVisible(state.elements.gameSpeedModifier);
    this.hudMessages.setVisible(state.elements.hudMessages);
    this.groupContainer.setVisible(state.elements.groupContainer);
    this.idleWorkersButton.setVisible(state.elements.idleWorkersButton);
    this.chatButton.setVisible(state.elements.chatButton);
    this.campaignObjectivesHud.setPresentationVisible(state.elements.campaignObjectives);
    this.dayNightClockLabel.setSuppressed(state.suppressDynamicOverlays);
    this.matchTimerLabel?.setSuppressed(state.suppressDynamicOverlays);
    this.chatNotification.setSuppressed(state.suppressDynamicOverlays);

    const minimapSignalController = this.probableWaffleScene
      ? getSceneService(this.probableWaffleScene, MinimapSignalController)
      : undefined;
    const showMinimapSignalButton =
      state.elements.chatButton && !this.observerViewActive && minimapSignalController?.isAvailable() === true;
    this.minimapSignalButton?.setVisible(showMinimapSignalButton);
    if (showMinimapSignalButton && this.minimapSignalButton) {
      const onCooldown = minimapSignalController?.isOnCooldown() === true;
      this.minimapSignalButton.setAlpha(onCooldown ? 0.45 : 1);
      if (minimapSignalController?.isArmed()) {
        this.minimapSignalButtonBg?.setTint(0xffe08a);
      } else {
        this.minimapSignalButtonBg?.clearTint();
      }
    } else {
      this.minimapSignalTooltip?.destroy();
      this.minimapSignalTooltip = undefined;
    }

    this.flatViewButton?.setVisible(state.elements.flatViewButton);
    if (state.elements.flatViewButton) {
      this.syncFlatViewButtonVisual();
    } else {
      this.flatViewTooltip?.destroy();
      this.flatViewTooltip = undefined;
    }

    this.positionMinimapToolbar();
  }

  private refreshFactionSkin(): void {
    const scene = this.probableWaffleScene;
    if (!scene) return;
    const playerNumber = this.observerViewActive ? undefined : getCurrentPlayerNumber(scene);
    const faction =
      playerNumber === undefined
        ? undefined
        : getPlayer(scene, playerNumber)?.playerController.data.playerDefinition?.factionType;
    const skin = resolveHudFactionSkin(faction);
    this.minimap_container.setFactionSkin(skin);
    this.actor_info_container.setFactionSkin(skin);
    this.actor_actions_container.setFactionSkin(skin);
  }

  private subscribeToSceneShutdown() {
    this.shutdownSubscription?.unsubscribe();
    this.shutdownSubscription = this.onShutdown.subscribe(() => {
      // Emit event to close chat modal when leaving the game
      this.communicator.allScenes.emit({
        name: "hud-scene-shutdown",
        data: undefined
      });
      this.scale.off("resize", this.resize, this);
      this.events.off("scene-awake", this.setupCampaignUi, this);
      this.saveGameSubscription?.unsubscribe();
      this.saveGameSubscription = undefined;
      this.shutdownSubscription?.unsubscribe();
      this.shutdownSubscription = undefined;
      this.campaignDebugToggleSubscription?.unsubscribe();
      this.campaignDebugToggleSubscription = undefined;
      this.flatViewSubscription?.unsubscribe();
      this.flatViewSubscription = undefined;
      this.flatViewInitSubscription?.unsubscribe();
      this.flatViewInitSubscription = undefined;
      this.factionSkinSubscription?.unsubscribe();
      this.factionSkinSubscription = undefined;
      this.hudCreated = false;
      this.campaignUiSuppressed = false;
      this.observerViewActive = false;
      this.campaignObjectivesReady = false;
      this.campaignUiInitializationScheduled = false;
      this.campaignDeveloperPanel = undefined;
      this.campaignMissionDirector = undefined;
      this.minimapSignalTooltip?.destroy();
      this.minimapSignalTooltip = undefined;
      this.minimapSignalButton?.destroy();
      this.minimapSignalButton = undefined;
      this.minimapSignalButtonBg = undefined;
      this.flatViewTooltip?.destroy();
      this.flatViewTooltip = undefined;
      this.flatViewButton?.destroy();
      this.flatViewButton = undefined;
      this.flatViewButtonBg = undefined;
      this.matchTimerLabel?.destroy();
      this.matchTimerLabel = undefined;
      this.connectionRecovery?.destroy();
    });
  }

  private resize(gameSize: { height: number; width: number }) {
    this.cameras.resize(gameSize.width, gameSize.height);
    this.updatePositionOfUiElements();
  }

  /**
   * Repositions HUD elements after viewport/camera changes while preserving safe playfield space and campaign overlays.
   * It updates layout only; objective and cinematic data continue to come from their local projection services.
   */
  private updatePositionOfUiElements() {
    const sceneWidth = this.scale.width;

    // set resources top left
    this.resources_container.x = 10;
    this.resources_container.y = 10;
    this.resources_container.scale = 1;
    this.resources_container.setMobileLayout(sceneWidth <= this.actorInfoSmallScreenBreakpoint);

    // set game actions to top right
    this.game_actions_container.x = this.scale.width - 10;
    this.game_actions_container.y = 10;
    this.game_actions_container.scale = sceneWidth > this.actorInfoSmallScreenBreakpoint ? 2 : 1.5;

    if (this.matchTimerLabel) {
      const isCompact = sceneWidth <= this.actorInfoSmallScreenBreakpoint;
      this.matchTimerLabel.setScale(isCompact ? 0.85 : 1);
      this.matchTimerLabel.setPosition(this.scale.width / 2, isCompact ? 22 : 26);
    }

    // set minimap to bottom left
    this.minimap_container.x = 0;
    this.minimap_container.y = this.scale.height;
    // set width of minimap container to match the minimap
    this.minimap_container.scaleX = sceneWidth > this.minimap_container.minimapSmallScreenBreakpoint ? 1.026 : 0.55;
    this.minimap_container.scaleY = sceneWidth > this.minimap_container.minimapSmallScreenBreakpoint ? 0.953 : 0.55;

    // set actor actions to bottom right
    this.actor_actions_container.x = this.scale.width;
    this.actor_actions_container.y = this.scale.height;
    this.actor_actions_container.scale = sceneWidth > this.actorInfoSmallScreenBreakpoint ? 1 : 0.7;

    // set actor info to bottom center (just left of actor actions)
    const actorActionsWidth = getGameObjectBounds(this.actor_actions_container)!.width;
    this.actor_info_container.x = this.scale.width - actorActionsWidth;
    this.actor_info_container.y = this.scale.height;

    // set groupContainer above actor_info_container on the left side and hide on small devices
    const actorInfoContainerBounds = getGameObjectBounds(this.actor_info_container)!;
    this.groupContainer.x = this.actor_info_container.x - actorInfoContainerBounds.width;
    this.groupContainer.y = this.actor_info_container.y - actorInfoContainerBounds.height;

    const gameActionsHeight = getGameObjectBounds(this.game_actions_container)!.height;
    this.hudDiagnostics.x = this.scale.width - 16;
    this.hudDiagnostics.y = gameActionsHeight + 18;

    this.dayNightClockLabel.scale = sceneWidth > this.actorInfoSmallScreenBreakpoint ? 1 : 0.8;
    this.applyHudVisibility();

    // position surrender dialog in center of screen
    this.surrenderDialog.x = this.scale.width / 2;
    this.surrenderDialog.y = this.scale.height / 2;

    // redraw minimap
    this.minimap_container.redrawMinimap();

    // position confirmation dialog in center of screen
    this.confirmationDialog.x = this.scale.width / 2;
    this.confirmationDialog.y = this.scale.height / 2;
  }

  private get gameType() {
    return this.probableWaffleScene?.baseGameData.gameInstance.gameInstanceMetadata.data.type;
  }

  private positionMinimapToolbar(): void {
    const minimap = this.minimap_container;
    const frame = minimap.getFrameBounds();
    const left = frame.left + 34 * minimap.scaleX;
    const right = frame.right - 34 * minimap.scaleX;
    const top = frame.top + 31 * minimap.scaleY;
    const bottom = frame.bottom - 22 * minimap.scaleY;

    // Bounds include the workers' sleep marks and the chat badge.
    const place = (
      button: Phaser.GameObjects.Container,
      x: number,
      y: number,
      fromRight: boolean,
      fromBottom: boolean
    ) => {
      const bounds = button.getBounds();
      button.x += (x - (fromRight ? bounds.right : bounds.left)) / minimap.scaleX;
      button.y += (y - (fromBottom ? bounds.bottom : bounds.top)) / minimap.scaleY;
      return bounds.width;
    };

    const showClockInMinimap = minimap.visible && this.dayNightClockLabel.visible;
    const dayClockRowHeight = 24 * this.dayNightClockLabel.scaleY;
    place(this.gameSpeedModifier, left, showClockInMinimap ? bottom - dayClockRowHeight : bottom, false, true);
    place(this.idleWorkersButton, right, top, true, false);
    let nextRight = right;
    for (const button of [this.chatButton, this.flatViewButton, this.minimapSignalButton]) {
      if (!button?.visible) continue;
      nextRight -= place(button, nextRight, bottom, true, true) + 6 * minimap.scaleX;
    }

    const overlayY = minimap.visible ? frame.top - 8 : this.scale.height - this.dayNightClockBottomMargin;
    this.dayNightClockLabel.setPosition(showClockInMinimap ? left : 12, showClockInMinimap ? bottom : overlayY);
    const messageY =
      !minimap.visible && this.dayNightClockLabel.visible
        ? overlayY - this.dayNightClockLabel.getBounds().height - 6
        : overlayY;
    this.hudMessages.setPosition(10, messageY);
    this.chatNotification
      .setPosition(10, messageY)
      .setScale(this.scale.width > this.actorInfoSmallScreenBreakpoint ? 1 : 0.7);
  }

  private createMinimapSignalButton(): void {
    const button = this.add.container(0, 0);
    const background = this.add.nineslice(26, 15, "gui", "cryos_mini_gui/buttons/button_small.png", 25, 20, 3, 3, 3, 3);
    background.scaleX = 2.0762647352357817;
    background.scaleY = 1.5492262688240692;
    const label = this.add.text(26, 14, "Signal", {
      color: "#000000ff",
      fontFamily: "disposabledroid",
      fontSize: "16px",
      resolution: 10
    });
    label.setOrigin(0.5, 0.5);
    button.add([background, label]);
    button.setInteractive(new Phaser.Geom.Rectangle(0, 0, 52, 30), Phaser.Geom.Rectangle.Contains);
    button.on(
      Phaser.Input.Events.POINTER_DOWN,
      (_pointer: Phaser.Input.Pointer, _localX: number, _localY: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
      }
    );
    button.on(
      Phaser.Input.Events.POINTER_UP,
      (_pointer: Phaser.Input.Pointer, _localX: number, _localY: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
        getSceneService(this.probableWaffleScene!, MinimapSignalController)?.toggle();
      }
    );
    button.on(Phaser.Input.Events.POINTER_OVER, () => {
      this.minimapSignalTooltip?.destroy();
      const bounds = button.getBounds();
      this.minimapSignalTooltip = this.add.text(
        bounds.right,
        bounds.top - 8,
        "Minimap Signal (Alt+G)\nClick a location, or Alt+click directly.",
        {
          backgroundColor: "#101010e8",
          color: "#ffffffff",
          fontFamily: "disposabledroid",
          fontSize: "13px",
          padding: { x: 6, y: 4 },
          resolution: 10
        }
      );
      this.minimapSignalTooltip.setDepth(20_000).setOrigin(1, 1);
      this.minimapSignalTooltip.setX(Math.max(bounds.right, this.minimapSignalTooltip.width + 8));
    });
    button.on(Phaser.Input.Events.POINTER_OUT, () => {
      this.minimapSignalTooltip?.destroy();
      this.minimapSignalTooltip = undefined;
    });
    this.minimap_container.add(button);
    this.minimapSignalButton = button;
    this.minimapSignalButtonBg = background;
  }

  private createFlatViewButton(): void {
    const button = this.add.container(0, 0);
    const background = this.add.nineslice(26, 15, "gui", "cryos_mini_gui/buttons/button_small.png", 25, 20, 3, 3, 3, 3);
    background.scaleX = 2.0762647352357817;
    background.scaleY = 1.5492262688240692;
    const label = this.add.text(26, 14, "Flat", {
      color: "#000000ff",
      fontFamily: "disposabledroid",
      fontSize: "16px",
      resolution: 10
    });
    label.setOrigin(0.5, 0.5);
    button.add([background, label]);
    button.setInteractive(new Phaser.Geom.Rectangle(0, 0, 52, 30), Phaser.Geom.Rectangle.Contains);
    button.on(
      Phaser.Input.Events.POINTER_DOWN,
      (_pointer: Phaser.Input.Pointer, _localX: number, _localY: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
      }
    );
    button.on(
      Phaser.Input.Events.POINTER_UP,
      (_pointer: Phaser.Input.Pointer, _localX: number, _localY: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
        if (!this.probableWaffleScene) return;
        getSceneService(this.probableWaffleScene, FlatViewService)?.toggle();
      }
    );
    button.on(Phaser.Input.Events.POINTER_OVER, () => {
      this.flatViewTooltip?.destroy();
      const bounds = button.getBounds();
      const tooltip = this.add.text(
        bounds.right,
        bounds.top - 8,
        "Flatten View (Space)\nCollapse buildings, walls, and trees.",
        {
          backgroundColor: "#101010e8",
          color: "#ffffffff",
          fontFamily: "disposabledroid",
          fontSize: "13px",
          padding: { x: 6, y: 4 },
          resolution: 10
        }
      );
      tooltip.setDepth(20_000).setOrigin(1, 1);
      tooltip.setX(Math.max(bounds.right, tooltip.width + 8));
      this.flatViewTooltip = tooltip;
    });
    button.on(Phaser.Input.Events.POINTER_OUT, () => {
      this.flatViewTooltip?.destroy();
      this.flatViewTooltip = undefined;
    });
    this.minimap_container.add(button);
    this.flatViewButton = button;
    this.flatViewButtonBg = background;
  }

  private bindFlatViewService(): void {
    this.flatViewSubscription?.unsubscribe();
    this.flatViewSubscription = undefined;
    this.flatViewInitSubscription?.unsubscribe();
    this.flatViewInitSubscription = undefined;

    if (!this.probableWaffleScene) return;
    if (this.attachFlatViewSubscription()) return;

    this.flatViewInitSubscription = getSceneInitializers(this.probableWaffleScene)
      .sceneInitialized.pipe(
        filter((initialized) => initialized),
        first()
      )
      .subscribe(() => {
        this.attachFlatViewSubscription();
      });
  }

  private attachFlatViewSubscription(): boolean {
    if (!this.probableWaffleScene) return false;
    const flatViewService = getSceneService(this.probableWaffleScene, FlatViewService);
    if (!flatViewService) return false;

    this.flatViewSubscription?.unsubscribe();
    this.flatViewSubscription = flatViewService.isFlattened$.subscribe(() => {
      this.syncFlatViewButtonVisual();
    });
    this.syncFlatViewButtonVisual();
    return true;
  }

  private syncFlatViewButtonVisual(): void {
    if (!this.flatViewButtonBg) return;
    const isFlattened = this.probableWaffleScene
      ? getSceneService(this.probableWaffleScene, FlatViewService)?.isFlattened === true
      : false;
    if (isFlattened) {
      this.flatViewButtonBg.setTint(0xffe08a);
    } else {
      this.flatViewButtonBg.clearTint();
    }
  }

  private subscribeToGameEvent(eventName: string, displayText: string) {
    if (!this.probableWaffleScene) return;

    return this.probableWaffleScene.communicator.allScenes
      .pipe(filter((value) => value.name === eventName))
      .subscribe(() => {
        // wait so saving is done
        setTimeout(() => {
          const text = this.add.text(this.scale.width / 2, this.scale.height / 2, displayText, {
            fontSize: "32px",
            color: "#ffffff",
            backgroundColor: "#000000",
            padding: { x: 20, y: 10 }
          });
          text.setOrigin(0.5);
          // Intentional wall-clock timer for transient HUD toast cleanup.
          this.time.delayedCall(500, () => text.destroy());
        });
      });
  }

  private subscribeToSaveGameEvent() {
    this.saveGameSubscription?.unsubscribe();
    this.saveGameSubscription = this.subscribeToGameEvent("save-game", "Game saved");
  }

  override destroy() {
    this.saveGameSubscription?.unsubscribe();
    this.shutdownSubscription?.unsubscribe();
    this.flatViewSubscription?.unsubscribe();
    this.flatViewInitSubscription?.unsubscribe();
    this.connectionRecovery?.destroy();
    this.minimapSignalButton?.destroy();
    this.minimapSignalTooltip?.destroy();
    this.flatViewButton?.destroy();
    this.flatViewTooltip?.destroy();
    this.matchTimerLabel?.destroy();
    super.destroy();
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
