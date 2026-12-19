import Phaser from "phaser";
import { filter, Subscription } from "rxjs";
import type { PlayerNumber, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import {
  type AllScenesEventData,
  DamageType,
  type DebugToolsCommand,
  type DebugToolsPlayerEntry,
  type DebugToolsSpawnOption,
  type DebugToolsState,
  ObjectNames,
  ProbableWafflePlayerType,
  ResearchType,
  ResourceType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { environment } from "@fuzzy-waddle/environments/environment";
import type { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getPlayer, getPlayers, getSelectedActors, hasMultiplayerCommandRelay } from "../../../data/scene-data";
import { getActorComponent } from "../../../data/actor-component";
import { getSceneComponent, getSceneService } from "../scene-component-helpers";
import { DebuggingService } from "../DebuggingService";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { FogOfWarComponent, FogOfWarMode } from "../../tilemap/fog-of-war.component";
import { NavigationDebugService } from "../navigation-debug.service";
import { MovementOccupancyService } from "../movement-occupancy.service";
import { WeatherService } from "../weather/weather.service";
import { SceneActorCreator } from "../scene-actor-creator";
import { TechTreeService } from "../../../data/tech-tree/tech-tree.service";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { SpellComponent } from "../../../entity/components/combat/components/spell-component";
import { StatusEffectComponent } from "../../../entity/components/status-effect/status-effect-component";
import { LevelComponent } from "../../../entity/components/level/level-component";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { RepresentableComponent } from "../../../entity/components/representable-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { upgradeActorToLevel } from "../../../data/actor-level-utils";
import { pwActorDefinitions } from "../../../prefabs/definitions/actor-definitions";
import { CampaignMissionDirector } from "../../../campaign/campaign-mission-director";
import { DebugToolsAiInspector } from "./debug-tools-ai-inspector";
import { DebugToolsCursorController } from "./debug-tools-cursor.controller";

const DEFAULT_RESOURCE_GRANT = 1000;
const DEFAULT_DAMAGE_AMOUNT = 10;
const FAST_PRODUCTION_MULTIPLIER = 20;
const STATE_PUBLISH_INTERVAL_MS = 400;

/**
 * Scene-owned development debug tools authority bridged to the Angular debug drawer.
 * Enforces read-only mode in multiplayer/spectator/replay sessions, invalidates campaign
 * reward eligibility on mutating cheats, and cleans up all dev overrides on scene shutdown.
 */
export class DebugToolsService {
  private readonly subscriptions = new Subscription();
  private readonly aiInspector: DebugToolsAiInspector;
  private readonly cursorController: DebugToolsCursorController;
  private readonly spawnOptions: readonly DebugToolsSpawnOption[];

  private targetPlayerNumber: PlayerNumber | null = null;
  private previousFogMode: FogOfWarMode = FogOfWarMode.PRE_EXPLORED;
  private mapVisionEnabled = false;
  private campaignPanelVisible = false;
  private lastPublishedAt = 0;
  private disposed = false;

  constructor(private readonly scene: ProbableWaffleScene) {
    this.aiInspector = new DebugToolsAiInspector(scene);
    this.cursorController = new DebugToolsCursorController(
      scene,
      (mode, worldPos) => this.handleCursorPlacement(mode, worldPos),
      () => this.publishState()
    );
    this.spawnOptions = buildSpawnOptions();

    if (!environment.production) {
      this.bindCommunicator();
      this.scene.events.on(Phaser.Scenes?.Events?.UPDATE ?? "update", this.onUpdate, this);
    }
    this.scene.onShutdown.subscribe(() => this.destroy());
  }

  /** Executes a typed debug command from the Angular drawer or unit tests. */
  executeCommand(command: DebugToolsCommand): void {
    if (this.disposed || environment.production) return;

    switch (command.type) {
      case "set-target-player":
        this.targetPlayerNumber = command.playerNumber;
        break;
      case "toggle-map-vision":
        if (!this.canMutateGameplay()) break;
        this.setMapVision(command.enabled);
        break;
      case "give-resources":
        if (!this.canMutateGameplay()) break;
        this.giveResources(command.amount ?? DEFAULT_RESOURCE_GRANT);
        break;
      case "toggle-fast-production":
        if (!this.canMutateGameplay()) break;
        this.setFastProduction(command.enabled);
        break;
      case "toggle-no-cooldowns":
        if (!this.canMutateGameplay()) break;
        this.setNoCooldowns(command.enabled);
        break;
      case "unlock-tech":
        if (!this.canMutateGameplay()) break;
        this.unlockAllTech();
        break;
      case "destroy-selected":
        if (!this.canMutateGameplay()) break;
        this.destroySelectedActors();
        break;
      case "remove-selected":
        if (!this.canMutateGameplay()) break;
        this.removeSelectedActors();
        break;
      case "remove-not-selected":
        if (!this.canMutateGameplay()) break;
        this.removeNotSelectedActors();
        break;
      case "restore-selected":
        if (!this.canMutateGameplay()) break;
        this.restoreSelectedActors();
        break;
      case "level-up-selected":
        if (!this.canMutateGameplay()) break;
        this.levelUpSelectedActors();
        break;
      case "assign-selected-owner":
        if (!this.canMutateGameplay()) break;
        this.assignSelectedOwner();
        break;
      case "damage-selected":
        if (!this.canMutateGameplay()) break;
        this.damageSelectedActors(command.amount ?? DEFAULT_DAMAGE_AMOUNT);
        break;
      case "set-cursor-mode":
        if (command.mode.kind !== "none" && !this.canMutateGameplay()) break;
        this.cursorController.setMode(command.mode);
        return;
      case "toggle-actor-bounds":
        this.setActorBoundsDebug(command.enabled);
        break;
      case "toggle-navigation-debug":
        getSceneService(this.scene, NavigationDebugService)?.setEnabled(command.enabled);
        break;
      case "toggle-campaign-panel":
        this.campaignPanelVisible = command.visible;
        this.scene.communicator.allScenes.emit({
          name: "debug-tools.toggle-campaign-panel",
          data: { visible: command.visible }
        });
        break;
      case "set-weather-preview":
        getSceneService(this.scene, WeatherService)?.setDebugPreview(command.preview);
        break;
      case "toggle-ai-debug":
        this.aiInspector.setEnabled(command.enabled);
        break;
      case "select-ai-player":
        this.aiInspector.selectPlayer(command.playerNumber);
        break;
      case "select-ai-category":
        this.aiInspector.selectCategory(command.category);
        break;
      case "step-ai-history":
        this.aiInspector.stepHistory(command.delta);
        break;
      case "reset-ai-history":
        this.aiInspector.resetHistory();
        break;
    }

    this.publishState();
  }

  /** Builds a read-only state snapshot for the Angular debug drawer. */
  getStateSnapshot(): DebugToolsState {
    const players = this.projectPlayers();
    const resolvedTarget = this.resolveTargetPlayerNumber(players);
    const { allowed, reason } = this.evaluateCheatPermission();
    const debuggingService = getSceneService(this.scene, DebuggingService);
    const navigationDebug = getSceneService(this.scene, NavigationDebugService);
    const weatherService = getSceneService(this.scene, WeatherService);
    const campaignDirector = getSceneService(this.scene, CampaignMissionDirector);

    return {
      ready: !this.disposed,
      cheatsAllowed: allowed,
      cheatsDisabledReason: reason,
      isCampaign: Boolean(campaignDirector),
      players,
      targetPlayerNumber: resolvedTarget,
      selectedActorCount: getSelectedActors(this.scene).length,
      mapVisionEnabled: this.mapVisionEnabled,
      fastProductionEnabled: (debuggingService?.fastProductionMultiplier ?? 1) > 1,
      noCooldownsEnabled: Boolean(debuggingService?.noCooldowns),
      actorBoundsEnabled: RepresentableComponent.drawDebug,
      navigationDebugEnabled: Boolean(navigationDebug?.isEnabled()),
      campaignPanelVisible: this.campaignPanelVisible,
      weatherPreview: weatherService?.getDebugPreview() ?? "scheduled",
      cursorMode: this.cursorController.getMode(),
      spawnOptions: this.spawnOptions,
      ai: this.aiInspector.projectState()
    };
  }

  /** Emits the latest {@link DebugToolsState} snapshot over `allScenes`. */
  publishState(): void {
    if (this.disposed || environment.production) return;
    this.lastPublishedAt = performance.now();
    this.scene.communicator.allScenes.emit({
      name: "debug-tools.state",
      data: this.getStateSnapshot()
    });
  }

  /** Releases listeners, overlays, cursor state, and static dev flags on scene shutdown. */
  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.subscriptions.unsubscribe();
    this.scene.events.off(Phaser.Scenes?.Events?.UPDATE ?? "update", this.onUpdate, this);
    this.cursorController.destroy();
    this.aiInspector.destroy();

    const debuggingService = getSceneService(this.scene, DebuggingService);
    if (debuggingService) {
      debuggingService.fastProductionMultiplier = 1;
      debuggingService.noCooldowns = false;
    }
    if (RepresentableComponent.drawDebug) {
      RepresentableComponent.drawDebug = false;
    }
  }

  private bindCommunicator(): void {
    this.subscriptions.add(
      this.scene.communicator.allScenes
        .pipe(
          filter(
            (event): event is Extract<AllScenesEventData, { name: "debug-tools.command" }> =>
              event.name === "debug-tools.command"
          )
        )
        .subscribe((event) => this.executeCommand(event.data))
    );

    this.subscriptions.add(
      this.scene.communicator.allScenes
        .pipe(filter((event) => event.name === "debug-tools.request-state"))
        .subscribe(() => this.publishState())
    );

    this.subscriptions.add(
      this.scene.communicator.allScenes
        .pipe(
          filter(
            (event) =>
              event.name === "selection.singleSelect" ||
              event.name === "selection.doubleSelect" ||
              event.name === "selection.multiSelect" ||
              event.name === "selection.deselect"
          )
        )
        .subscribe(() => this.publishState())
    );
  }

  private readonly onUpdate = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    if (now - this.lastPublishedAt < STATE_PUBLISH_INTERVAL_MS) return;
    this.publishState();
  };

  private evaluateCheatPermission(): { allowed: boolean; reason: string | null } {
    if (this.scene.isSpectator) {
      return { allowed: false, reason: "Spectator view (overlays only)" };
    }
    if (this.scene.baseGameData.gameInstance.gameInstanceMetadata.isReplay()) {
      return { allowed: false, reason: "Replay playback (overlays only)" };
    }
    if (hasMultiplayerCommandRelay(this.scene)) {
      return { allowed: false, reason: "Multiplayer session (overlays only)" };
    }
    if (this.scene.baseGameData.inputRevoked) {
      return { allowed: false, reason: "Match input disabled" };
    }
    return { allowed: true, reason: null };
  }

  private canMutateGameplay(): boolean {
    if (!this.evaluateCheatPermission().allowed) return false;
    this.invalidateCampaignRewardsIfApplicable();
    return true;
  }

  private invalidateCampaignRewardsIfApplicable(): void {
    const director = getSceneService(this.scene, CampaignMissionDirector);
    if (!director) return;
    director.invalidateRewardsForDebug("debug-tools");
  }

  private projectPlayers(): DebugToolsPlayerEntry[] {
    const fallbackPalette = ["#3b82f6", "#ef4444", "#22c55e", "#eab308", "#a855f7", "#06b6d4", "#f97316", "#ec4899"];
    return getPlayers(this.scene)
      .filter((player) => player.playerNumber !== undefined)
      .map((player, index) => {
        const def = player.playerController.data.playerDefinition;
        const playerType = def?.playerType ?? ProbableWafflePlayerType.Human;
        const roleLabel = playerType === ProbableWafflePlayerType.AI ? "AI" : "Human";
        const name = def?.player?.playerName || `Player ${player.playerNumber}`;
        const colorHex = fallbackPalette[index % fallbackPalette.length] ?? "#60a5fa";
        return {
          playerNumber: player.playerNumber!,
          label: `P${player.playerNumber} · ${name} (${roleLabel})`,
          playerType,
          colorHex,
          defeated: Boolean(player.playerController.data.leftOrKilled)
        } satisfies DebugToolsPlayerEntry;
      });
  }

  private resolveTargetPlayerNumber(players: readonly DebugToolsPlayerEntry[]): PlayerNumber | null {
    if (
      this.targetPlayerNumber !== null &&
      players.some((player) => player.playerNumber === this.targetPlayerNumber)
    ) {
      return this.targetPlayerNumber;
    }
    const localPlayerNumber = this.scene.player?.playerNumber ?? players[0]?.playerNumber ?? null;
    this.targetPlayerNumber = localPlayerNumber;
    return localPlayerNumber;
  }

  private setMapVision(enabled: boolean): void {
    const fog = getSceneComponent(this.scene, FogOfWarComponent);
    if (!fog) return;
    if (enabled && !this.mapVisionEnabled) {
      this.previousFogMode = fog.getMode();
      fog.setMode(FogOfWarMode.ALL_VISIBLE);
      this.mapVisionEnabled = true;
    } else if (!enabled && this.mapVisionEnabled) {
      fog.setMode(this.previousFogMode);
      this.mapVisionEnabled = false;
    }
  }

  private giveResources(amount: number): void {
    const targetPlayerNumber = this.resolveTargetPlayerNumber(this.projectPlayers());
    if (targetPlayerNumber === null) return;
    const player = getPlayer(this.scene, targetPlayerNumber);
    if (!player) return;

    player.addResources({
      [ResourceType.Wood]: amount,
      [ResourceType.Stone]: amount,
      [ResourceType.Minerals]: amount,
      [ResourceType.Food]: amount
    });
  }

  private setFastProduction(enabled: boolean): void {
    const debuggingService = getSceneService(this.scene, DebuggingService);
    if (!debuggingService) return;
    debuggingService.fastProductionMultiplier = enabled ? FAST_PRODUCTION_MULTIPLIER : 1;
  }

  private setNoCooldowns(enabled: boolean): void {
    const debuggingService = getSceneService(this.scene, DebuggingService);
    if (!debuggingService) return;
    debuggingService.noCooldowns = enabled;
    if (enabled) {
      for (const actor of this.getAllIndexedActors()) {
        getActorComponent(actor, SpellComponent)?.clearCooldowns();
      }
    }
  }

  private unlockAllTech(): void {
    const targetPlayerNumber = this.resolveTargetPlayerNumber(this.projectPlayers());
    if (targetPlayerNumber === null) return;
    const techTree = getSceneService(this.scene, TechTreeService);
    if (!techTree) return;

    for (const actorName of Object.values(ObjectNames)) {
      techTree.registerActorUnlock(targetPlayerNumber, actorName);
    }
    for (const researchType of Object.values(ResearchType)) {
      techTree.registerResearchComplete(targetPlayerNumber, researchType);
    }
  }

  private destroySelectedActors(): void {
    for (const actor of getSelectedActors(this.scene)) {
      const health = getActorComponent(actor, HealthComponent);
      if (health && !health.killed) {
        health.takeDamage(health.healthDefinition.maxHealth * 10, DamageType.Physical);
      } else {
        actor.destroy();
      }
    }
  }

  private removeSelectedActors(): void {
    for (const actor of getSelectedActors(this.scene)) {
      this.releaseOccupancy(actor);
      actor.destroy();
    }
  }

  private removeNotSelectedActors(): void {
    const selected = new Set(getSelectedActors(this.scene));
    if (selected.size === 0) return;
    for (const actor of this.getAllIndexedActors()) {
      if (selected.has(actor)) continue;
      // Only remove player-owned actors so neutral map resources/environment stay intact.
      if (getActorComponent(actor, OwnerComponent)?.getOwner() === undefined) continue;
      this.releaseOccupancy(actor);
      actor.destroy();
    }
  }

  private restoreSelectedActors(): void {
    for (const actor of getSelectedActors(this.scene)) {
      const health = getActorComponent(actor, HealthComponent);
      if (health && !health.killed) {
        health.heal(health.healthDefinition.maxHealth);
      }
      const statusEffects = getActorComponent(actor, StatusEffectComponent);
      if (statusEffects) {
        for (const effect of statusEffects.getActiveEffects()) {
          statusEffects.removeEffect(effect.type);
        }
      }
      getActorComponent(actor, SpellComponent)?.clearCooldowns();
    }
  }

  private levelUpSelectedActors(): void {
    for (const actor of getSelectedActors(this.scene)) {
      const levelComp = getActorComponent(actor, LevelComponent);
      if (!levelComp || !levelComp.canLevelUp()) continue;
      upgradeActorToLevel(actor, levelComp.currentLevel + 1);
    }
  }

  private assignSelectedOwner(): void {
    const targetPlayerNumber = this.resolveTargetPlayerNumber(this.projectPlayers());
    if (targetPlayerNumber === null) return;
    for (const actor of getSelectedActors(this.scene)) {
      getActorComponent(actor, OwnerComponent)?.setOwner(targetPlayerNumber);
    }
  }

  private damageSelectedActors(amount: number): void {
    for (const actor of getSelectedActors(this.scene)) {
      const health = getActorComponent(actor, HealthComponent);
      if (health && !health.killed) {
        health.takeDamage(amount, DamageType.Physical);
      }
    }
  }

  private setActorBoundsDebug(enabled: boolean): void {
    RepresentableComponent.drawDebug = enabled;
    for (const actor of this.getAllIndexedActors()) {
      const representable = getActorComponent(actor, RepresentableComponent);
      if (!representable) continue;
      if (enabled) representable.drawDebugBounds();
      else representable.clearDebugBounds();
    }
  }

  private handleCursorPlacement(
    mode: { readonly kind: "teleport" } | { readonly kind: "spawn"; readonly actorName: ObjectNames },
    worldPos: Vector2Simple
  ): void {
    if (!this.canMutateGameplay()) return;

    if (mode.kind === "teleport") {
      const selected = getSelectedActors(this.scene);
      selected.forEach((actor, index) => {
        const representable = getActorComponent(actor, RepresentableComponent);
        if (!representable) return;
        this.releaseOccupancy(actor);
        const offsetX = (index % 4) * 18;
        const offsetY = Math.floor(index / 4) * 18;
        representable.logicalWorldTransform = {
          x: worldPos.x + offsetX,
          y: worldPos.y + offsetY,
          z: representable.logicalWorldTransform.z
        };
      });
    } else if (mode.kind === "spawn") {
      const creator = getSceneService(this.scene, SceneActorCreator);
      const targetPlayerNumber = this.resolveTargetPlayerNumber(this.projectPlayers()) ?? undefined;
      creator?.createFinishedActor(mode.actorName, { x: worldPos.x, y: worldPos.y, z: 0 }, targetPlayerNumber);
    }

    this.publishState();
  }

  private releaseOccupancy(actor: Phaser.GameObjects.GameObject): void {
    const actorId = getActorComponent(actor, IdComponent)?.id;
    if (!actorId) return;
    getSceneService(this.scene, MovementOccupancyService)?.releaseAll(actorId);
  }

  private getAllIndexedActors(): Phaser.GameObjects.GameObject[] {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    return actorIndex ? actorIndex.getAllIdActors() : [];
  }
}

function buildSpawnOptions(): DebugToolsSpawnOption[] {
  return (Object.keys(pwActorDefinitions) as ObjectNames[])
    .filter((actorName) => Boolean(pwActorDefinitions[actorName]))
    .map((actorName) => ({
      actorName,
      displayName: pwActorDefinitions[actorName]?.components?.info?.name || actorName
    }))
    .sort((left, right) => left.displayName.localeCompare(right.displayName));
}
