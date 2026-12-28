import Phaser from "phaser";
import { MAP_RENDER_DEPTH } from "../../tilemap/tilemap.component";
import { markGameObjectIgnoreSceneLighting } from "../lighting/lighting-game-object-meta";
import { prepareWeatherTexture, weatherTexture } from "./weather-textures";

type WeatherBand = "air" | "surface" | "haze";

type ParticleSpawn = {
  frame: string;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  lifespan: number;
  alpha: number;
  scale: number;
  endScale?: number;
  rotation?: number;
  tint?: number;
  sway?: number;
  onLand?: (x: number, y: number) => void;
  isVisible?: () => boolean;
  zoneOpacity?: (x: number, y: number) => number;
};

type Particle = {
  image: Phaser.GameObjects.Image;
  spawn: ParticleSpawn;
  age: number;
};

const depths: Record<WeatherBand, number> = {
  air: 1_000_001,
  haze: 1_000_000,
  surface: (MAP_RENDER_DEPTH.terrain + MAP_RENDER_DEPTH.fog) / 2
};

export function weatherParticleOpacity(band: WeatherBand, progress: number): number {
  if (band === "haze") return Math.sin(progress * Math.PI);
  if (band === "surface") return 1 - progress;
  return Math.min(1, progress * 10, (1 - progress) * 10);
}

/** Recycles a capped set of images so regional effects can interleave and share one texture. */
export class WeatherParticles {
  private readonly active: Record<WeatherBand, Particle[]> = { air: [], surface: [], haze: [] };
  private readonly free: Record<WeatherBand, Particle[]> = { air: [], surface: [], haze: [] };
  private readonly layers: Partial<Record<WeatherBand, Phaser.GameObjects.Layer>> = {};
  private readonly bands = ["air", "surface", "haze"] as const;
  private limits: Record<WeatherBand, number> = { air: 0, surface: 0, haze: 0 };

  constructor(private readonly scene: Phaser.Scene) {}

  setLimits(full: boolean): void {
    this.limits = full ? { air: 720, surface: 128, haze: 52 } : { air: 180, surface: 36, haze: 12 };
    for (const band of this.bands) {
      const active = this.active[band];
      const free = this.free[band];
      while (active.length > this.limits[band]) this.release(band, active.length - 1);
      while (active.length + free.length > this.limits[band]) free.pop()!.image.destroy();
    }
  }

  spawn(band: WeatherBand, spawn: ParticleSpawn): void {
    const active = this.active[band];
    if (active.length >= this.limits[band]) return;
    let particle = this.free[band].pop();
    if (!particle) {
      prepareWeatherTexture(this.scene.textures);
      const image = new Phaser.GameObjects.Image(this.scene, 0, 0, weatherTexture);
      markGameObjectIgnoreSceneLighting(image);
      this.getLayer(band).add(image);
      particle = { image, spawn, age: 0 };
    }
    particle.spawn = spawn;
    particle.age = 0;
    particle.image
      .setFrame(spawn.frame)
      .setPosition(spawn.x, spawn.y)
      .setScale(spawn.scale)
      // Falling particles and haze start at the same zero opacity as their age-zero envelope.
      .setAlpha(spawn.alpha * weatherParticleOpacity(band, 0))
      .setRotation(spawn.rotation ?? 0)
      .setTint(spawn.tint ?? 0xffffff)
      .setVisible(true);
    active.push(particle);
  }

  advance(delta: number, view: Phaser.Geom.Rectangle): void {
    // Air finishes last so a splash starts at age zero this frame.
    for (const band of ["surface", "haze", "air"] as const) {
      const active = this.active[band];
      const margin = band === "haze" ? 280 : 180;
      for (let index = active.length - 1; index >= 0; index--) {
        const { image, spawn } = active[index]!;
        const age = Math.min(spawn.lifespan, active[index]!.age + delta);
        const progress = age / spawn.lifespan;
        const x = spawn.x + (spawn.vx ?? 0) * age + (spawn.sway ?? 0) * Math.sin(progress * Math.PI * 2);
        const y = spawn.y + (spawn.vy ?? 0) * age;
        if (
          x < view.left - margin ||
          x > view.right + margin ||
          y < view.top - margin ||
          y > view.bottom + margin ||
          spawn.isVisible?.() === false
        ) {
          this.release(band, index);
        } else if (progress === 1) {
          this.release(band, index);
          spawn.onLand?.(x, y);
        } else {
          active[index]!.age = age;
          const brightness = weatherParticleOpacity(band, progress);
          image.setPosition(x, y).setAlpha(spawn.alpha * brightness * (spawn.zoneOpacity?.(x, y) ?? 1));
          if (spawn.endScale !== undefined) image.setScale(spawn.scale + (spawn.endScale - spawn.scale) * progress);
        }
      }
    }
  }

  clear(): void {
    for (const band of this.bands) {
      const active = this.active[band];
      while (active.length) this.release(band, active.length - 1);
    }
  }

  destroy(): void {
    for (const band of this.bands) {
      this.layers[band]?.destroy();
      delete this.layers[band];
      this.active[band].length = 0;
      this.free[band].length = 0;
    }
  }

  private release(band: WeatherBand, index: number): void {
    const active = this.active[band];
    const particle = active[index]!;
    particle.image.setVisible(false);
    particle.spawn.isVisible = undefined;
    active[index] = active[active.length - 1]!;
    active.pop();
    this.free[band].push(particle);
  }

  /** Layers preserve map occlusion while keeping the pooled images out of world scene scans and depth sorts. */
  private getLayer(band: WeatherBand): Phaser.GameObjects.Layer {
    const existing = this.layers[band];
    if (existing) return existing;
    const layer = new Phaser.GameObjects.Layer(this.scene).setDepth(depths[band]);
    markGameObjectIgnoreSceneLighting(layer);
    this.scene.add.existing(layer);
    this.layers[band] = layer;
    return layer;
  }
}
