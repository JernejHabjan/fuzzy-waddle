import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import type { SpellData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-data";
import { spellDefinitions } from "../components/combat/spell-definitions";
import {
  type CastSpellCommand,
  DamageType,
  type GameCommandOutcome,
  type PendingSpellImpactData,
  ProbableWaffleGameCommandTypes,
  type StatusEffectData,
  StatusEffectType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { type Vector2Simple, type Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getActorComponent } from "../../data/actor-component";
import { SpellComponent } from "../components/combat/components/spell-component";
import { HealthComponent } from "../components/combat/components/health-component";
import { StatusEffectComponent } from "../components/status-effect/status-effect-component";
import { OwnerComponent } from "../components/owner-component";
import { ActorTranslateComponent } from "../components/movement/actor-translate-component";
import { AnimationActorComponent } from "../components/animation/animation-actor-component";
import {
  getGameObjectBounds,
  getGameObjectCurrentTile,
  getGameObjectLogicalTransform,
  isWaterUnit,
  onObjectReady
} from "../../data/game-object-helper";
import { getSceneComponent, getSceneService } from "../../world/services/scene-component-helpers";
import { AudioService } from "../../world/services/audio.service";
import { AoeZoneManager } from "./aoe-zone-manager";
import { NavigationService } from "../../world/services/navigation.service";
import { SceneActorCreator } from "../../world/services/scene-actor-creator";
import { DistanceHelper } from "../../library/distance-helper";
import { ProjectileType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/projectile-type";
import { DepthHelper } from "../../world/services/depth.helper";
import { IsoHelper } from "../../world/tilemap/iso-helper";
import Phaser from "phaser";
import { PhaserProjectileFactory } from "../../combat/phaser-projectile-factory";
import type { PhaserProjectileGameObject } from "../../combat/phaser-projectile-game-object";
import { FogOfWarComponent } from "../../world/tilemap/fog-of-war.component";
import type { SoundDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-definition";
import { EffectsAnims } from "../../animations/effects";
import type { Subscription } from "rxjs";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { isActorUntargetableByEnemy } from "../components/building/trap-visibility.helper";
import { CommandBusService } from "../../world/services/multiplayer/command-bus.service";
import { SimulationTickService } from "../../world/services/simulation-tick.service";
import { SummonExpiryService } from "./summon-expiry.service";
import { arePlayersAllied, getPlayerRelation } from "../../data/player-relation";
import { getCurrentPlayerNumber } from "../../data/scene-data";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { FlyingComponent } from "../components/movement/flying-component";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import { createSpellLine } from "./spell-line";
import { createSpellCone } from "./spell-cone";
import {
  playConeWave,
  playFrostNovaBurst,
  playHealBurst,
  playIsometricShockwave,
  playLivingBranchesLine,
  playRevealTrapsPulse,
  playSnowstormBlizzard,
  playStompShockwave
} from "./spell-vfx";
import { playSandWormEruption, playSandWormWarning } from "./sand-worm-vfx";
import { playTeleportDeparture, relocateSpellCaster, resolveTeleportLanding } from "./spell-teleport";
import type { SpellTargetFilter } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-targeting";
import { OrderType } from "../../ai/order-type";
import { TunnelNetworkService } from "../../world/services/tunnel-network.service";
import { revealEnemyTraps } from "./reveal-enemy-traps";

export class SpellCastingSystem {
  private spellComponent?: SpellComponent;
  private actorTranslateComponent?: ActorTranslateComponent;
  private animationActorComponent?: AnimationActorComponent;
  private ownerComponent?: OwnerComponent;
  private audioService?: AudioService;
  private fogOfWarComponent?: FogOfWarComponent;
  private aoeZoneManager?: AoeZoneManager;
  private navigationService?: NavigationService;
  private projectileSprite?: PhaserProjectileGameObject;
  private projectileTween?: Phaser.Tweens.Tween;
  private projectileRotationTween?: Phaser.Tweens.Tween;
  private commandSubscription?: Subscription;
  private impactTickSubscription?: Subscription;
  private activeWarningCleanups = new Map<string, () => void>();

  constructor(private readonly gameObject: Phaser.GameObjects.GameObject) {
    gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
    onObjectReady(gameObject, this.init, this);
  }

  private init(): void {
    this.spellComponent = getActorComponent(this.gameObject, SpellComponent);
    this.actorTranslateComponent = getActorComponent(this.gameObject, ActorTranslateComponent);
    this.animationActorComponent = getActorComponent(this.gameObject, AnimationActorComponent);
    this.ownerComponent = getActorComponent(this.gameObject, OwnerComponent);
    this.audioService = getSceneService(this.gameObject.scene, AudioService);
    this.fogOfWarComponent = getSceneComponent(this.gameObject.scene, FogOfWarComponent);
    this.aoeZoneManager = getSceneService(this.gameObject.scene, AoeZoneManager);
    this.navigationService = getSceneService(this.gameObject.scene, NavigationService);
    const commandBus = getSceneService(this.gameObject.scene, CommandBusService);
    this.commandSubscription = commandBus?.command$.subscribe((command) => {
      if (command.type !== ProbableWaffleGameCommandTypes.CastSpell) return;
      const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
      if (!actorId || !command.actorIds.includes(actorId)) return;
      this.applyCastCommand(command, actorId);
    });
    this.impactTickSubscription = getSceneService(this.gameObject.scene, SimulationTickService)?.tick$.subscribe(
      (tick) => this.applyDueImpacts(tick)
    );
  }

  private destroy(): void {
    this.stopProjectile();
    for (const cleanup of this.activeWarningCleanups.values()) cleanup();
    this.activeWarningCleanups.clear();
    if (this.gameObject.scene.sys.isActive()) {
      const tick = getSceneService(this.gameObject.scene, SimulationTickService)?.currentTick ?? 0;
      const commandBus = getSceneService(this.gameObject.scene, CommandBusService);
      for (const impact of this.spellComponent?.takeDueImpacts(Number.MAX_SAFE_INTEGER) ?? []) {
        commandBus?.reportPersistedOutcome(this.outcomeFromImpact(impact, tick, false));
      }
    }
    this.commandSubscription?.unsubscribe();
    this.impactTickSubscription?.unsubscribe();
  }

  canCastSpell(spellType: SpellType): boolean {
    if (!this.spellComponent) return false;

    const spellData = spellDefinitions[spellType];
    if (!spellData) return false;

    // Check if spell is available to this caster
    if (!this.spellComponent.availableSpells.includes(spellType)) {
      return false;
    }

    // Check if spell is researched
    if (!this.spellComponent.isSpellResearched(spellType)) {
      return false;
    }

    // Check cooldown
    // noinspection RedundantIfStatementJS
    if (!this.spellComponent.canCastSpell(spellType)) {
      return false;
    }

    return true;
  }

  private isInRange(spellData: SpellData, targetTile: Vector3Simple): boolean {
    const { targeting } = spellData;
    if (targeting.mode === "self") return true;
    if (targeting.mode === "line" || targeting.mode === "cone" || targeting.mode === "teleport") {
      const origin = getGameObjectCurrentTile(this.gameObject);
      const range = targeting.mode === "teleport" ? targeting.range : targeting.length;
      return !!origin && Math.hypot(targetTile.x - origin.x, targetTile.y - origin.y) <= range;
    }
    const distance = DistanceHelper.getTileDistanceBetweenGameObjectAndTile(this.gameObject, targetTile);
    return distance !== null && distance <= targeting.range;
  }

  /** Shared by cursor, autocast and command application. The command rechecks live state. */
  isValidTarget(spellType: SpellType, tile: Vector3Simple, targetObjectId?: string): boolean {
    const spellData = spellDefinitions[spellType];
    if (!spellData) return false;
    const { targeting } = spellData;
    if (targeting.mode === "self") {
      return (
        !!getGameObjectCurrentTile(this.gameObject) &&
        (!targetObjectId || targetObjectId === getActorComponent(this.gameObject, IdComponent)?.id)
      );
    }

    if (!Number.isInteger(tile.x) || !Number.isInteger(tile.y) || !Number.isFinite(tile.z)) return false;
    if (!this.navigationService?.getTileWorldCenter(tile) || !this.isInRange(spellData, tile)) return false;
    if (targeting.mode === "unit") {
      const index = getSceneService(this.gameObject.scene, ActorIndexSystem);
      const target = targetObjectId ? index?.getActorById(targetObjectId) : undefined;
      return (
        !!target && !!index?.getActorsAtTile(tile).includes(target) && this.canAffectActor(target, targeting.filter)
      );
    }
    if (targetObjectId !== undefined) return false;
    if (targeting.mode === "line") {
      const originTile = getGameObjectCurrentTile(this.gameObject);
      return (
        !!originTile && (originTile.x !== tile.x || originTile.y !== tile.y) && !!this.getLinePreview(spellType, tile)
      );
    }
    if (targeting.mode === "cone") {
      const originTile = getGameObjectCurrentTile(this.gameObject);
      return (
        !!originTile && (originTile.x !== tile.x || originTile.y !== tile.y) && !!this.getConePreview(spellType, tile)
      );
    }
    return targeting.mode !== "teleport" || !!resolveTeleportLanding(this.gameObject, tile);
  }

  /** Checks whether an actor can receive the spell's effects before autocast aims at its tile. */
  canAffectTarget(spellType: SpellType, actor: Phaser.GameObjects.GameObject): boolean {
    const targeting = spellDefinitions[spellType]?.targeting;
    if (targeting?.mode === "self") {
      return targeting.filter ? this.canAffectActor(actor, targeting.filter) : actor === this.gameObject;
    }
    return !!(targeting && "filter" in targeting && targeting.filter && this.canAffectActor(actor, targeting.filter));
  }

  /** Keeps the origin, width and reach identical between the reticle and damage resolution. */
  getLinePreview(spellType: SpellType, tile: Vector2Simple) {
    const targeting = spellDefinitions[spellType]?.targeting;
    if (targeting?.mode !== "line") return undefined;
    const origin = getGameObjectLogicalTransform(this.gameObject);
    const aim = this.navigationService?.getTileWorldCenter(tile);
    const tilemap = getSceneComponent(this.gameObject.scene, TilemapComponent)?.tilemap;
    if (!origin || !aim || !tilemap) return undefined;
    return createSpellLine(origin, aim, targeting.length, targeting.width, tilemap.tileWidth, tilemap.tileHeight);
  }

  /** Keeps the origin, angle and reach identical between the reticle and cone resolution. */
  getConePreview(spellType: SpellType, tile: Vector2Simple) {
    const targeting = spellDefinitions[spellType]?.targeting;
    if (targeting?.mode !== "cone") return undefined;
    const origin = getGameObjectLogicalTransform(this.gameObject);
    const aim = this.navigationService?.getTileWorldCenter(tile);
    const tilemap = getSceneComponent(this.gameObject.scene, TilemapComponent)?.tilemap;
    if (!origin || !aim || !tilemap) return undefined;
    return createSpellCone(
      origin,
      aim,
      targeting.length,
      targeting.angleDegrees,
      tilemap.tileWidth,
      tilemap.tileHeight
    );
  }

  private castSpell(spellType: SpellType, targetTile: Vector3Simple, command: CastSpellCommand): boolean {
    if (!this.canCastSpell(spellType) || !this.isValidTarget(spellType, targetTile, command.targetObjectId))
      return false;
    const spellData = spellDefinitions[spellType];
    const { targeting } = spellData;
    const casterTile = targeting.mode === "self" ? getGameObjectCurrentTile(this.gameObject) : undefined;
    const targetTileXYZ = casterTile ? { ...casterTile, z: 0 } : targetTile;

    if (targeting.mode === "teleport") {
      const landing = resolveTeleportLanding(this.gameObject, targetTileXYZ);
      if (!landing) return false;
      const departure = getGameObjectLogicalTransform(this.gameObject);
      const departureTile = getGameObjectCurrentTile(this.gameObject);
      this.actorTranslateComponent?.turnTowardsPosition(landing);
      playTeleportDeparture(this.gameObject, spellData.castAnimation);
      if (departure && departureTile && this.isTileVisible(departureTile)) {
        playIsometricShockwave(this.gameObject.scene, departure, 0.9, 0x77ccff, { durationMs: 280 });
      }
      this.playCastSound(spellData.sounds?.cast);
      if (!relocateSpellCaster(this.gameObject, landing)) return false;
      if (this.isTileVisible(targetTileXYZ)) {
        playIsometricShockwave(this.gameObject.scene, landing, 1.0, 0xaa88ff, { durationMs: 320 });
      }
      if (targeting.arrivalAnimation) {
        this.animationActorComponent?.playCustomAnimation(targeting.arrivalAnimation, {
          forceRestart: true,
          repeat: 0,
          returnToIdle: true
        });
      }
      this.playImpactSound(spellData.sounds?.impact, targetTileXYZ, landing);
      this.spellComponent?.startCooldown(spellType);
      return true;
    }

    // Turn towards target
    const worldXY = this.navigationService?.getTileWorldCenter(targetTileXYZ);
    if (this.actorTranslateComponent && worldXY) {
      this.actorTranslateComponent.turnTowardsPosition(worldXY);
    }

    // Play cast animation (fall back to the actor's attack animation for non-caster units like warriors/workers)
    if (this.animationActorComponent && spellData.castAnimation) {
      if (this.animationActorComponent.hasAnimation(spellData.castAnimation)) {
        this.animationActorComponent.playCustomAnimation(spellData.castAnimation, {
          forceRestart: true,
          repeat: 0,
          returnToIdle: true
        });
      } else {
        this.animationActorComponent.playOrderAnimation(OrderType.Attack, {
          forceRestart: true,
          repeat: 0,
          returnToIdle: true
        });
      }
    }

    this.playCastSound(spellData.sounds?.cast);

    const effectId = command?.execution?.effectId ?? command?.execution?.commandId ?? `spell:${spellType}`;
    // Projectile gameplay is scheduled on simulation ticks; the tween is presentation only.
    if (spellData.projectile) {
      const flightDurationMs = this.spawnProjectile(spellData, targetTileXYZ);
      const tickService = getSceneService(this.gameObject.scene, SimulationTickService);
      const casterId = getActorComponent(this.gameObject, IdComponent)?.id;
      if (flightDurationMs === null || !tickService || !command?.execution || !this.spellComponent || !casterId) {
        return false;
      }
      this.spellComponent.enqueueImpact({
        effectId,
        commandId: command.execution.commandId,
        commitmentKey: command.execution.commitmentKey,
        playerNumber: command.playerNumber,
        authorityEpoch: command.execution.authorityEpoch,
        sequence: command.execution.sequence,
        ...(command.execution.intentId ? { intentId: command.execution.intentId } : {}),
        casterIds: [casterId],
        spellType,
        targetObjectId: command.targetObjectId,
        targetTile: targetTileXYZ,
        dueTick:
          tickService.currentTick + Math.max(1, Math.ceil(flightDurationMs / SimulationTickService.TICK_INTERVAL_MS))
      });
    } else if (spellData.delayedImpact) {
      const tickService = getSceneService(this.gameObject.scene, SimulationTickService);
      const casterId = getActorComponent(this.gameObject, IdComponent)?.id;
      if (!worldXY || !tickService || !command?.execution || !this.spellComponent || !casterId) {
        return false;
      }
      this.spellComponent.enqueueImpact({
        effectId,
        commandId: command.execution.commandId,
        commitmentKey: command.execution.commitmentKey,
        playerNumber: command.playerNumber,
        authorityEpoch: command.execution.authorityEpoch,
        sequence: command.execution.sequence,
        ...(command.execution.intentId ? { intentId: command.execution.intentId } : {}),
        casterIds: [casterId],
        spellType,
        targetObjectId: command.targetObjectId,
        targetTile: targetTileXYZ,
        dueTick:
          tickService.currentTick +
          Math.max(1, Math.ceil(spellData.delayedImpact.delayMs / SimulationTickService.TICK_INTERVAL_MS))
      });
      this.startDelayedWarningFeedback(spellData, effectId, targetTileXYZ, worldXY);
    } else {
      // Instant cast - apply effects immediately
      if (!this.applySpellEffects(spellData, targetTileXYZ, command)) return false;
      if (worldXY) this.playImpactSound(spellData.sounds?.impact, targetTileXYZ, worldXY);
    }

    // Start cooldown
    if (this.spellComponent) {
      this.spellComponent.startCooldown(spellType);
    }

    return true;
  }

  private applyCastCommand(command: CastSpellCommand, actorId: string): void {
    const commandBus = getSceneService(this.gameObject.scene, CommandBusService)!;
    const spellType = command.spellType as SpellType;
    if (!this.spellComponent?.availableSpells.includes(spellType)) {
      commandBus.reportOutcome(command, "rejected", "unsupported_action", [actorId]);
      return;
    }
    if (!this.spellComponent.canCastSpell(spellType)) {
      commandBus.reportOutcome(command, "rejected", "cooldown_active", [actorId]);
      return;
    }
    if (!this.castSpell(spellType, command.tileVec3, command)) {
      commandBus.reportOutcome(command, "rejected", "invalid_target", [actorId]);
      return;
    }
    const effectId = command.execution?.effectId ?? command.execution?.commandId ?? "spell";
    const spellData = spellDefinitions[spellType];
    const isDeferred = !!spellData?.projectile || !!spellData?.delayedImpact;
    commandBus.reportOutcome(command, "applied", "applied", [actorId], [effectId]);
    commandBus.reportOutcome(command, isDeferred ? "active" : "completed", "applied", [actorId], [effectId]);
  }

  private applyDueImpacts(tick: number): void {
    const impacts = this.spellComponent?.takeDueImpacts(tick) ?? [];
    const commandBus = getSceneService(this.gameObject.scene, CommandBusService);
    for (const impact of impacts) {
      const cleanupWarning = this.activeWarningCleanups.get(impact.effectId);
      if (cleanupWarning) {
        cleanupWarning();
        this.activeWarningCleanups.delete(impact.effectId);
      }
      const spellData = spellDefinitions[impact.spellType as SpellType];
      const targetWorld = this.navigationService?.getTileWorldCenter(impact.targetTile);
      const applied =
        !!spellData &&
        !!targetWorld &&
        this.onProjectileImpact(spellData, impact.targetTile, targetWorld, impact.targetObjectId);
      commandBus?.reportPersistedOutcome(this.outcomeFromImpact(impact, tick, applied));
    }
  }

  private outcomeFromImpact(impact: PendingSpellImpactData, tick: number, applied: boolean): GameCommandOutcome {
    return {
      schemaVersion: 1,
      kind: applied ? "completed" : "failed",
      reason: applied ? "applied" : "application_failed",
      tick,
      playerNumber: impact.playerNumber,
      commandId: impact.commandId,
      commitmentKey: impact.commitmentKey,
      authorityEpoch: impact.authorityEpoch,
      sequence: impact.sequence,
      ...(impact.intentId ? { intentId: impact.intentId } : {}),
      effectId: impact.effectId,
      actorIds: [...impact.casterIds],
      worldLinkIds: [impact.effectId]
    };
  }

  private spawnProjectile(spellData: SpellData, targetPosition: Vector2Simple): number | null {
    const projectile = spellData.projectile;
    if (!projectile) return null;

    const position = getGameObjectBounds(this.gameObject);
    if (!position) return null;

    // Convert target tile position to world position
    const targetWorld = this.navigationService?.getTileWorldCenter(targetPosition);
    if (!targetWorld) return null;

    // Create projectile sprite
    const projectileSprite =
      PhaserProjectileFactory.create(this.gameObject.scene, projectile.type) ??
      PhaserProjectileFactory.create(this.gameObject.scene, ProjectileType.FrostBoltProjectile); // Default to frost bolt

    if (!projectileSprite) return null;

    this.stopProjectile();
    this.projectileSprite = projectileSprite;
    this.gameObject.scene.add.existing(projectileSprite);
    projectileSprite.setOrigin(0.5, 0.5);
    DepthHelper.setActorDepth(this.gameObject);

    // Check spawn behavior config (default to 'launch')
    const spawnBehavior = projectile.spawnBehavior ?? { type: "launch" };

    if (spawnBehavior.type === "fall") {
      // Projectile falls from above target
      const spawnOffsetY = spawnBehavior.spawnOffsetY ?? -200; // Default 200 pixels above
      projectileSprite.setPosition(targetWorld.x, targetWorld.y + spawnOffsetY);
      projectileSprite.setDepth(targetWorld.y + 1);

      // Set rotation to point downward
      if (!projectile.orientation.randomizeOrientation) {
        projectileSprite.setRotation(Phaser.Math.DegToRad(90)); // Point straight down
      }

      // Calculate flight time based on vertical distance
      const projectileSpeed = projectile.speed;
      const distance = Math.abs(spawnOffsetY);
      const duration = (distance / projectileSpeed) * 1000;

      // Animate projectile falling straight down
      this.projectileTween = this.gameObject.scene.tweens.add({
        targets: projectileSprite,
        y: targetWorld.y,
        duration: duration,
        ease: spawnBehavior.ease ?? "Cubic.easeIn", // Default to gravity-like acceleration
        onComplete: () => {
          this.stopProjectile();
        }
      });
      return duration;
    } else {
      // Normal projectile behavior - launch from caster to target
      projectileSprite.setPosition(position.centerX, position.centerY);

      // Calculate flight time
      const projectileSpeed = projectile.speed;
      const distance = Phaser.Math.Distance.Between(position.centerX, position.centerY, targetWorld.x, targetWorld.y);
      const duration = (distance / projectileSpeed) * 1000;

      // Rotate projectile towards target
      if (!projectile.orientation.randomizeOrientation) {
        const angle = Phaser.Math.Angle.Between(position.centerX, position.centerY, targetWorld.x, targetWorld.y);
        projectileSprite.setRotation(angle);
      }

      // Animate projectile flight
      this.projectileTween = this.gameObject.scene.tweens.add({
        targets: projectileSprite,
        x: targetWorld.x,
        y: targetWorld.y,
        duration: duration,
        ease: spawnBehavior.ease ?? "Linear", // Default to linear movement
        onComplete: () => {
          this.stopProjectile();
        }
      });

      if (projectile.orientation.randomizeOrientation && projectile.orientation.rotationSpeed) {
        this.projectileRotationTween = this.gameObject.scene.tweens.add({
          targets: projectileSprite,
          angle: 360,
          duration: projectile.orientation.rotationSpeed,
          repeat: -1
        });
      }
      return duration;
    }
  }

  private onProjectileImpact(
    spellData: SpellData,
    targetTilePosition: Vector2Simple,
    targetWorldPosition: Vector2Simple,
    targetObjectId?: string
  ): boolean {
    if (!Number.isFinite(targetWorldPosition.x) || !Number.isFinite(targetWorldPosition.y)) return false;
    this.playImpactEffect(spellData, targetTilePosition, targetWorldPosition);

    // Play impact sound
    this.playImpactSound(spellData.sounds?.impact, targetTilePosition, targetWorldPosition);

    // Apply spell effects
    return this.applySpellEffects(spellData, targetTilePosition, undefined, targetObjectId);
  }

  /**
   * Plays cosmetic impact feedback from the projectile's resolved position when
   * that tile is currently visible to the local player.
   */
  private playImpactSound(
    impactSound: SoundDefinition | undefined,
    targetTilePosition: Vector2Simple,
    targetWorldPosition: Vector2Simple
  ): (() => void) | undefined {
    if (!impactSound || !this.audioService) return undefined;
    if (!this.isTileVisible(targetTilePosition)) return undefined;
    // Tick-based impacts can resolve after the presentation projectile has been destroyed.
    const source = this.gameObject.scene.add.zone(targetWorldPosition.x, targetWorldPosition.y, 1, 1);
    const playback = this.audioService.playSpatialAudioSprite(
      source,
      impactSound.key,
      impactSound.spriteName,
      undefined,
      {
        onComplete: () => source.destroy()
      }
    );
    if (!playback) {
      source.destroy();
      return undefined;
    }
    return () => {
      playback.stop();
      if (source.active !== false) source.destroy();
    };
  }

  /** Plays configured cast feedback only while the caster remains visible to the local player. */
  private playCastSound(castSound: SoundDefinition | undefined): void {
    const casterTilePosition = getGameObjectCurrentTile(this.gameObject);
    if (!castSound || !this.audioService || !casterTilePosition || !this.isTileVisible(casterTilePosition)) return;

    this.audioService.playSpatialAudioSprite(this.gameObject, castSound.key, castSound.spriteName);
  }

  /**
   * Starts cosmetic telegraph warning VFX and audio at the target tile when that tile
   * is visible to the local player (including enemies under the shaking ground).
   */
  private startDelayedWarningFeedback(
    spellData: SpellData,
    effectId: string,
    targetTile: Vector2Simple,
    targetWorld: Vector2Simple
  ): void {
    if (!spellData.delayedImpact || !this.isTileVisible(targetTile)) return;
    this.activeWarningCleanups.get(effectId)?.();
    const cleanupVisual =
      spellData.targeting.mode === "circle"
        ? playSandWormWarning(
            this.gameObject.scene,
            targetWorld,
            spellData.targeting.radius,
            spellData.delayedImpact.delayMs,
            spellData.delayedImpact.warningColor
          )
        : undefined;
    const stopWarningSound = this.playImpactSound(spellData.sounds?.warning, targetTile, targetWorld);
    if (cleanupVisual || stopWarningSound) {
      this.activeWarningCleanups.set(effectId, () => {
        cleanupVisual?.();
        stopWarningSound?.();
      });
    }
  }

  /** Creates cosmetic impact VFX at a visible resolved position without affecting spell resolution. */
  private playImpactEffect(
    spellData: SpellData,
    targetTilePosition: Vector2Simple,
    targetWorldPosition: Vector2Simple
  ): void {
    if (!this.isTileVisible(targetTilePosition)) return;

    if (spellData.type === SpellType.SandWorm && spellData.targeting.mode === "circle") {
      playSandWormEruption(this.gameObject.scene, targetWorldPosition, spellData.targeting.radius);
      return;
    }
    if (spellData.type === SpellType.Snowstorm && spellData.targeting.mode === "circle") {
      playSnowstormBlizzard(this.gameObject.scene, targetWorldPosition, spellData.targeting.radius);
      return;
    }
    if (spellData.type === SpellType.FrostNova && spellData.targeting.mode === "circle") {
      playFrostNovaBurst(this.gameObject.scene, targetWorldPosition, spellData.targeting.radius);
      return;
    }

    const impactAnimation = spellData.projectile?.impactAnimation;
    if (impactAnimation) {
      const animation = impactAnimation.anims[Math.floor(Math.random() * impactAnimation.anims.length)];
      if (animation) {
        const impactSprite = EffectsAnims.createAndPlayEffectAnimation(
          this.gameObject.scene,
          animation,
          targetWorldPosition.x,
          targetWorldPosition.y
        );
        // Impacts resolve independently of the presentation projectile's lifetime.
        impactSprite.setDepth(targetWorldPosition.y + 1);
        if (impactAnimation.tint !== undefined) impactSprite.setTint(impactAnimation.tint);
      }
    }

    if (spellData.type === SpellType.Surstromming && spellData.targeting.mode === "circle") {
      playIsometricShockwave(
        this.gameObject.scene,
        targetWorldPosition,
        spellData.targeting.radius,
        spellData.tintColor ?? 0x66cc33,
        { durationMs: 360 }
      );
    }
  }

  /** Plays cosmetic VFX for instant (non-projectile) spells. */
  private playInstantSpellVfx(
    spellData: SpellData,
    targetPosition: Vector2Simple,
    affectedActors: Phaser.GameObjects.GameObject[]
  ): void {
    const casterTile = getGameObjectCurrentTile(this.gameObject);
    const visibleAtTarget = this.isTileVisible(targetPosition);
    const visibleAtCaster = !!casterTile && this.isTileVisible(casterTile);
    if (!visibleAtTarget && !visibleAtCaster) return;

    if (spellData.type === SpellType.WendigoBranches && spellData.targeting.mode === "line") {
      const origin = getGameObjectLogicalTransform(this.gameObject);
      const aim = this.navigationService?.getTileWorldCenter(targetPosition);
      const tilemap = getSceneComponent(this.gameObject.scene, TilemapComponent)?.tilemap;
      if (origin && aim && tilemap) {
        playLivingBranchesLine(
          this.gameObject.scene,
          origin,
          aim,
          spellData.targeting.length,
          tilemap.tileWidth,
          tilemap.tileHeight
        );
      }
      return;
    }

    if (spellData.type === SpellType.WendigoStomp && spellData.targeting.mode === "self") {
      const origin = getGameObjectLogicalTransform(this.gameObject);
      if (origin && visibleAtCaster) {
        playStompShockwave(this.gameObject.scene, origin, spellData.targeting.radius ?? 3);
      }
      return;
    }

    if (spellData.targeting.mode === "cone") {
      const cone = this.getConePreview(spellData.type, targetPosition);
      if (cone) {
        const pulses = spellData.type === SpellType.BansheeScream ? 3 : 2;
        playConeWave(this.gameObject.scene, cone, spellData.tintColor ?? 0x8877ff, pulses);
      }
      return;
    }

    if (spellData.type === SpellType.HealingLight) {
      for (const target of affectedActors) {
        const pos = getGameObjectLogicalTransform(target);
        if (pos) playHealBurst(this.gameObject.scene, pos, spellData.tintColor ?? 0x44ff99);
      }
      return;
    }

    if (spellData.type === SpellType.HealingTotem && visibleAtTarget) {
      const pos = this.navigationService?.getTileWorldCenter(targetPosition);
      if (pos) playIsometricShockwave(this.gameObject.scene, pos, 1.4, spellData.tintColor ?? 0x00ff88);
    }
  }

  /** Treats fog absence, explored tiles, and unexplored tiles as non-visible cosmetic locations. */
  private isTileVisible(tilePosition: Vector2Simple): boolean {
    return this.fogOfWarComponent?.getTileVisibility(tilePosition.x, tilePosition.y) === "visible";
  }

  private applySpellEffects(
    spellData: SpellData,
    targetPosition: Vector2Simple,
    command?: CastSpellCommand,
    targetObjectId?: string
  ): boolean {
    if (spellData.type === SpellType.DigTunnel) {
      return (
        getSceneService(this.gameObject.scene, TunnelNetworkService)?.startBadgerDig(this.gameObject, targetPosition) ??
        false
      );
    }

    if (spellData.revealTrapsForMs && spellData.targeting.mode === "circle") {
      const scene = this.gameObject.scene;
      const playerNumber = command?.playerNumber;
      const index = getSceneService(scene, ActorIndexSystem);
      if (playerNumber === undefined || !index) return false;
      revealEnemyTraps(
        scene,
        index,
        playerNumber,
        targetPosition,
        spellData.targeting.radius,
        spellData.revealTrapsForMs
      );
      const center = this.navigationService?.getTileWorldCenter(targetPosition);
      const viewer = getCurrentPlayerNumber(scene);
      if (center && this.isTileVisible(targetPosition) && viewer !== undefined && arePlayersAllied(scene, playerNumber, viewer)) {
        playRevealTrapsPulse(scene, center, spellData.targeting.radius, spellData.tintColor ?? 0xffd489);
      }
      return true;
    }

    // Handle persistent zone spells
    if (spellData.persistentZone) {
      return this.createPersistentZone(spellData, targetPosition);
    }

    // Handle spawn prefab spells
    if (spellData.spawnPrefab) {
      const spawned = this.spawnPrefab(spellData, targetPosition, command);
      if (spawned) this.playInstantSpellVfx(spellData, targetPosition, []);
      return spawned;
    }

    const addressedTargetId = command?.targetObjectId ?? targetObjectId;
    const affectedActors = this.findAffectedActors(spellData, targetPosition, addressedTargetId);
    if (spellData.targeting.mode === "unit" && affectedActors.length === 0) return false;
    // Capture positions before damage in case lethal hits destroy actors synchronously.
    const sandWormBloodPositions =
      spellData.type === SpellType.SandWorm &&
      affectedActors.length > 0 &&
      this.isTileVisible(targetPosition) &&
      typeof this.gameObject.scene.add?.sprite === "function"
        ? affectedActors
            .map((actor) => getGameObjectLogicalTransform(actor))
            .filter((pos): pos is Vector3Simple => pos !== null)
        : [];
    for (const actor of affectedActors) this.applyEffectsToActor(spellData, actor);
    for (const pos of sandWormBloodPositions) {
      const blood = EffectsAnims.createAndPlayBloodAnimation(this.gameObject.scene, pos.x, pos.y);
      blood?.setDepth?.(pos.y + 7);
    }
    if (!spellData.projectile && !spellData.delayedImpact) {
      this.playInstantSpellVfx(spellData, targetPosition, affectedActors);
    }
    return true;
  }

  private findAffectedActors(
    spellData: SpellData,
    targetPosition: Vector2Simple,
    targetObjectId?: string
  ): Phaser.GameObjects.GameObject[] {
    const { targeting } = spellData;
    if (targeting.mode === "self") {
      if (!targeting.radius || !targeting.filter) return [this.gameObject];
      const originWorld =
        getGameObjectLogicalTransform(this.gameObject) ?? this.navigationService?.getTileWorldCenter(targetPosition);
      if (!originWorld) return [];
      return this.findActorsInIsometricCircle(originWorld, targeting.radius, targeting.filter);
    }
    if (targeting.mode === "teleport" || !targeting.filter) return [];
    const filter = targeting.filter;
    if (targeting.mode === "unit") {
      const index = getSceneService(this.gameObject.scene, ActorIndexSystem);
      const target = targetObjectId ? index?.getActorById(targetObjectId) : undefined;
      return target && this.canAffectActor(target, filter) ? [target] : [];
    }

    if (targeting.mode === "cone") {
      const cone = this.getConePreview(spellData.type, targetPosition);
      if (!cone) return [];
      const actors = new Set<Phaser.GameObjects.GameObject>();
      for (const actor of this.gameObject.scene.children.list) {
        if (!this.canAffectActor(actor, filter)) continue;
        const center = getGameObjectLogicalTransform(actor);
        if (center && cone.contains(center)) actors.add(actor);
      }
      return [...actors];
    }

    const targetWorld = this.navigationService?.getTileWorldCenter(targetPosition);
    if (!targetWorld) return [];
    const line = targeting.mode === "line" ? this.getLinePreview(spellData.type, targetPosition) : undefined;
    if (targeting.mode === "line" && !line) return [];
    if (line) {
      const actors = new Set<Phaser.GameObjects.GameObject>();
      for (const actor of this.gameObject.scene.children.list) {
        if (!this.canAffectActor(actor, filter)) continue;
        const center = getGameObjectLogicalTransform(actor);
        if (center && line.contains(center)) actors.add(actor);
      }
      return [...actors];
    }

    if (targeting.mode === "circle") {
      // Snowstorm exposure is membership in the impact area. Terrain and cover do not shield it.
      return this.findActorsInIsometricCircle(targetWorld, targeting.radius, filter);
    }

    return [];
  }

  private findActorsInIsometricCircle(
    centerWorld: Vector2Simple,
    radiusTiles: number,
    filter: SpellTargetFilter
  ): Phaser.GameObjects.GameObject[] {
    const radiusX = radiusTiles * TilemapComponent.tileWidth;
    const actors = new Set<Phaser.GameObjects.GameObject>();
    for (const actor of this.gameObject.scene.children.list) {
      if (!this.canAffectActor(actor, filter)) continue;
      const bounds = getGameObjectBounds(actor);
      if (!bounds) continue;
      const dx = bounds.centerX - centerWorld.x;
      const dy = (bounds.centerY - centerWorld.y) / 0.5;
      if (Math.hypot(dx, dy) <= radiusX) {
        actors.add(actor);
      }
    }
    return [...actors];
  }

  private canAffectActor(actor: Phaser.GameObjects.GameObject, filter: SpellTargetFilter): boolean {
    const casterOwner = this.ownerComponent?.getOwner();
    if (actor.active === false || !getActorComponent(actor, HealthComponent)?.alive) return false;
    if (isActorUntargetableByEnemy(actor, casterOwner) || !this.isActorInSupportedDomain(actor, filter)) return false;
    if (actor === this.gameObject) return filter.self;
    const relation = getPlayerRelation(
      this.gameObject.scene,
      casterOwner,
      getActorComponent(actor, OwnerComponent)?.getOwner()
    );
    if (relation === "enemy") return filter.enemies;
    return (relation === "self" || relation === "ally") && filter.allies;
  }

  private applyEffectsToActor(spellData: SpellData, target: Phaser.GameObjects.GameObject): void {
    const healthComponent = getActorComponent(target, HealthComponent);
    const statusEffectComponent = getActorComponent(target, StatusEffectComponent);
    const sourceActorId = getActorComponent(this.gameObject, IdComponent)?.id;
    const source = sourceActorId ? { sourceActorId } : {};

    // Apply instant damage
    if (spellData.instantDamage && healthComponent && spellData.damageType !== undefined) {
      healthComponent.takeDamage(spellData.instantDamage, spellData.damageType, this.gameObject);
    }

    // Apply instant heal
    if (spellData.instantHeal && healthComponent) {
      healthComponent.heal(spellData.instantHeal, this.gameObject);
    }

    // Apply DoT effect
    if (spellData.dotDamage && spellData.dotDuration && statusEffectComponent) {
      const dotEffect: StatusEffectData = {
        type: this.getDotEffectType(spellData),
        duration: spellData.dotDuration,
        remainingTime: spellData.dotDuration,
        damagePerTick: spellData.dotDamage,
        tickInterval: spellData.dotTickInterval ?? 1000,
        damageType: spellData.damageType,
        tintColor: spellData.tintColor,
        ...source
      };
      statusEffectComponent.applyEffect(dotEffect);
    }

    // Apply HoT effect
    if (spellData.hotHeal && spellData.hotDuration && statusEffectComponent) {
      const hotEffect: StatusEffectData = {
        type: StatusEffectType.Regenerating,
        duration: spellData.hotDuration,
        remainingTime: spellData.hotDuration,
        healPerTick: spellData.hotHeal,
        tickInterval: spellData.hotTickInterval ?? 1000,
        tintColor: spellData.tintColor,
        ...source
      };
      statusEffectComponent.applyEffect(hotEffect);
    }

    // Apply stun effect
    if (spellData.stunDuration && statusEffectComponent) {
      const stunEffect: StatusEffectData = {
        type: this.getStunEffectType(spellData),
        duration: spellData.stunDuration,
        remainingTime: spellData.stunDuration,
        tintColor: spellData.tintColor,
        ...source
      };
      statusEffectComponent.applyEffect(stunEffect);
    }

    // Apply slow effect
    if (spellData.slowDuration && spellData.slowAmount && statusEffectComponent) {
      const slowEffect: StatusEffectData = {
        type: StatusEffectType.Slowed,
        duration: spellData.slowDuration,
        remainingTime: spellData.slowDuration,
        movementSpeedModifier: spellData.slowAmount,
        tintColor: spellData.tintColor,
        ...source
      };
      statusEffectComponent.applyEffect(slowEffect);
    }
  }

  private isActorInSupportedDomain(target: Phaser.GameObjects.GameObject, filter: SpellTargetFilter): boolean {
    if (!filter.domains?.length) return true;
    const domain = getActorComponent(target, FlyingComponent) ? "air" : isWaterUnit(target) ? "water" : "land";
    return filter.domains.includes(domain);
  }

  private getDotEffectType(spellData: SpellData): StatusEffectType {
    switch (spellData.damageType) {
      case DamageType.Fire:
        return StatusEffectType.Burning;
      case DamageType.Poison:
        return StatusEffectType.Poisoned;
      case DamageType.Frost:
        return StatusEffectType.Frozen;
      default:
        return StatusEffectType.Burning;
    }
  }

  private getStunEffectType(spellData: SpellData): StatusEffectType {
    switch (spellData.damageType) {
      case DamageType.Frost:
        return StatusEffectType.Frozen;
      case DamageType.Fire:
        return StatusEffectType.Burning;
      default:
        return StatusEffectType.Stunned;
    }
  }

  private createPersistentZone(spellData: SpellData, targetPosition: Vector2Simple): boolean {
    const { targeting, persistentZone } = spellData;
    if (targeting.mode !== "circle" || !persistentZone || !this.aoeZoneManager) return false;

    const targetWorld = this.navigationService?.getTileWorldCenter(targetPosition);
    if (!targetWorld) return false;

    // Create the status effect that will be applied while inside the zone
    const zoneEffectDuration = Math.max(
      persistentZone.tickInterval,
      spellData.dotDuration ?? spellData.hotDuration ?? persistentZone.tickInterval
    );
    const effectWhileInside: StatusEffectData = {
      type: targeting.filter.enemies ? StatusEffectType.Burning : StatusEffectType.Regenerating,
      duration: zoneEffectDuration,
      remainingTime: zoneEffectDuration,
      damagePerTick: spellData.dotDamage,
      damageType: spellData.damageType,
      healPerTick: spellData.hotHeal,
      tickInterval: spellData.dotTickInterval ?? spellData.hotTickInterval ?? 1000,
      tintColor: spellData.tintColor
    };

    this.aoeZoneManager.createZone({
      spellType: spellData.type,
      worldPosition: targetWorld,
      radius: targeting.radius,
      duration: persistentZone.duration,
      tickInterval: persistentZone.tickInterval,
      effectWhileInside,
      affectsAllies: targeting.filter.allies,
      affectsEnemies: targeting.filter.enemies,
      visualEffect: persistentZone.visualEffect,
      ...(spellData.sounds?.loop ? { sounds: { loopSprite: spellData.sounds.loop } } : {}),
      tintColor: spellData.tintColor,
      sourcePlayerId: this.ownerComponent?.getOwner() ?? -1
    });
    return true;
  }

  private spawnPrefab(spellData: SpellData, targetPosition: Vector2Simple, command?: CastSpellCommand): boolean {
    if (!spellData.spawnPrefab) return false;

    const sceneActorCreator = getSceneService(this.gameObject.scene, SceneActorCreator);
    if (!sceneActorCreator) {
      console.error("SceneActorCreator not found");
      return false;
    }

    // Convert tile position to world position
    const worldPosition = IsoHelper.isometricTileToWorldXY(this.gameObject.scene, targetPosition.x, targetPosition.y);
    const position: Vector3Simple = {
      x: worldPosition.x,
      y: worldPosition.y,
      z: 0
    };

    // Get owner if inheritOwner is set
    const ownerId =
      spellData.spawnPrefab.inheritOwner && this.ownerComponent ? this.ownerComponent.getOwner() : undefined;

    // Spawn the prefab using helper
    let newGameObject: Phaser.GameObjects.GameObject | undefined;
    try {
      newGameObject = sceneActorCreator.createFinishedActor(spellData.spawnPrefab.prefabName, position, ownerId);
    } catch {
      return false;
    }
    if (!newGameObject) return false;

    const duration = spellData.spawnPrefab.duration;
    const actorId = newGameObject ? getActorComponent(newGameObject, IdComponent)?.id : undefined;
    const tickService = getSceneService(this.gameObject.scene, SimulationTickService);
    const expiryService = getSceneService(this.gameObject.scene, SummonExpiryService);
    if (duration && actorId && tickService && expiryService) {
      const commandId = command?.execution?.commandId ?? `summon:${actorId}`;
      expiryService.register({
        actorId,
        effectId: command?.execution?.effectId ?? commandId,
        commandId,
        dueTick: tickService.currentTick + Math.max(1, Math.ceil(duration / SimulationTickService.TICK_INTERVAL_MS))
      });
    }
    return true;
  }

  private stopProjectile(): void {
    if (this.projectileTween) {
      this.projectileTween.stop();
      this.projectileTween = undefined;
    }
    if (this.projectileRotationTween) {
      this.projectileRotationTween.stop();
      this.projectileRotationTween = undefined;
    }
    if (this.projectileSprite) {
      this.projectileSprite.destroy();
      this.projectileSprite = undefined;
    }
  }
}
