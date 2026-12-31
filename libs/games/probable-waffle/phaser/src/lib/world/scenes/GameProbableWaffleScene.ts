import Phaser from "phaser";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { ScaleHandler } from "../../player/human-controller/scale.handler";
import { CameraMovementHandler } from "../../player/human-controller/cameraMovementHandler";
import { DepthHelper } from "../services/depth.helper";
import { IsoDepthSortService } from "../services/iso-depth-sort.service";
import { AnimatedTilemap } from "../tilemap/animated-tiles/animated-tile.helper";
import { SingleSelectionHandler } from "../../player/human-controller/single-selection.handler";
import HudProbableWaffle from "./hud-scenes/HudProbableWaffle";
import { GameObjectSelectionHandler } from "../../player/human-controller/game-object-selection.handler";
import { SceneGameState } from "../state/scene-game-state";
import { GameSettings } from "../../core/gameSettings";
import { SaveGame } from "../../data/save-game";
import { SceneActorCreator } from "../services/scene-actor-creator";
import { NavigationService } from "../services/navigation.service";
import { AudioService } from "../services/audio.service";
import { RandomService } from "../services/random.service";
import { TilemapComponent } from "../tilemap/tilemap.component";
import { RestartGame } from "../../data/restart-game";
import { AiPlayerHandler } from "../../player/ai-controller/commands/ai-player-handler";
import { BuildingCursor } from "../../player/human-controller/building-cursor";
import { DebuggingService } from "../services/DebuggingService";
import { CrossSceneCommunicationService } from "../services/CrossSceneCommunicationService";
import { FogOfWarComponent } from "../tilemap/fog-of-war.component";
import { SelectionGroupsComponent } from "../../player/human-controller/selection-groups.component";
import { GameModeConditionChecker } from "../state/GameModeConditionChecker";
import { ScoreTracker } from "../state/ScoreTracker";
import { getSceneExternalComponent } from "../services/scene-component-helpers";
import { GameOptionsService } from "../../core/game-options.service";
import { AchievementPort } from "@fuzzy-waddle/probable-waffle-gameplay";
import {
  AchievementType,
  isLocalSkirmish,
  isRecordableReplayMatch,
  ResourceType,
  resolveStartingResourcesPreset,
  STARTING_RESOURCES_MULTIPLIERS
} from "@fuzzy-waddle/probable-waffle-protocol";
import { environment } from "@fuzzy-waddle/environments/environment";
import { GameObjectActionAssigner } from "../../prefabs/gui/game-object-action-assigner";
import { MovementOrderLinesController } from "../../player/human-controller/movement-order-lines.controller";
import { PlayerActionsHandler } from "../../player/human-controller/player-actions-handler";
import { ActorIndexSystem } from "../services/ActorIndexSystem";
import { TechTreeService } from "../../data/tech-tree/tech-tree.service";
import { SelectionTabHandler } from "../../player/human-controller/selection-tab-handler";
import { LockedCursorHandler } from "../../player/human-controller/locked-cursor.handler";
import { DebugToolsService } from "../services/debug/debug-tools.service";
import { SpellCursor } from "../../player/human-controller/spell-cursor";
import { AoeZoneManager } from "../../entity/systems/aoe-zone-manager";
import { SummonExpiryService } from "../../entity/systems/summon-expiry.service";
import { TunnelNetworkService } from "../services/tunnel-network.service";
import { CommandBusService } from "../services/multiplayer/command-bus.service";
import { SharedCommandApplicationService } from "../services/multiplayer/shared-command-application.service";
import { SimulationPauseReason, SimulationTickService } from "../services/simulation-tick.service";
import { StateHashService } from "../services/recovery/state-hash.service";
import {
  AiMultiplayerDiagnostics,
  multiplayerDiagnosticsRequested
} from "../../player/ai-controller/test-support/multiplayer/ai-multiplayer-diagnostics";
import { SnapshotService } from "../services/recovery/snapshot.service";
import { ReconnectService } from "../services/recovery/reconnect.service";
import { ReplayPlaybackService } from "../services/replay/replay-playback.service";
import { ReplayRecorderService } from "../services/replay/replay-recorder.service";
import { HostMigrationService } from "../services/recovery/host-migration.service";
import { PauseSyncService } from "../services/multiplayer/pause-sync.service";
import { isTauri } from "@fuzzy-waddle/platform-game-host/tauri";
import { SceneLightingService } from "../services/lighting/scene-lighting.service";
import { DayNightCycleService } from "../services/day-night/day-night-cycle.service";
import { WeatherService } from "../services/weather/weather.service";
import { SceneFrustumCuller } from "../services/scene-frustum-culler";
import { TerritoryService } from "../services/territory/territory.service";
import { TerritoryVisualRenderer } from "../services/territory/territory-visual-renderer";
import { AmbientFloraService } from "../services/ambient/ambient-flora.service";
import { MovementOccupancyService } from "../services/movement-occupancy.service";
import { NavigationDebugService } from "../services/navigation-debug.service";
import { CampaignMissionDirector } from "../../campaign/campaign-mission-director";
import { IndexedScenarioReferenceRegistry } from "../../campaign/scenario/scenario-reference-registry";
import { CampaignContentAllowanceService } from "@fuzzy-waddle/probable-waffle-campaign";
import { CampaignParticipantSceneAdapter } from "../../campaign/participants/campaign-participant-scene-adapter";
import { CampaignRestoreCoordinator } from "../../campaign/campaign-restore-coordinator";
import { hasMultiplayerCommandRelay } from "../../data/scene-data";
import { MinimapSignalController } from "../../player/human-controller/minimap-signal-controller";
import { FlatViewService } from "../services/flat-view/flat-view.service";
import { ObserverOverviewPublisher } from "../../hud/observer-overview-publisher";

export default class GameProbableWaffleScene extends ProbableWaffleScene {
  tilemap!: Phaser.Tilemaps.Tilemap;
  private releaseGameplayVisibility?: () => void;

  override init() {
    super.init();
  }

  /**
   * Creates the scene's ordered authority graph and gameplay projections. Campaign
   * services are registered only for campaign context and before actor-dependent work;
   * restore/reconnect paths defer mission advancement until indexes and synchronized
   * state are ready.
   *
   * ```text
   * game state -> scene services -> actor/index bootstrap -> campaign director -> HUD
   *      ^                |                   |                    |
   *      +--- reconnect --+-------------------+---- snapshot -------+
   * ```
   *
   * @see {@link CampaignMissionDirector} for deterministic mission lifecycle ownership.
   * @see {@link ReconnectService} for the snapshot-before-resume restore boundary.
   */
  override create() {
    const hud = this.scene.get<HudProbableWaffle>("HudProbableWaffle") as HudProbableWaffle;
    hud.scene.start();
    hud.initializeWithParentScene(this);

    const lightingService = new SceneLightingService(this);

    const instance = this.baseGameData.gameInstance;
    const isReplay = instance.gameInstanceMetadata.isReplay();
    this.applyMatchStartingResources();
    const startupData = instance.data;
    const isLocalSkirmishMatch = isLocalSkirmish(startupData);
    const recordingStart =
      !this.isSpectator && isRecordableReplayMatch(startupData) ? structuredClone(startupData) : undefined;
    if (!isReplay) new SceneGameState(this);
    new ScaleHandler(this, this.tilemap, { margins: { left: 150, bottom: 100 }, maxLayers: 8 });
    new DepthHelper(this);
    const isoDepthSortService = new IsoDepthSortService(this, this.tilemap);
    const mapObjects = this.children.getChildren().slice();
    new AnimatedTilemap(this, this.tilemap, this.tilemap.tilesets);
    new GameObjectSelectionHandler(this);
    if (!isReplay) new MovementOrderLinesController(this);
    new GameObjectActionAssigner(this);
    if (!isReplay) {
      new SaveGame(this);
      new RestartGame(this, hud);
    }
    const gameModeConditionChecker = new GameModeConditionChecker(this);
    this.sceneGameData.systems.push(new ScoreTracker(this)); // Track player scores for score screen
    const creator = new SceneActorCreator(this);
    const actorIndex = new ActorIndexSystem(this);
    const snapshotService = new SnapshotService();
    const stateHashService = new StateHashService();
    const commandBusService = new CommandBusService(this);
    const savedTick = this.baseGameData.gameInstance.gameInstanceMetadata.isStartupLoad()
      ? (this.baseGameData.gameInstance.gameState?.data.simulationTick ?? 0)
      : 0;
    const savedDayNightElapsedMs = this.baseGameData.gameInstance.gameInstanceMetadata.isStartupLoad()
      ? this.baseGameData.gameInstance.gameState?.data.dayNightElapsedMs
      : undefined;
    const simTickService = new SimulationTickService(this, savedTick, isLocalSkirmishMatch || isReplay);
    commandBusService.initSkirmish(simTickService);
    const dayNightCycleService = new DayNightCycleService(this, savedDayNightElapsedMs, simTickService);
    const scenarioReferenceRegistry = new IndexedScenarioReferenceRegistry();
    const campaignContentAllowances = new CampaignContentAllowanceService();
    // Bind signal targeting before selection handlers so consumed clicks never become commands.
    const minimapSignalController = new MinimapSignalController(this, hud);

    this.sceneGameData.components.push(
      this.getCameraMovementHandler(),
      new SingleSelectionHandler(this, hud, this.tilemap),
      new TilemapComponent(this.tilemap),
      new BuildingCursor(this),
      new SelectionGroupsComponent(this),
      new SelectionTabHandler(this)
    );
    this.sceneGameData.services.push(
      this.getRandomService(),
      // CommandBusService and SimulationTickService must be registered first so they're available during initInitialActors()
      commandBusService,
      simTickService,
      stateHashService,
      new NavigationService(this, this.tilemap),
      new MovementOccupancyService(this),
      new NavigationDebugService(this, this.tilemap),
      new AudioService(this),
      minimapSignalController,
      new PlayerActionsHandler(this, hud),
      dayNightCycleService,
      lightingService,
      creator,
      new DebuggingService(),
      new CrossSceneCommunicationService(),
      actorIndex,
      new FlatViewService(this, this.tilemap, actorIndex),
      isoDepthSortService,
      scenarioReferenceRegistry,
      campaignContentAllowances,
      new TechTreeService(campaignContentAllowances),
      new SpellCursor(this, hud),
      new AoeZoneManager(this),
      new SummonExpiryService(this),
      new TunnelNetworkService(this),
      new PauseSyncService(this),
      snapshotService
    );
    this.sceneGameData.services.push(
      new TerritoryService(this, this.tilemap),
      new SharedCommandApplicationService(this, (playerNumber) =>
        gameModeConditionChecker.applyConcession(playerNumber)
      )
    );
    scenarioReferenceRegistry.initialize(this);
    CampaignParticipantSceneAdapter.configure(this, campaignContentAllowances);
    simTickService?.pauseTick(SimulationPauseReason.SceneBootstrap);
    const restoreCoordinator =
      this.baseGameData.gameInstance.gameInstanceMetadata.data.startOptions.loadFromSave &&
      this.baseGameData.gameInstance.gameInstanceMetadata.data.campaignContext
        ? new CampaignRestoreCoordinator(this)
        : undefined;
    restoreCoordinator?.begin();
    const campaignMissionDirector = CampaignMissionDirector.create(this, gameModeConditionChecker);
    if (campaignMissionDirector) {
      this.sceneGameData.services.push(campaignMissionDirector);
      hud.initializeCampaignObjectives(campaignMissionDirector);
      hud.initializeCampaignPresentation(campaignMissionDirector);
    }
    if (!environment.production && !isReplay) {
      this.sceneGameData.services.push(new DebugToolsService(this));
    }
    if (!this.baseGameData.gameInstance.gameInstanceMetadata.isReplay()) {
      this.sceneGameData.systems.push(new AiPlayerHandler(this));
    }
    this.sceneGameData.components.push(new FogOfWarComponent(this, this.tilemap, mapObjects));
    this.sceneGameData.services.push(new TerritoryVisualRenderer(this, this.tilemap));
    this.sceneGameData.services.push(new AmbientFloraService(this, this.tilemap));
    this.sceneGameData.services.push(new WeatherService(this));
    this.sceneGameData.services.push(new SceneFrustumCuller(this));

    if (recordingStart) {
      const recorder = new ReplayRecorderService();
      recorder.init(this, recordingStart);
      this.sceneGameData.services.push(recorder);
    }

    creator.initInitialActors();
    // Populate the index after initial actors are in place
    actorIndex.scanExistingActors();
    new ReplayPlaybackService().init(this);
    campaignMissionDirector?.startAfterActorIndexing();
    restoreCoordinator?.complete();
    // Activate the multiplayer relay path when a socket is present
    commandBusService.tryInitMultiplayer();
    this.applyDefaultSinglePlayerSpeed(simTickService);

    // Desync detection: hash state every 20 ticks and compare with peers (MP only).
    stateHashService.init(this);
    if (!environment.production && !isReplay && multiplayerDiagnosticsRequested()) {
      this.sceneGameData.services.push(new AiMultiplayerDiagnostics(this, commandBusService));
    }
    // Snapshot service: host keeps a rolling snapshot for reconnect / late spectator catch-up.
    snapshotService.init(this);
    // Reconnect service: non-host clients request a snapshot when they rejoin after a drop.
    new ReconnectService().init(this);
    new HostMigrationService().init(this, snapshotService);

    super.create();

    this.scene.scene.data.set("justCreated", true);
    setTimeout(() => {
      this.scene.scene.data.remove("justCreated");
    });
    this.sceneGameData.initializers.sceneInitialized.next(true);
    simTickService?.resumeTick(SimulationPauseReason.SceneBootstrap);
    new ObserverOverviewPublisher(this, actorIndex, simTickService);
    this.publishGameplayVisibility();

    if (!environment.production && !isReplay) {
      const achievementService = getSceneExternalComponent(this.scene.scene, AchievementPort);
      achievementService?.unlockAchievement(AchievementType.FIRST_VICTORY); // just for test
    }
  }

  private publishGameplayVisibility(): void {
    const preload = this.scene.get("PreloadProbableWaffle");
    const publish = (visible: boolean) =>
      this.communicator.allScenes.emit({
        name: "gameplay.visibilityChanged",
        data: { visible }
      });
    const show = () => publish(true);
    // Multiplayer can initialize the map behind the loading screen while waiting for peers.
    if (preload?.sys.isActive()) preload.events.once(Phaser.Scenes.Events.SHUTDOWN, show);
    else show();
    this.releaseGameplayVisibility = () => {
      preload?.events.off(Phaser.Scenes.Events.SHUTDOWN, show);
      publish(false);
    };
  }

  private getCameraMovementHandler(): CameraMovementHandler {
    const gameSettings =
      getSceneExternalComponent(this, GameOptionsService)?.gameSettings ?? GameSettings.loadFromLocalStorage();
    return new CameraMovementHandler(this, {
      cameraEdgeMovementSpeed: 30,
      cameraKeyboardMovementSpeed: 2,
      enabledMouseCornerMovement: gameSettings.enabledMouseCornerMovement,
      defaultCameraDistance: gameSettings.defaultCameraDistance,
      maximumCameraDistance: gameSettings.maximumCameraDistance,
      cursorOverGame: isTauri() // in Tauri the cursor is inside the window from startup; in browser let GAME_OVER set it
    });
  }

  /** Scales fresh non-campaign match starting resources according to the lobby preset. */
  private applyMatchStartingResources(): void {
    const metadata = this.baseGameData.gameInstance.gameInstanceMetadata;
    if (metadata.data.campaignContext || metadata.isStartupLoad() || metadata.isReplay()) return;
    const preset = resolveStartingResourcesPreset(this.baseGameData.gameInstance.gameMode?.data.startingResources);
    if (preset === "standard") return;
    const multiplier = STARTING_RESOURCES_MULTIPLIERS[preset];
    const baseAmount = 500;
    const targetAmount = Math.max(0, Math.round(baseAmount * multiplier));
    for (const player of this.baseGameData.gameInstance.players) {
      const resources = player.playerState.data.resources;
      for (const resourceType of Object.values(ResourceType)) {
        resources[resourceType] = targetAmount;
      }
    }
  }

  /** Applies the personal default only when no multiplayer command relay owns cadence. */
  private applyDefaultSinglePlayerSpeed(simulationTickService: SimulationTickService): void {
    if (hasMultiplayerCommandRelay(this) || this.baseGameData.gameInstance.gameInstanceMetadata.isReplay()) return;
    const setting =
      getSceneExternalComponent(this, GameOptionsService)?.gameSettings.defaultSinglePlayerSpeed ?? "normal";
    const scale = setting === "slow" ? 0.75 : setting === "fast" ? 1.5 : 1;
    simulationTickService.setSimulationTimeScale(scale);
    this.time.timeScale = scale;
    this.anims.globalTimeScale = scale;
    this.tweens.timeScale = scale;
  }

  /**
   * Initialize RandomService with seed from game config for deterministic randomness
   */
  private getRandomService(): RandomService {
    const seed = this.sys.game.config.seed?.[0];
    if (!seed) throw new Error("Game seed is not defined");
    const randomService = new RandomService(seed);
    const restoredState = this.baseGameData.gameInstance.gameState?.data.randomState;
    if (restoredState) randomService.restoreState(restoredState);
    const gameState = this.baseGameData.gameInstance.gameState;
    if (gameState) gameState.data.randomState = randomService.getState();
    return randomService;
  }

  private cleanup() {
    this.releaseGameplayVisibility?.();
    this.releaseGameplayVisibility = undefined;
    this.sceneGameData.components = [];
    this.sceneGameData.services = [];
    this.sceneGameData.systems = [];
    this.sceneGameData.initializers.sceneInitialized.next(false);
    LockedCursorHandler.releasePointerLock(this.input);
  }

  protected override shutDown() {
    super.shutDown();
    this.cleanup();
  }

  override destroy() {
    super.destroy();
    this.cleanup();
  }
}
