import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { type AoeZoneData, DamageType, type StatusEffectData } from "@fuzzy-waddle/probable-waffle-protocol";
import { type Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { Subscription } from "rxjs";
import { onSceneInitialized } from "../../data/game-object-helper";
import { getActorComponent } from "../../data/actor-component";
import { OwnerComponent } from "../components/owner-component";
import { StatusEffectComponent } from "../components/status-effect/status-effect-component";
import { HealthComponent } from "../components/combat/components/health-component";
import { getSceneService } from "../../world/services/scene-component-helpers";
import Phaser from "phaser";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import { EffectsAnims } from "../../animations/effects";
import { AudioService } from "../../world/services/audio.service";
import { RepresentableComponent } from "../components/representable-component";
import { getSimulationNow } from "../../world/services/simulation-time";
import { SimulationTickService } from "../../world/services/simulation-tick.service";
import { getPlayerRelation } from "../../data/player-relation";
import { isActorUntargetableByEnemy } from "../components/building/trap-visibility.helper";

const ZONE_LOOP_CONFIG = { loop: true, volume: 50 };

interface ZoneVisual {
  zoneId: string;
  graphics: Phaser.GameObjects.Graphics;
  pulseTimer: Phaser.Time.TimerEvent;
  beatCount: number;
  fadeAlpha: number;
  animSprite?: Phaser.GameObjects.Sprite;
  loopingSound?: Phaser.Sound.NoAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.WebAudioSound | null;
}

export class AoeZoneManager {
  private activeZones: AoeZoneData[] = [];
  private zoneVisuals: Map<string, ZoneVisual> = new Map();
  private audioService?: AudioService;
  private nextZoneId = 0;
  private simulationTickSub?: Subscription;

  constructor(private readonly scene: Phaser.Scene) {
    onSceneInitialized(this.scene, this.init, this);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private init(): void {
    this.audioService = getSceneService(this.scene, AudioService);
    this.simulationTickSub = getSceneService(this.scene, SimulationTickService)?.tick$.subscribe(() => this.update());
  }

  createZone(data: Omit<AoeZoneData, "id" | "remainingTime" | "lastTickTime">): string {
    const zoneId = `zone_${this.nextZoneId++}`;
    const zone: AoeZoneData = {
      ...data,
      id: zoneId,
      remainingTime: data.duration,
      lastTickTime: getSimulationNow(this.scene)
    };

    this.activeZones.push(zone);
    this.createZoneVisual(zone);

    return zoneId;
  }

  removeZone(id: string): void {
    const index = this.activeZones.findIndex((z) => z.id === id);
    if (index !== -1) {
      this.activeZones.splice(index, 1);
      this.removeZoneVisual(id);
    }
  }

  private update(): void {
    const now = getSimulationNow(this.scene);
    const elapsed = SimulationTickService.TICK_INTERVAL_MS;
    const zonesToRemove: string[] = [];

    for (const zone of this.activeZones) {
      // Decrement remaining time
      zone.remainingTime -= elapsed;

      // Check for tick
      if (zone.lastTickTime !== undefined) {
        const timeSinceLastTick = now - zone.lastTickTime;

        if (timeSinceLastTick >= zone.tickInterval) {
          this.applyZoneEffects(zone);
          zone.lastTickTime = now;
        }
      }

      // Update visual fade based on remaining time
      this.updateZoneVisualFade(zone);

      // Check if zone expired
      if (zone.remainingTime <= 0) {
        zonesToRemove.push(zone.id);
      }
    }

    // Remove expired zones
    for (const id of zonesToRemove) {
      this.removeZone(id);
    }
  }

  private applyZoneEffects(zone: AoeZoneData): void {
    const actorsInZone = this.findActorsInZone(zone);

    for (const actor of actorsInZone) {
      // Check if we should affect this actor
      const ownerComponent = getActorComponent(actor, OwnerComponent);
      const actorPlayerId = ownerComponent?.getOwner() ?? -1;

      const relation = getPlayerRelation(
        this.scene,
        zone.sourcePlayerId,
        actorPlayerId >= 0 ? actorPlayerId : undefined
      );
      const isAlly = relation === "self" || relation === "ally";
      const isEnemy = relation === "enemy";

      if (relation === "neutral") continue;
      if (isActorUntargetableByEnemy(actor, zone.sourcePlayerId)) continue;
      if ((isAlly && !zone.affectsAllies) || (isEnemy && !zone.affectsEnemies)) {
        continue;
      }

      const zoneEffect = zone.effectWhileInside;
      if (!zoneEffect) continue;
      const status = getActorComponent(actor, StatusEffectComponent);
      // The actor can update on the same tick the zone applies the effect. Leave enough time for its first pulse.
      const duration = Math.max(
        zoneEffect.duration,
        (zoneEffect.tickInterval ?? 0) + SimulationTickService.TICK_INTERVAL_MS
      );
      const effect: StatusEffectData = { ...zoneEffect, duration, remainingTime: duration, sourceActorId: undefined };
      status?.applyEffect(effect);
    }
  }

  private findActorsInZone(zone: AoeZoneData): Phaser.GameObjects.GameObject[] {
    const actors: Phaser.GameObjects.GameObject[] = [];
    const radiusInPixels = this.getRadiusInPixels(zone.radius);

    // Iterate through all game objects that have health (are units/buildings)
    for (const gameObject of this.scene.children.list) {
      const healthComponent = getActorComponent(gameObject, HealthComponent);
      if (gameObject.active === false || !healthComponent?.alive) continue;

      // Get actor position
      const actorWorldTransform = getActorComponent(gameObject, RepresentableComponent)?.logicalWorldTransform;
      if (!actorWorldTransform) continue;

      // Check if within isometric ellipse radius
      if (this.isWithinZoneEllipse(zone.worldPosition, actorWorldTransform, radiusInPixels)) {
        actors.push(gameObject);
      }
    }

    return actors;
  }

  private isWithinZoneEllipse(center: Vector2Simple, point: Vector2Simple, radiusX: number): boolean {
    const dx = point.x - center.x;
    const dy = (point.y - center.y) / 0.5;
    return Math.hypot(dx, dy) <= radiusX;
  }

  private getRadiusInPixels(radiusTiles: number): number {
    // Approximate conversion - in isometric, we use the diagonal distance
    // This should be calibrated based on actual tile dimensions
    return radiusTiles * TilemapComponent.tileWidth;
  }

  private createZoneVisual(zone: AoeZoneData): void {
    const graphics = this.scene.add.graphics().setPosition(zone.worldPosition.x, zone.worldPosition.y);
    graphics.setDepth?.(Math.max(10, zone.worldPosition.y - 40));
    const radiusInPixels = this.getRadiusInPixels(zone.radius);

    // Draw feathered isometric ground glow
    this.drawZoneCircle(graphics, radiusInPixels, zone.tintColor ?? 0xffffff, 1);

    // Create ambient center sprite only for non-custom visual effects
    let animSprite: Phaser.GameObjects.Sprite | undefined;
    if (zone.visualEffect && zone.visualEffect !== "fire_zone_effect" && zone.visualEffect !== "healing_rain_effect") {
      animSprite = this.createZoneAnimation(zone);
    }

    // The local drawing origin is also the spatial audio source.
    const loopingSound = this.playZoneLoop(graphics, zone.sounds);

    // Drive ground pulse and ambient zone particles from one timer so teardown stays single-owner.
    const pulseTimer = this.scene.time.addEvent({
      delay: 240,
      callback: () => this.tickZoneVisual(zone.id),
      loop: true
    });

    this.zoneVisuals.set(zone.id, {
      zoneId: zone.id,
      graphics,
      pulseTimer,
      beatCount: 0,
      fadeAlpha: 1,
      animSprite,
      loopingSound
    });

    // Spawn an initial burst right away so the zone reads immediately on cast.
    this.spawnAmbientZoneEffects(zone, 1);
  }

  /** Older saves may reference cues that are unavailable in the current asset pack. */
  private playZoneLoop(graphics: Phaser.GameObjects.Graphics, cues: AoeZoneData["sounds"]) {
    if (!this.audioService || !cues) return undefined;
    const sprite = cues.loopSprite;
    if (sprite && this.scene.cache.audio.exists(sprite.key)) {
      const data = this.scene.cache.json.get(sprite.key);
      if (data?.spritemap?.[sprite.spriteName]) {
        return this.audioService.playSpatialAudioSprite(graphics, sprite.key, sprite.spriteName, ZONE_LOOP_CONFIG);
      }
    }
    if (cues.loop && this.scene.cache.audio.exists(cues.loop)) {
      return this.audioService.playSpatialAudio(graphics, cues.loop, ZONE_LOOP_CONFIG);
    }
    return undefined;
  }

  private createZoneAnimation(zone: AoeZoneData): Phaser.GameObjects.Sprite | undefined {
    // Map visual effect names to actual animations
    const animationMap: Record<string, string> = {
      fire_zone_effect: EffectsAnims.ANIM_IMPACT_5, // Fire effect
      healing_rain_effect: EffectsAnims.ANIM_IMPACT_23 // Healing effect
    };

    const animName = zone.visualEffect ? animationMap[zone.visualEffect] : undefined;
    if (!animName) return undefined;

    // Create looping animated sprite at zone center
    const sprite = EffectsAnims.createAndPlayEffectAnimation(
      this.scene,
      animName,
      zone.worldPosition.x,
      zone.worldPosition.y
    );

    // Make it loop instead of destroy on complete
    sprite.off("animationcomplete");
    sprite.on("animationcomplete", () => {
      if (sprite.active) {
        sprite.play(animName);
      }
    });

    // Apply tint color if defined
    if (zone.tintColor) {
      sprite.setTint(zone.tintColor);
    }

    // Set blend mode for visual effect
    sprite.setBlendMode(Phaser.BlendModes.ADD);
    sprite.setAlpha(0.7);
    sprite.setDepth(100);

    return sprite;
  }

  private drawZoneCircle(
    graphics: Phaser.GameObjects.Graphics,
    radius: number,
    color: number,
    pulseScale = 1
  ): void {
    graphics.clear();

    const outerWidth = radius * 2 * pulseScale;
    const outerHeight = outerWidth * 0.5;

    // Soft feathered concentric ellipses instead of a single harsh flat circle.
    graphics.fillStyle(color, 0.08);
    graphics.fillEllipse(0, 0, outerWidth, outerHeight);

    graphics.fillStyle(color, 0.12);
    graphics.fillEllipse(0, 0, outerWidth * 0.72, outerHeight * 0.72);

    graphics.fillStyle(color, 0.1);
    graphics.fillEllipse(0, 0, outerWidth * 0.42, outerHeight * 0.42);

    graphics.lineStyle(2, color, 0.45);
    graphics.strokeEllipse(0, 0, outerWidth, outerHeight);
  }

  private tickZoneVisual(zoneId: string): void {
    const visual = this.zoneVisuals.get(zoneId);
    const zone = this.activeZones.find((z) => z.id === zoneId);
    if (!visual || !zone) return;

    visual.beatCount++;
    const radiusInPixels = this.getRadiusInPixels(zone.radius);
    const pulseScale = visual.beatCount % 2 === 0 ? 1.04 : 0.98;
    if (visual.graphics.active !== false) {
      this.drawZoneCircle(visual.graphics, radiusInPixels, zone.tintColor ?? 0xffffff, pulseScale);
    }
    this.spawnAmbientZoneEffects(zone, visual.fadeAlpha);
  }

  private spawnAmbientZoneEffects(zone: AoeZoneData, fadeAlpha: number): void {
    if (fadeAlpha <= 0.05) return;
    if (zone.visualEffect === "fire_zone_effect") {
      this.spawnFirestormEffects(zone, fadeAlpha);
    } else if (zone.visualEffect === "healing_rain_effect") {
      this.spawnHealingRainEffects(zone, fadeAlpha);
    }
  }

  private randomPointInZone(zone: AoeZoneData, scale = 0.85): Vector2Simple {
    const rx = this.getRadiusInPixels(zone.radius) * scale;
    const ry = rx * 0.5;
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.sqrt(Math.random());
    return {
      x: zone.worldPosition.x + Math.cos(angle) * rx * dist,
      y: zone.worldPosition.y + Math.sin(angle) * ry * dist
    };
  }

  private spawnFirestormEffects(zone: AoeZoneData, fadeAlpha: number): void {
    if (!this.scene.add?.sprite) return;
    const fireAnims = [
      EffectsAnims.ANIM_IMPACT_0,
      EffectsAnims.ANIM_IMPACT_2,
      EffectsAnims.ANIM_IMPACT_5,
      EffectsAnims.ANIM_IMPACT_8
    ];
    for (let i = 0; i < 3; i++) {
      const pt = this.randomPointInZone(zone, 0.85);
      const anim = fireAnims[Math.floor(Math.random() * fireAnims.length)]!;
      const flame = EffectsAnims.createAndPlayEffectAnimation(this.scene, anim, pt.x, pt.y);
      flame
        .setTint(i === 0 ? 0xffaa22 : 0xff5500)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.65 + Math.random() * 0.55)
        .setAlpha(0.75 * fadeAlpha)
        .setDepth(pt.y + 1);
    }

    if (!this.scene.add?.graphics || !this.scene.tweens?.add) return;
    for (let i = 0; i < 3; i++) {
      const pt = this.randomPointInZone(zone, 0.9);
      const ember = this.scene.add.graphics().setPosition(pt.x, pt.y).setDepth(pt.y + 3);
      ember.fillStyle(i === 0 ? 0xffee66 : 0xff7722, 0.9 * fadeAlpha);
      ember.fillCircle(0, 0, 2 + Math.random() * 1.5);
      this.scene.tweens.add({
        targets: ember,
        x: pt.x + (Math.random() - 0.5) * 28,
        y: pt.y - (35 + Math.random() * 45),
        alpha: 0,
        duration: 420 + Math.random() * 240,
        ease: "Sine.easeOut",
        onComplete: () => ember.destroy()
      });
    }
  }

  private spawnHealingRainEffects(zone: AoeZoneData, fadeAlpha: number): void {
    if (!this.scene.add?.graphics || !this.scene.tweens?.add) return;
    for (let i = 0; i < 5; i++) {
      const pt = this.randomPointInZone(zone, 0.9);
      const startY = pt.y - (110 + Math.random() * 65);
      const startX = pt.x - 10;
      const drop = this.scene.add.graphics().setPosition(startX, startY).setDepth(pt.y + 3);
      drop.lineStyle(2, i % 2 === 0 ? 0x66ffbb : 0xccffee, 0.8 * fadeAlpha);
      drop.lineBetween(0, 0, 4, 14);
      this.scene.tweens.add({
        targets: drop,
        x: pt.x,
        y: pt.y,
        duration: 240 + Math.random() * 120,
        ease: "Linear",
        onComplete: () => {
          drop.destroy();
          if (!this.scene.sys?.isActive?.()) return;
          const ripple = this.scene.add.graphics().setPosition(pt.x, pt.y).setDepth(pt.y - 1);
          const state = { p: 0.2 };
          const drawRipple = () => {
            if (!ripple.active) return;
            ripple.clear();
            ripple.lineStyle(1.5, 0x66ffaa, 0.65 * fadeAlpha * (1 - state.p));
            ripple.strokeEllipse(0, 0, 22 * state.p, 11 * state.p);
          };
          drawRipple();
          this.scene.tweens.add({
            targets: state,
            p: 1,
            duration: 260,
            ease: "Cubic.easeOut",
            onUpdate: drawRipple,
            onComplete: () => ripple.destroy()
          });
        }
      });
    }

    // Gentle rising heal sparkles
    for (let i = 0; i < 2; i++) {
      const pt = this.randomPointInZone(zone, 0.8);
      const sparkle = this.scene.add.graphics().setPosition(pt.x, pt.y).setDepth(pt.y + 4);
      sparkle.fillStyle(0xaaffcc, 0.9 * fadeAlpha);
      sparkle.fillCircle(0, 0, 2.2);
      this.scene.tweens.add({
        targets: sparkle,
        y: pt.y - (26 + Math.random() * 22),
        alpha: 0,
        duration: 480,
        ease: "Sine.easeOut",
        onComplete: () => sparkle.destroy()
      });
    }
  }

  private updateZoneVisualFade(zone: AoeZoneData): void {
    const visual = this.zoneVisuals.get(zone.id);
    if (!visual) return;

    // Calculate fade based on remaining time (start fading in last 20% of duration)
    const fadeThreshold = zone.duration * 0.2;
    if (zone.remainingTime < fadeThreshold) {
      const alpha = Math.max(0, zone.remainingTime / fadeThreshold);
      visual.fadeAlpha = alpha;
      visual.graphics.setAlpha(alpha);
      // Also fade the animated sprite if it exists
      if (visual.animSprite) {
        visual.animSprite.setAlpha(0.7 * alpha);
      }
      if (visual.loopingSound) {
        const volume = this.audioService?.getSpatialSfxConfig(visual.graphics, ZONE_LOOP_CONFIG)?.volume ?? 0;
        visual.loopingSound.setVolume(volume * alpha);
      }
    }
  }

  private removeZoneVisual(zoneId: string): void {
    const visual = this.zoneVisuals.get(zoneId);
    if (visual) {
      visual.pulseTimer.destroy();
      visual.graphics.destroy();
      visual.animSprite?.destroy();
      visual.loopingSound?.stop();
      visual.loopingSound?.destroy();
      this.zoneVisuals.delete(zoneId);
    }
  }

  getZonesAtPosition(worldPosition: Vector2Simple): AoeZoneData[] {
    const zones: AoeZoneData[] = [];

    for (const zone of this.activeZones) {
      const radiusInPixels = this.getRadiusInPixels(zone.radius);
      if (this.isWithinZoneEllipse(zone.worldPosition, worldPosition, radiusInPixels)) {
        zones.push(zone);
      }
    }

    return zones;
  }

  getData(): AoeZoneData[] {
    return this.activeZones.map((zone) => structuredClone(zone));
  }

  setData(zones: AoeZoneData[]): void {
    // Clear existing zones
    for (const zone of [...this.activeZones]) {
      this.removeZone(zone.id);
    }

    // Restore zones from save data
    this.nextZoneId = zones.reduce((nextId, zone) => {
      const numericId = /^zone_(\d+)$/.exec(zone.id)?.[1];
      return numericId === undefined ? nextId : Math.max(nextId, Number(numericId) + 1);
    }, 0);
    for (const zone of zones) {
      const restoredZone = {
        ...structuredClone(zone),
        lastTickTime: zone.lastTickTime ?? getSimulationNow(this.scene)
      };
      const effect = restoredZone.effectWhileInside;
      // Saves made before Firestorm forwarded its damage type restored this effect as physical.
      if (restoredZone.spellType === SpellType.Firestorm && effect && effect.damageType === undefined) {
        effect.damageType = DamageType.Fire;
      }
      this.activeZones.push(restoredZone);
      this.createZoneVisual(restoredZone);
    }
  }

  private destroy(): void {
    this.simulationTickSub?.unsubscribe();

    // Clean up all zone visuals
    for (const [id] of this.zoneVisuals) {
      this.removeZoneVisual(id);
    }

    this.activeZones = [];
    this.zoneVisuals.clear();
  }
}
