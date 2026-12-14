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

      // Check if within radius
      const distance = Phaser.Math.Distance.Between(
        zone.worldPosition.x,
        zone.worldPosition.y,
        actorWorldTransform.x,
        actorWorldTransform.y
      );

      if (distance <= radiusInPixels) {
        actors.push(gameObject);
      }
    }

    return actors;
  }

  private getRadiusInPixels(radiusTiles: number): number {
    // Approximate conversion - in isometric, we use the diagonal distance
    // This should be calibrated based on actual tile dimensions
    return radiusTiles * TilemapComponent.tileWidth;
  }

  private createZoneVisual(zone: AoeZoneData): void {
    const graphics = this.scene.add.graphics().setPosition(zone.worldPosition.x, zone.worldPosition.y);
    const radiusInPixels = this.getRadiusInPixels(zone.radius);

    // Draw zone ellipse (for isometric perspective)
    this.drawZoneCircle(graphics, radiusInPixels, zone.tintColor ?? 0xffffff);

    // Create animated sprite effect if visualEffect is defined
    let animSprite: Phaser.GameObjects.Sprite | undefined;
    if (zone.visualEffect) {
      animSprite = this.createZoneAnimation(zone);
    }

    // The local drawing origin is also the spatial audio source.
    const loopingSound = this.playZoneLoop(graphics, zone.sounds);

    // Create pulse animation
    const pulseTimer = this.scene.time.addEvent({
      delay: 500,
      callback: () => this.pulseZone(zone.id),
      loop: true
    });

    this.zoneVisuals.set(zone.id, {
      zoneId: zone.id,
      graphics,
      pulseTimer,
      animSprite,
      loopingSound
    });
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

  private drawZoneCircle(graphics: Phaser.GameObjects.Graphics, radius: number, color: number): void {
    graphics.clear();

    // Draw filled semi-transparent ellipse for isometric perspective
    // Isometric view compresses the vertical axis by ~0.5
    const ellipseWidth = radius * 2;
    const ellipseHeight = radius * 2 * 0.5; // Compressed for isometric

    graphics.fillStyle(color, 0.2);
    graphics.fillEllipse(0, 0, ellipseWidth, ellipseHeight);

    // Draw border
    graphics.lineStyle(2, color, 0.6);
    graphics.strokeEllipse(0, 0, ellipseWidth, ellipseHeight);
  }

  private pulseZone(zoneId: string): void {
    const visual = this.zoneVisuals.get(zoneId);
    const zone = this.activeZones.find((z) => z.id === zoneId);

    if (!visual || !zone) return;

    const radiusInPixels = this.getRadiusInPixels(zone.radius);

    // Create pulse effect by briefly increasing radius
    const pulseRadius = radiusInPixels * 1.1;
    this.drawZoneCircle(visual.graphics, pulseRadius, zone.tintColor ?? 0xffffff);

    // Return to normal after short delay
    // Intentional wall-clock timer: pulse redraw is visual-only feedback.
    this.scene.time.delayedCall(100, () => {
      if (visual.graphics.active) {
        this.drawZoneCircle(visual.graphics, radiusInPixels, zone.tintColor ?? 0xffffff);
      }
    });
  }

  private updateZoneVisualFade(zone: AoeZoneData): void {
    const visual = this.zoneVisuals.get(zone.id);
    if (!visual) return;

    // Calculate fade based on remaining time (start fading in last 20% of duration)
    const fadeThreshold = zone.duration * 0.2;
    if (zone.remainingTime < fadeThreshold) {
      const alpha = zone.remainingTime / fadeThreshold;
      visual.graphics.setAlpha(alpha);
      // Also fade the animated sprite if it exists
      if (visual.animSprite) {
        visual.animSprite.setAlpha(0.7 * alpha);
      }
      if (visual.loopingSound) {
        const volume = this.audioService?.getSpatialSfxConfig(visual.graphics, ZONE_LOOP_CONFIG)?.volume ?? 0;
        visual.loopingSound.setVolume(volume * Math.max(0, alpha));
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
      const distance = Phaser.Math.Distance.Between(
        zone.worldPosition.x,
        zone.worldPosition.y,
        worldPosition.x,
        worldPosition.y
      );

      if (distance <= radiusInPixels) {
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
