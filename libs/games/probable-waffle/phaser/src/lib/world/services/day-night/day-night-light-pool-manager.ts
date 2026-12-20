import Phaser from "phaser";
import { getLightPoolRadiusTiles } from "@fuzzy-waddle/probable-waffle-gameplay";
import type { ProbableWaffleDayNightPhase } from "@fuzzy-waddle/probable-waffle-protocol";
import { getActorComponent } from "../../../data/actor-component";
import { getGameObjectBoundsRaw, isGameObjectActiveInActiveScene } from "../../../data/game-object-helper";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import type GameProbableWaffleScene from "../../scenes/GameProbableWaffleScene";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { SceneLightingService } from "../lighting/scene-lighting.service";
import { getSceneService } from "../scene-component-helpers";

type LightPoolEntry = {
  light: Phaser.GameObjects.Light;
  baseRadiusPx: number;
  baseIntensity: number;
  flickerOffset: number;
  onDestroy: () => void;
};

/**
 * Manages warm Phaser point lights around active light-pool structures (Sandhold, FrostForge,
 * Emberstone, WatchTower, InfantryInn, GoblinFire) during dusk and night.
 * Purely visual; gameplay vision restoration is handled deterministically by DayNightCycleService.
 */
export class DayNightLightPoolManager {
  private static readonly WarmLightColor = 0xffb86b;
  private static readonly PixelsPerTile = 48;
  private readonly entries = new Map<Phaser.GameObjects.GameObject, LightPoolEntry>();

  constructor(private readonly scene: GameProbableWaffleScene) {}

  sync(phase: ProbableWaffleDayNightPhase, timeMs: number): void {
    const lightingService = this.tryGetSceneService(SceneLightingService);
    const actorIndex = this.tryGetSceneService(ActorIndexSystem);
    if (!lightingService?.isEffectsEnabled() || !actorIndex) {
      this.destroy();
      return;
    }

    const showWarmLights = phase === "night" || phase === "dusk";
    const phaseStrength = phase === "night" ? 1 : phase === "dusk" ? 0.55 : 0;

    if (!showWarmLights) {
      this.destroy();
      return;
    }

    const activeEmitters = new Set<Phaser.GameObjects.GameObject>();
    for (const actor of actorIndex.getAllIdActors()) {
      if (!isGameObjectActiveInActiveScene(actor)) continue;
      const radiusTiles = getLightPoolRadiusTiles(actor.name);
      if (radiusTiles <= 0) continue;
      const health = getActorComponent(actor, HealthComponent);
      if (health?.killed) continue;

      activeEmitters.add(actor);
      let entry = this.entries.get(actor);
      if (!entry) {
        entry = this.createEntry(actor, radiusTiles, lightingService);
        if (entry) this.entries.set(actor, entry);
      }
      if (entry) {
        this.updateEntry(actor, entry, phaseStrength, timeMs);
      }
    }

    for (const actor of Array.from(this.entries.keys())) {
      if (!activeEmitters.has(actor)) {
        this.removeActor(actor);
      }
    }
  }

  removeActor(actor: Phaser.GameObjects.GameObject): void {
    const entry = this.entries.get(actor);
    if (!entry) return;
    actor.off(Phaser.GameObjects.Events.DESTROY, entry.onDestroy);
    this.scene.lights?.removeLight(entry.light);
    this.entries.delete(actor);
  }

  destroy(): void {
    for (const actor of Array.from(this.entries.keys())) {
      this.removeActor(actor);
    }
  }

  private createEntry(
    actor: Phaser.GameObjects.GameObject,
    radiusTiles: number,
    lightingService: SceneLightingService
  ): LightPoolEntry | undefined {
    const bounds = getGameObjectBoundsRaw(actor);
    if (!bounds) return undefined;
    const baseRadiusPx = radiusTiles * DayNightLightPoolManager.PixelsPerTile;
    const baseIntensity = 0.85;
    const light = lightingService.addLight(
      bounds.centerX,
      bounds.centerY,
      baseRadiusPx,
      DayNightLightPoolManager.WarmLightColor,
      baseIntensity
    );
    const onDestroy = () => this.removeActor(actor);
    actor.once(Phaser.GameObjects.Events.DESTROY, onDestroy);
    return {
      light,
      baseRadiusPx,
      baseIntensity,
      flickerOffset: (bounds.centerX + bounds.centerY) * 0.01,
      onDestroy
    };
  }

  private updateEntry(
    actor: Phaser.GameObjects.GameObject,
    entry: LightPoolEntry,
    phaseStrength: number,
    timeMs: number
  ): void {
    const bounds = getGameObjectBoundsRaw(actor);
    if (bounds) {
      entry.light.x = bounds.centerX;
      entry.light.y = bounds.centerY;
    }
    const flicker = 0.94 + Math.sin(timeMs * 0.004 + entry.flickerOffset) * 0.06;
    entry.light.radius = entry.baseRadiusPx * flicker;
    entry.light.intensity = entry.baseIntensity * phaseStrength * flicker;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private tryGetSceneService<T>(serviceClass: new (...args: any[]) => T): T | undefined {
    try {
      return getSceneService(this.scene, serviceClass);
    } catch {
      return undefined;
    }
  }
}
