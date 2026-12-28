import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import Phaser from "phaser";
import { type AttackData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/attack-data";
import { HealthComponent } from "./health-component";
import { StatusEffectComponent } from "../../status-effect/status-effect-component";
import { getActorComponent } from "../../../../data/actor-component";
import type { Subscription } from "rxjs";
import { AnimationActorComponent } from "../../animation/animation-actor-component";
import { getHighGroundRangeBonus } from "../high-ground.helper";
import { isWithinAttackRange } from "../attack-range";
import {
  getGameObjectBounds,
  getGameObjectDepth,
  getGameObjectLogicalTransform,
  getGameObjectVisibility,
  isGameObjectActiveInActiveScene,
  onObjectReady
} from "../../../../data/game-object-helper";
import { OrderType } from "../../../../ai/order-type";
import { ActorTranslateComponent } from "../../movement/actor-translate-component";
import { getGameObjectDirectionBetweenTiles } from "../../../systems/movement.system";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { AudioService } from "../../../../world/services/audio.service";
import { DepthHelper } from "../../../../world/services/depth.helper";
import { ActorIndexSystem } from "../../../../world/services/ActorIndexSystem";
import { DistanceHelper } from "../../../../library/distance-helper";
import { EffectsAnims } from "../../../../animations/effects";
import { FlyingComponent } from "../../movement/flying-component";
import { type AttackComponentData } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AnimationOptions } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-options";
import type { ProjectileData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/projectile-data";
import type { AttackDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/attack-definition";
import type { IsoDirection } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/iso-directions";
import { TilemapComponent } from "../../../../world/tilemap/tilemap.component";
import { CancelableSimDelay } from "../../../../world/services/simulation-time";
import { SimulationTickService } from "../../../../world/services/simulation-tick.service";
import { PhaserProjectileFactory } from "../../../../combat/phaser-projectile-factory";
import type { PhaserProjectileGameObject } from "../../../../combat/phaser-projectile-game-object";
import { applyCampaignProgressionModifiers } from "../../../../campaign/campaign-progression-modifier";
import {
  ProjectileFiredSceneEvent,
  type ProjectileFiredSceneEventPayload
} from "../projectile-fired.scene-event";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
/**
 * Defines the game object alias used by this module. Keep values in this named domain so linked APIs and
 * storage boundaries do not drift into an unconstrained primitive.
 */
type GameObject = Phaser.GameObjects.GameObject;

export class AttackComponent {
  remainingCooldown = 0;
  private animationActorComponent?: AnimationActorComponent;
  private actorTranslateComponent?: ActorTranslateComponent;
  private audioService?: AudioService;
  private actorIndexSystem?: ActorIndexSystem;
  private projectileTween?: Phaser.Tweens.Tween;
  private rotationTween?: Phaser.Tweens.Tween;
  currentAttack: AttackData | null = null;
  private cooldownTickSub?: Subscription;
  private simulationTickService?: SimulationTickService;
  private cooldownStartedTick: number | null = null;
  private projectileSprite?: PhaserProjectileGameObject;
  private readonly projectileImpactTimers = new Set<CancelableSimDelay>();
  // track delayed fire so we can cancel before projectile spawns
  private fireTimer?: CancelableSimDelay;
  private hitTimer?: CancelableSimDelay;
  private pendingHit?: NonNullable<AttackComponentData["pendingHit"]>;
  private initialized = false;

  private attackDefinition: AttackDefinition;

  constructor(
    private readonly gameObject: GameObject,
    initialAttackDefinition: AttackDefinition
  ) {
    this.attackDefinition = {
      ...initialAttackDefinition
    };
    gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
    onObjectReady(this.gameObject, this.init, this);
  }

  private init() {
    this.actorTranslateComponent = getActorComponent(this.gameObject, ActorTranslateComponent);
    this.animationActorComponent = getActorComponent(this.gameObject, AnimationActorComponent);
    this.audioService = getSceneService(this.gameObject.scene, AudioService);
    this.actorIndexSystem = getSceneService(this.gameObject.scene, ActorIndexSystem);
    this.simulationTickService = getSceneService(this.gameObject.scene, SimulationTickService);
    this.cooldownTickSub = this.simulationTickService?.tick$.subscribe(() => {
      this.onSimulationTick();
    });
    this.initialized = true;
    this.resumePendingHit();
  }

  private destroy() {
    this.gameObject.off(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    this.gameObject.off(HealthComponent.KilledEvent, this.destroy, this);
    this.cooldownTickSub?.unsubscribe();
    // cancel pending spawn timer (if any)
    if (this.fireTimer) {
      this.fireTimer.remove();
      this.fireTimer = undefined;
    }
    if (this.hitTimer) {
      this.hitTimer.remove();
      this.hitTimer = undefined;
      this.pendingHit = undefined;
    }
    for (const timer of this.projectileImpactTimers) {
      timer.remove();
    }
    this.projectileImpactTimers.clear();
    this.stopProjectile();
  }

  private onSimulationTick(): void {
    if (this.remainingCooldown <= 0) {
      return;
    }
    const currentTick = this.simulationTickService?.currentTick;
    // Guard against subscription-order drift: if cooldown was started this same tick,
    // do not decrement it until the next simulation tick.
    if (currentTick !== undefined && this.cooldownStartedTick === currentTick) {
      return;
    }
    this.remainingCooldown -= SimulationTickService.TICK_INTERVAL_MS;

    this.remainingCooldown = Math.max(this.remainingCooldown, 0);
    if (this.remainingCooldown <= 0) {
      this.cooldownStartedTick = null;
    }
    // if (this.remainingCooldown <= 0) {
    //   this.onCooldownReady.emit(this.gameObject);
    // }
  }

  /**
   * Determine if target is a flying unit
   * @param target The target to check
   * @returns Whether the target is flying or not
   */
  private isTargetFlying(target: GameObject): boolean {
    return !!getActorComponent(target, FlyingComponent);
  }

  /**
   * Gets the best attack for a specific enemy based on various criteria
   * including whether the enemy is flying and attack range
   */
  getAttack(enemy: GameObject): AttackData | null {
    const attacks = this.getAttacks();
    if (attacks.length === 0) return null;

    const distance = DistanceHelper.getTileDistanceBetweenGameObjects(this.gameObject, enemy);
    if (distance === null) return null;

    const isFlying = this.isTargetFlying(enemy);

    // Prefer a weapon that can fire now. Keep an out-of-range compatible weapon as an approach target.
    const availableAttacks = attacks
      .filter((attack) => !isFlying || attack.canTargetAir)
      .sort((a, b) => {
        const usableA = isWithinAttackRange(this.gameObject, enemy, a) ? 1 : 0;
        const usableB = isWithinAttackRange(this.gameObject, enemy, b) ? 1 : 0;
        return usableB - usableA || b.damage - a.damage;
      });

    if (availableAttacks.length === 0) return null;
    return availableAttacks[0]!;
  }

  useAttack(enemy: GameObject) {
    if (getActorComponent(this.gameObject, StatusEffectComponent)?.isStunned()) {
      return;
    }
    if (this.remainingCooldown > 0) {
      return;
    }

    // Get appropriate attack based on enemy type (flying/ground) and range
    const attack = this.getAttack(enemy);
    if (!attack) return;
    this.currentAttack = attack;

    if (attack.projectile) {
      this.spawnProjectileAndFire(attack, enemy);
    } else {
      this.playSharedAttackLogic(attack, enemy);
      this.scheduleInstantAttackImpact(attack, enemy);
    }

    this.remainingCooldown = applyCampaignProgressionModifiers(this.gameObject, "cooldown", attack.cooldown);
    this.cooldownStartedTick = this.simulationTickService?.currentTick ?? null;
  }

  private applyInstantAttackDamage(attack: AttackData, enemy: GameObject) {
    const targets = this.getInstantAttackTargets(attack, enemy);
    if (targets.length === 0) return;

    for (const target of targets) {
      const targetHealthComponent = getActorComponent(target, HealthComponent);
      if (!targetHealthComponent || targetHealthComponent.killed) continue;
      targetHealthComponent.takeDamage(
        applyCampaignProgressionModifiers(this.gameObject, "damage", attack.damage),
        attack.damageType,
        this.gameObject
      );
    }
  }

  private scheduleInstantAttackImpact(attack: AttackData, enemy: GameObject) {
    if (this.hitTimer) {
      this.hitTimer.remove();
      this.hitTimer = undefined;
    }
    const targetActorId = getActorComponent(enemy, IdComponent)?.id;
    const attackIndex = this.attackDefinition.attacks.indexOf(attack);
    if (targetActorId && attackIndex >= 0 && this.simulationTickService) {
      this.pendingHit = {
        targetActorId,
        attackIndex,
        dueTick: this.simulationTickService.currentTick +
          Math.ceil(attack.delays.hit / SimulationTickService.TICK_INTERVAL_MS)
      };
      const pendingHit = this.pendingHit;
      this.hitTimer = new CancelableSimDelay(this.gameObject.scene, attack.delays.hit, () => {
        this.applyPendingHit(pendingHit, enemy, attack);
      });
      return;
    }
    this.pendingHit = undefined;
    // Use CancelableSimDelay so damage fires at the same simulation tick on all clients,
    // regardless of render frame rate.
    this.hitTimer = new CancelableSimDelay(this.gameObject.scene, attack.delays.hit, () => {
      this.hitTimer = undefined;

      if (!isGameObjectActiveInActiveScene(this.gameObject) || !isGameObjectActiveInActiveScene(enemy)) return;
      const healthComponent = getActorComponent(this.gameObject, HealthComponent);
      if (!healthComponent || healthComponent.killed) return;

      this.playHitSound(attack, enemy);
      this.applyInstantAttackDamage(attack, enemy);
    });
  }

  private resumePendingHit(): void {
    if (!this.initialized || !this.pendingHit || this.hitTimer) return;
    const tickService = this.simulationTickService;
    const attack = this.attackDefinition.attacks[this.pendingHit.attackIndex];
    if (!tickService || !attack) return;

    const pendingHit = this.pendingHit;
    // Restore must not apply gameplay effects while the scene is still being reconstructed.
    const remainingTicks = Math.max(1, pendingHit.dueTick - tickService.currentTick);
    this.hitTimer = new CancelableSimDelay(
      this.gameObject.scene,
      remainingTicks * SimulationTickService.TICK_INTERVAL_MS,
      () => {
        // Actors can be restored after their attacker; resolve identity only when simulation resumes.
        if (this.pendingHit !== pendingHit) return;
        const target = this.actorIndexSystem?.getActorById(pendingHit.targetActorId);
        if (!target) {
          this.hitTimer = undefined;
          this.pendingHit = undefined;
          return;
        }
        this.applyPendingHit(pendingHit, target, attack);
      }
    );
  }

  private applyPendingHit(
    pendingHit: NonNullable<AttackComponentData["pendingHit"]>,
    target: GameObject,
    attack: AttackData
  ): void {
    if (this.pendingHit !== pendingHit) return;
    this.hitTimer = undefined;
    this.pendingHit = undefined;
    if (!isGameObjectActiveInActiveScene(this.gameObject) || !isGameObjectActiveInActiveScene(target)) return;
    const healthComponent = getActorComponent(this.gameObject, HealthComponent);
    if (!healthComponent || healthComponent.killed) return;

    this.playHitSound(attack, target);
    this.applyInstantAttackDamage(attack, target);
  }

  private getInstantAttackTargets(attack: AttackData, enemy: GameObject): GameObject[] {
    const enemyHealthComponent = getActorComponent(enemy, HealthComponent);
    if (!enemyHealthComponent || enemyHealthComponent.killed) return [];
    if (!attack.meleeAoe) return [enemy];
    if (!this.actorIndexSystem) return [enemy];

    const attackerTransform = getGameObjectLogicalTransform(this.gameObject);
    if (!attackerTransform) return [enemy];

    this.actorTranslateComponent?.turnTowardsGameObject(enemy);

    const facingVector = this.getFacingVector(attackerTransform, enemy);
    if (!facingVector) return [enemy];

    const halfAngleRadians = Phaser.Math.DegToRad(attack.meleeAoe.angleDegrees / 2);
    const minimumDotProduct = Math.cos(halfAngleRadians);
    const aoeRangePixels = attack.meleeAoe.range * TilemapComponent.tileWidth;
    const targets: GameObject[] = [];

    for (const candidate of this.actorIndexSystem.getEnemyCandidates(this.gameObject)) {
      if (!attack.canTargetAir && this.isTargetFlying(candidate)) continue;

      const candidateHealthComponent = getActorComponent(candidate, HealthComponent);
      if (!candidateHealthComponent || candidateHealthComponent.killed) continue;

      const candidateTransform = getGameObjectLogicalTransform(candidate);
      if (!candidateTransform) continue;

      const offsetX = candidateTransform.x - attackerTransform.x;
      const offsetY = candidateTransform.y - attackerTransform.y;
      const distance = Math.hypot(offsetX, offsetY);
      if (distance === 0 || distance > aoeRangePixels) continue;

      const dotProduct = (offsetX * facingVector.x + offsetY * facingVector.y) / distance;
      if (dotProduct < minimumDotProduct) continue;

      targets.push(candidate);
    }

    return targets.length > 0 ? targets : [enemy];
  }

  private getFacingVector(
    attackerTransform: { x: number; y: number },
    enemy: GameObject
  ): { x: number; y: number } | null {
    const currentDirection = this.actorTranslateComponent?.currentDirection;
    if (currentDirection) {
      return this.getFacingVectorFromDirection(currentDirection);
    }

    const enemyTransform = getGameObjectLogicalTransform(enemy);
    if (!enemyTransform) return null;

    const directionX = enemyTransform.x - attackerTransform.x;
    const directionY = enemyTransform.y - attackerTransform.y;
    const distance = Math.hypot(directionX, directionY);
    if (distance === 0) return null;

    return {
      x: directionX / distance,
      y: directionY / distance
    };
  }

  private getFacingVectorFromDirection(direction: IsoDirection): { x: number; y: number } {
    let directionVector: { x: number; y: number };

    switch (direction) {
      case "north":
        directionVector = { x: 0, y: -1 };
        break;
      case "south":
        directionVector = { x: 0, y: 1 };
        break;
      case "east":
        directionVector = { x: 1, y: 0 };
        break;
      case "west":
        directionVector = { x: -1, y: 0 };
        break;
      case "northeast":
        directionVector = { x: 1, y: -0.5 };
        break;
      case "northwest":
        directionVector = { x: -1, y: -0.5 };
        break;
      case "southeast":
        directionVector = { x: 1, y: 0.5 };
        break;
      case "southwest":
        directionVector = { x: -1, y: 0.5 };
        break;
    }

    const magnitude = Math.hypot(directionVector.x, directionVector.y);
    return {
      x: directionVector.x / magnitude,
      y: directionVector.y / magnitude
    };
  }

  private playSharedAttackLogic(attack: AttackData, enemy: GameObject) {
    if (this.actorTranslateComponent) {
      this.actorTranslateComponent.turnTowardsGameObject(enemy);
    } else if (this.animationActorComponent) {
      const direction = getGameObjectDirectionBetweenTiles(
        getGameObjectLogicalTransform(this.gameObject) ?? undefined,
        getGameObjectLogicalTransform(enemy) ?? undefined
      );
      if (direction) this.animationActorComponent.setDirection(direction, false);
    }
    if (this.animationActorComponent)
      this.animationActorComponent.playOrderAnimation(OrderType.Attack, {
        forceRestart: true
      } satisfies AnimationOptions);
    this.playAttackSound(attack, enemy);
  }

  /**
   * Schedules one ranged attack at a simulation-aligned fire boundary, then fans out its
   * authored salvo from the attacker�s captured logical transform. The callback rechecks
   * scene/activity/health before spawning, so a cancelled order or dead actor cannot
   * materialize a stale projectile after the delay.
   *
   * @see {@link spawnSingleProjectile} for per-projectile visual and cancellation setup.
   */
  private spawnProjectileAndFire(attack: AttackData, enemy: GameObject) {
    const projectile = attack.projectile;
    if (!projectile) return;
    const attackerLogical = getGameObjectLogicalTransform(this.gameObject);
    const enemyLogical = getGameObjectLogicalTransform(enemy);
    if (!attackerLogical || !enemyLogical) return;

    this.playSharedAttackLogic(attack, enemy);

    // Use CancelableSimDelay so projectile spawns at the same simulation tick on all clients.
    this.fireTimer = new CancelableSimDelay(this.gameObject.scene, attack.delays.fire, () => {
      // clear timer reference when it fires
      this.fireTimer = undefined;

      if (!isGameObjectActiveInActiveScene(this.gameObject) || !isGameObjectActiveInActiveScene(enemy)) return;
      const healthComponent = getActorComponent(this.gameObject, HealthComponent);
      if (!healthComponent || healthComponent.killed) return;
      const enemyHealthComponent = getActorComponent(enemy, HealthComponent);
      if (!enemyHealthComponent || enemyHealthComponent.killed) return;

      const targetX = enemyLogical.x;
      const targetY = enemyLogical.y;
      const baseStartX = attackerLogical.x;
      const attackerBounds = projectile.spawnHeightRatio !== undefined ? getGameObjectBounds(this.gameObject) : null;
      const baseStartY =
        attackerBounds && projectile.spawnHeightRatio !== undefined
          ? attackerBounds.bottom - attackerBounds.height * projectile.spawnHeightRatio
          : attackerLogical.y;

      const salvoCount = projectile.salvo?.count ?? 1;
      const spreadPx = projectile.salvo?.spreadPx ?? 0;

      let projectileFiredNotified = false;
      for (let i = 0; i < salvoCount; i++) {
        // Distribute origins evenly across the hull width
        const t = salvoCount > 1 ? i / (salvoCount - 1) : 0.5;
        const offsetX = spreadPx > 0 ? (t - 0.5) * spreadPx : 0;
        // Small stagger in Y to give a depth effect along the isometric hull
        const offsetY = offsetX * 0.3;
        const projectileSprite = this.spawnSingleProjectile(
          projectile,
          attack,
          enemy,
          baseStartX + offsetX,
          baseStartY + offsetY,
          targetX,
          targetY,
          i === 0 // only the first arrow is tracked for cancellation
        );
        if (projectileSprite && !projectileFiredNotified) {
          projectileFiredNotified = true;
          this.gameObject.scene.events.emit(
            ProjectileFiredSceneEvent,
            {
              attacker: this.gameObject,
              target: enemy
            } satisfies ProjectileFiredSceneEventPayload
          );
        }
      }
    });
  }

  /** Documents the spawn single projectile member and its declared contract at this boundary. */
  private spawnSingleProjectile(
    projectile: ProjectileData,
    attack: AttackData,
    enemy: GameObject,
    startX: number,
    startY: number,
    targetX: number,
    targetY: number,
    track: boolean
  ): PhaserProjectileGameObject | undefined {
    const projectileSprite = PhaserProjectileFactory.create(this.gameObject.scene, projectile.type);
    if (!projectileSprite) {
      console.error("Unknown projectile type", projectile.type);
      return;
    }

    if (track) this.projectileSprite = projectileSprite;
    this.gameObject.scene.add.existing(projectileSprite);
    projectileSprite.setPosition(startX, startY);
    projectileSprite.setOrigin(0.5, 0.5);
    DepthHelper.setActorDepth(this.gameObject);

    const projectileSpeed = projectile.speed;
    const distance = Phaser.Math.Distance.Between(startX, startY, targetX, targetY);
    const rawDurationMs = (distance / projectileSpeed) * 1000; // convert to milliseconds
    const duration = Math.max(
      SimulationTickService.TICK_INTERVAL_MS,
      Math.ceil(rawDurationMs / SimulationTickService.TICK_INTERVAL_MS) * SimulationTickService.TICK_INTERVAL_MS
    );

    let rotationTween: Phaser.Tweens.Tween | undefined;
    let cleanedUp = false;
    let tween: Phaser.Tweens.Tween;
    const impactDelayMs = duration;
    const impactTimer = new CancelableSimDelay(this.gameObject.scene, impactDelayMs, () => {
      this.projectileImpactTimers.delete(impactTimer);
      this.applyDeterministicProjectileImpact(projectile, targetX, targetY, attack, enemy, stopThis);
    });
    this.projectileImpactTimers.add(impactTimer);

    const cleanupThis = () => {
      if (cleanedUp) return;
      cleanedUp = true;

      rotationTween?.stop();
      if (track && this.rotationTween === rotationTween) {
        this.rotationTween = undefined;
      }
      if (track && this.projectileTween === tween) {
        this.projectileTween = undefined;
      }
      if (track && this.projectileSprite === projectileSprite) {
        this.projectileSprite = undefined;
      }
      projectileSprite.destroy();
    };

    const stopThis = () => {
      if (cleanedUp) return;
      tween.stop();
      cleanupThis();
    };

    if (projectile.trajectoryType === "parabolic") {
      tween = this.spawnParabolicTween(
        projectileSprite,
        startX,
        startY,
        targetX,
        targetY,
        duration,
        projectile,
        cleanupThis
      );
    } else {
      if (!projectile.orientation.randomizeOrientation) {
        const currentAngle = Phaser.Math.Angle.Between(startX, startY, targetX, targetY);
        const orientationOffset = (projectile.orientation.pointingOrientation * Math.PI) / 180;
        projectileSprite.setRotation(currentAngle + orientationOffset);
      }

      tween = this.gameObject.scene.tweens.add({
        targets: projectileSprite,
        x: targetX,
        y: targetY,
        duration: duration,
        ease: "Linear",
        onComplete: cleanupThis
      });

      // spin projectile
      if (projectile.orientation.randomizeOrientation && projectile.orientation.rotationSpeed) {
        rotationTween = this.gameObject.scene.tweens.add({
          targets: projectileSprite,
          angle: 360,
          duration: projectile.orientation.rotationSpeed,
          repeat: -1
        });
        if (track) this.rotationTween = rotationTween;
      }
    }

    if (track) this.projectileTween = tween;
    return projectileSprite;
  }

  /**
   * Creates the visual/timing path for a projectile while preserving the combat system's deterministic damage authority.
   * The tween only projects an already-decided attack and its completion path avoids applying a second gameplay result.
   */
  private spawnParabolicTween(
    projectileSprite: PhaserProjectileGameObject,
    startX: number,
    startY: number,
    targetX: number,
    targetY: number,
    duration: number,
    projectile: ProjectileData,
    onCompleteFn: () => void = () => this.stopProjectile()
  ): Phaser.Tweens.Tween {
    const peakHeight = projectile.parabolicPeakHeight ?? 120;
    let lastTrailTime = 0;

    return this.gameObject.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration,
      onUpdate: (tween) => {
        if (!isGameObjectActiveInActiveScene(this.gameObject)) return;
        const t = tween.getValue() ?? 0;
        const x = startX + (targetX - startX) * t;
        const arcOffset = -peakHeight * 4 * t * (1 - t);
        const y = startY + (targetY - startY) * t + arcOffset;
        projectileSprite.setPosition(x, y);

        // Rotate to match trajectory tangent
        const dx = targetX - startX;
        const dy = targetY - startY + peakHeight * 4 * (2 * t - 1);
        const orientationOffset = (projectile.orientation.pointingOrientation * Math.PI) / 180;
        projectileSprite.setRotation(Math.atan2(dy, dx) + orientationOffset);

        // Cloud trail effect
        if (projectile.trailEffect) {
          const now = this.gameObject.scene.time.now;
          if (now - lastTrailTime > projectile.trailEffect.intervalMs) {
            lastTrailTime = now;
            const trail = this.gameObject.scene.add.image(
              x,
              y,
              projectile.trailEffect.key,
              projectile.trailEffect.frame
            );
            trail.setAlpha(0.6).setScale(0.5);
            this.gameObject.scene.tweens.add({
              targets: trail,
              alpha: 0,
              duration: 350,
              onComplete: () => trail.destroy()
            });
          }
        }
      },
      onComplete: () => onCompleteFn()
    });
  }

  private applyDeterministicProjectileImpact(
    projectile: ProjectileData,
    targetX: number,
    targetY: number,
    attack: AttackData,
    enemy: GameObject,
    stopProjectile: () => void
  ) {
    const enemyHealthComponent = getActorComponent(enemy, HealthComponent);
    if (!enemyHealthComponent || enemyHealthComponent.killed) return;
    enemyHealthComponent.takeDamage(
      applyCampaignProgressionModifiers(this.gameObject, "damage", attack.damage),
      attack.damageType,
      this.gameObject
    );

    this.playHitSound(attack, enemy);
    stopProjectile();
    if (projectile.impactAnimation) {
      const anims = projectile.impactAnimation.anims;
      // can be random as it's just visual effect
      const randomImpactAnim = anims[Math.floor(Math.random() * anims.length)]!;
      const impactSprite = EffectsAnims.createAndPlayEffectAnimation(
        this.gameObject.scene,
        randomImpactAnim,
        targetX,
        targetY
      );
      const depth = getGameObjectDepth(enemy);
      if (depth !== null) impactSprite.setDepth(depth + 1);
      if (projectile.impactAnimation.tint) impactSprite.setTint(projectile.impactAnimation.tint);
    }
  }

  private stopProjectile() {
    if (this.projectileTween) {
      this.projectileTween.stop();
      this.projectileTween = undefined;
    }
    if (this.rotationTween) {
      this.rotationTween.stop();
      this.rotationTween = undefined;
    }
    this.projectileSprite?.destroy();
    this.projectileSprite = undefined;
  }

  /**
   * Cancel any ongoing attack scheduling
   * - If projectile hasn't spawned yet, cancel delayed spawn so no projectile or hit logic runs.
   * - If projectile has already spawned and is travelling, do NOT cancel it.
   * Does not modify cooldowns.
   */
  public cancelCurrentAttack(): void {
    // cancel only pre-spawn scheduling
    if (!this.projectileSprite && this.fireTimer) {
      this.fireTimer.remove();
      this.fireTimer = undefined;
    }
    if (this.hitTimer) {
      this.hitTimer.remove();
      this.hitTimer = undefined;
      this.pendingHit = undefined;
    }
    // do not call stopProjectile here if projectile is already travelling
  }

  // gameObject will automatically select and attack targets
  getAcquisitionRadius(): number {
    // todo
    return 0;
  }

  getChaseRadius(): number {
    // todo
    return 0;
  }

  // Different attacks might be used at different ranges, or against different types of targets
  getAttacks(): AttackData[] {
    return this.attackDefinition.attacks;
  }

  /** Equip a different loadout without carrying pending hits or a selected attack across weapons. */
  replaceLoadout(attacks: AttackData[]): void {
    this.resetTransientAttackExecutionState();
    this.currentAttack = null;
    this.attackDefinition.attacks = attacks;
  }

  // time till next attack
  getRemainingCooldown(attackIndex: number): number {
    // todo
    return 0;
  }

  getMaximumRange(targetGameObject?: GameObject): number {
    if (targetGameObject) {
      return Math.max(
        ...this.attackDefinition.attacks.map(
          (attack) => attack.range + getHighGroundRangeBonus(this.gameObject, targetGameObject, attack)
        )
      );
    }
    return Math.max(...this.attackDefinition.attacks.map((attack) => attack.range));
  }

  private playAttackSound(attack: AttackData, enemy: GameObject) {
    if (!this.audioService) return;
    const { preparing, fire } = attack.sounds;
    if (preparing) {
      const visibilityComponent = getGameObjectVisibility(this.gameObject);
      if (visibilityComponent && visibilityComponent.visible) {
        // can be random as it doesn't need to be deterministic
        const randomPreparingSound = preparing[Math.floor(Math.random() * preparing.length)]!;
        this.audioService.playSpatialAudioSprite(
          this.gameObject,
          randomPreparingSound.key,
          randomPreparingSound.spriteName
        );
      }
    }
    // Intentional wall-clock timer: fire sound timing is cosmetic and does not drive hit resolution.
    this.gameObject.scene.time.delayedCall(attack.delays.fire, () => {
      if (fire) {
        const visibilityComponent = getGameObjectVisibility(this.gameObject);
        if (visibilityComponent && visibilityComponent.visible) {
          // can be random as it doesn't need to be deterministic
          const randomFireSound = fire[Math.floor(Math.random() * fire.length)]!;
          this.audioService!.playSpatialAudioSprite(this.gameObject, randomFireSound.key, randomFireSound.spriteName);
        }
      }
    });
  }

  private playHitSound(attack: AttackData, enemy: GameObject) {
    if (!this.audioService) return;
    const health = getActorComponent(enemy, HealthComponent)?.healthDefinition;
    const targetSound =
      health?.physicalState === ActorPhysicalType.Structural
        ? attack.sounds.hitStructural
        : health?.maxArmour
          ? attack.sounds.hitArmored
          : undefined;
    const hit = targetSound ?? attack.sounds.hit;
    if (!hit?.length) return;
    const visibilityComponent = getGameObjectVisibility(this.gameObject);
    if (!visibilityComponent || !visibilityComponent.visible) return;
    // can be random as it doesn't need to be deterministic
    const randomHitSound = hit[Math.floor(Math.random() * hit.length)]!;
    this.audioService.playSpatialAudioSprite(
      enemy, // enemy hit position
      randomHitSound.key,
      randomHitSound.spriteName
    );
  }

  /**
   * Returns the optimal attack range for a specific target, including high ground bonus.
   * For flying targets, returns the effective horizontal range needed so that
   * the 3D distance (including vertical height) equals the attack range.
   * This is useful for AI to position units at the right distance.
   */
  getAttackRange(targetGameObject: GameObject): number | undefined {
    if (!targetGameObject) return undefined;

    const isFlying = this.isTargetFlying(targetGameObject);
    const attacks = this.getAttacks();

    // Filter attacks that can hit the target type (flying/ground)
    const availableAttacks = attacks.filter((attack) => !isFlying || attack.canTargetAir);

    if (availableAttacks.length === 0) return undefined;

    // Sort by damage (highest first) and then by effective range (prefer longer range)
    availableAttacks.sort((a, b) => {
      // Prioritize damage first
      const damageDiff = b.damage - a.damage;
      if (damageDiff !== 0) return damageDiff;

      // If damage is the same, prefer longer effective range (including high ground bonus)
      const aEffectiveRange = a.range + getHighGroundRangeBonus(this.gameObject, targetGameObject, a);
      const bEffectiveRange = b.range + getHighGroundRangeBonus(this.gameObject, targetGameObject, b);
      return bEffectiveRange - aEffectiveRange;
    });

    // Return the effective range of the best attack (base range + high ground bonus)
    const bestAttack = availableAttacks[0]!;
    const attackRangeWithHighGroundBonus =
      bestAttack.range + getHighGroundRangeBonus(this.gameObject, targetGameObject, bestAttack);

    // For flying targets, calculate the effective horizontal range
    // so that ground units stop at the correct distance
    if (isFlying) {
      // noinspection UnnecessaryLocalVariableJS
      const distanceForFlyingTargets = DistanceHelper.getEffectiveHorizontalRangeForFlyingTargetInTiles(
        attackRangeWithHighGroundBonus,
        targetGameObject
      );
      return distanceForFlyingTargets;
    }

    return attackRangeWithHighGroundBonus;
  }

  setData(data: Partial<AttackComponentData> & Partial<AttackDefinition>) {
    if (data.pendingHit !== undefined || data.remainingCooldown !== undefined || data.currentAttackIndex !== undefined) {
      this.resetTransientAttackExecutionState();
    }

    // Update runtime state
    if (data.remainingCooldown !== undefined) {
      this.remainingCooldown = data.remainingCooldown;
      // Fixes same-tick cooldown drift after restore by marking cooldown as started on the current simulation tick.
      this.cooldownStartedTick = this.remainingCooldown > 0 ? (this.simulationTickService?.currentTick ?? null) : null;
    }
    if (data.currentAttackIndex !== undefined) {
      const idx = data.currentAttackIndex;
      if (idx === null || idx === undefined) {
        this.currentAttack = null;
      } else if (idx >= 0 && idx < this.attackDefinition.attacks.length) {
        this.currentAttack = this.attackDefinition.attacks[idx]!;
      }
    }
    // Update definition (for level upgrades)
    if (data.attacks !== undefined) {
      this.attackDefinition.attacks = data.attacks;
      // Reset current attack if it's out of bounds
      if (this.currentAttack && !this.attackDefinition.attacks.includes(this.currentAttack)) {
        this.currentAttack = null;
      }
    }
    if (data.pendingHit !== undefined || data.remainingCooldown !== undefined || data.currentAttackIndex !== undefined) {
      const pendingHit = data.pendingHit;
      this.pendingHit = pendingHit &&
        typeof pendingHit.targetActorId === "string" && pendingHit.targetActorId.length > 0 &&
        Number.isSafeInteger(pendingHit.attackIndex) && pendingHit.attackIndex >= 0 &&
        pendingHit.attackIndex < this.attackDefinition.attacks.length &&
        Number.isSafeInteger(pendingHit.dueTick) && pendingHit.dueTick >= 0
        ? { ...pendingHit }
        : undefined;
    }
    if (this.initialized) this.resumePendingHit();
  }

  getData(): AttackComponentData {
    const currentAttackIndex = this.currentAttack
      ? this.attackDefinition.attacks.indexOf(this.currentAttack)
      : undefined;
    return {
      remainingCooldown: this.remainingCooldown,
      currentAttackIndex,
      ...(this.pendingHit ? { pendingHit: { ...this.pendingHit } } : {})
    };
  }

  /**
   * Snapshot/desync correction replaces the authoritative combat runtime state.
   * Any locally scheduled fire/hit timers from the pre-correction timeline must
   * be cancelled first or they can re-fire after restore and reintroduce drift.
   */
  private resetTransientAttackExecutionState(): void {
    if (this.fireTimer) {
      this.fireTimer.remove();
      this.fireTimer = undefined;
    }
    if (this.hitTimer) {
      this.hitTimer.remove();
      this.hitTimer = undefined;
    }
    this.pendingHit = undefined;
    for (const timer of this.projectileImpactTimers) {
      timer.remove();
    }
    this.projectileImpactTimers.clear();
    this.stopProjectile();
  }
}
