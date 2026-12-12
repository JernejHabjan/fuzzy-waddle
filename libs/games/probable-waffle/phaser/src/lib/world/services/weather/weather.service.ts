import Phaser from "phaser";
import { environment } from "@fuzzy-waddle/environments/environment";
import { GameOptionsService } from "../../../core/game-options.service";
import { GameSettings, type WeatherQuality } from "../../../core/gameSettings";
import InfantryInn from "../../../prefabs/buildings/skaduwee/InfantryInn";
import type GameProbableWaffleScene from "../../scenes/GameProbableWaffleScene";
import type { FogOfWarComponent } from "../../tilemap/fog-of-war.component";
import { getSceneExternalComponent } from "../scene-component-helpers";
import type { SimulationTickService } from "../simulation-tick.service";
import { WeatherMap } from "./weather-map";
import { WeatherParticles } from "./weather-particles";
import { type WeatherKind, type WeatherRegion, weatherEventStrength, weatherProfiles } from "./weather-profile";
import { WeatherVegetation } from "./weather-vegetation";

type WeatherSample = { kind: WeatherKind; intensity: number; zoneOpacity: (x: number, y: number) => number };
type RegionWeather = { baseline?: WeatherSample; event: WeatherSample; runoffStrength: number };

/** Samples regional weather from the match clock. Only the local scene owns the particles. */
export class WeatherService {
  static attach(
    scene: GameProbableWaffleScene,
    clock: SimulationTickService,
    fog: FogOfWarComponent,
    mapObjects: readonly Phaser.GameObjects.GameObject[]
  ): void {
    const regions = weatherProfiles[scene.sys.settings.key];
    if (regions) new WeatherService(scene, regions, clock, fog, mapObjects);
  }

  private readonly map: WeatherMap;
  private readonly particles: WeatherParticles;
  private readonly vegetation: WeatherVegetation;
  private readonly states: RegionWeather[];
  private readonly seed: string;
  private readonly preview: string | null;
  private readonly roofObjects: InfantryInn[] = [];
  private readonly optionsSubscription;
  private debug?: Phaser.GameObjects.Graphics;
  private quality: WeatherQuality = "off";
  private lastTime = -1;
  private nextClimateUpdate = 0;
  private spawnCredit = 0;
  private roofCredit = 0;
  private hazeCredit = 0;
  private startBudget = true;

  private constructor(
    private readonly scene: GameProbableWaffleScene,
    private readonly regions: readonly WeatherRegion[],
    private readonly clock: SimulationTickService,
    private readonly fog: FogOfWarComponent,
    mapObjects: readonly Phaser.GameObjects.GameObject[]
  ) {
    this.seed = `${scene.sys.settings.key}/${scene.sys.game.config.seed?.[0] ?? "weather"}`;
    const debugParams = environment.production ? undefined : new URLSearchParams(location.search);
    this.preview = debugParams?.get("weatherPreview") ?? null;
    this.map = new WeatherMap(scene.tilemap, regions);
    this.particles = new WeatherParticles(scene);
    this.vegetation = new WeatherVegetation();
    this.states = regions.map((region, index) => {
      const zoneOpacity = (x: number, y: number) => Math.min(1, (this.map.cellAt(x, y)?.weights[index] ?? 0) * 2);
      return {
        baseline: region.baseline && { ...region.baseline, zoneOpacity },
        event: { kind: region.event.kind, intensity: 0, zoneOpacity },
        runoffStrength: 0
      };
    });
    this.setQuality(GameSettings.loadFromLocalStorage().weatherQuality);
    const options = getSceneExternalComponent(scene, GameOptionsService);
    this.optionsSubscription = options?.optionsChanged().subscribe((change) => {
      if (change.type === "game") this.setQuality((change.payload as GameSettings).weatherQuality);
    });
    for (const object of mapObjects) this.onAdded(object);
    if (debugParams?.has("weatherZones")) this.drawRegions();
    scene.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, this.onAdded, this);
    scene.events.on(Phaser.Scenes.Events.REMOVED_FROM_SCENE, this.onRemoved, this);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.update, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private setQuality(quality: WeatherQuality): void {
    if (quality === this.quality) return;
    this.quality = quality;
    this.particles.setLimits(quality === "full");
    if (quality === "off") {
      this.vegetation.reset();
      this.particles.destroy();
    }
    this.lastTime = -1;
    this.startBudget = true;
  }

  private update(): void {
    if (this.quality === "off") return;
    const view = this.scene.cameras.main.worldView;
    if (view.width <= 0 || view.height <= 0) return;
    const time = this.clock.getInterpolatedTimeMs() / 1000;
    const elapsed = time - this.lastTime;
    const jumped = this.lastTime < 0 || elapsed > 0.4 || elapsed < 0;
    const delta = jumped ? 0 : elapsed;
    this.lastTime = time;
    if (jumped) {
      this.particles.clear();
      this.startBudget = true;
    }
    if (jumped || time >= this.nextClimateUpdate) {
      this.nextClimateUpdate = time + 0.1;
      this.refreshWeather(time);
      this.vegetation.update(view, time, (x, y) => this.wind(time, x, y));
    }
    if (delta <= 0 && !this.startBudget) return;
    this.particles.advance(delta, view);
    this.emitWeather(view, time, delta);
  }

  private refreshWeather(time: number): void {
    this.regions.forEach((region, index) => {
      const state = this.states[index]!;
      const forced = this.preview === region.id || this.preview === "all";
      const strength = forced ? 1 : weatherEventStrength(region, this.seed, time);
      state.event.intensity = strength;
      if (state.baseline) state.baseline.intensity = region.baseline!.intensity * (1 - strength);
      // The ramp itself is derived from match time, so runoff also reconstructs after a seek.
      state.runoffStrength =
        region.event.kind === "rain"
          ? forced
            ? 1
            : weatherEventStrength(region, this.seed, Math.max(0, time - 8))
          : 0;
    });
  }

  private emitWeather(view: Phaser.Geom.Rectangle, time: number, delta: number): void {
    const camera = this.scene.cameras.main;
    const density =
      Math.max(0.35, Math.min(1, (camera.width * camera.height) / (1280 * 720))) *
      Math.min(1, Math.max(0.5, camera.zoom));
    const full = this.quality === "full";
    this.spawnCredit += delta * density * (full ? 230 : 94);
    const attempts = this.startBudget ? (full ? 36 : 14) : Math.min(12, Math.floor(this.spawnCredit));
    this.startBudget = false;
    this.spawnCredit = this.spawnCredit % 1;
    for (let index = 0; index < attempts; index++) {
      const x = view.left - 24 + Math.random() * (view.width + 48);
      const y = view.top - 24 + Math.random() * (view.height + 168);
      const sample = this.sample(x, y);
      if (sample) this.emitAir(sample, x, y, this.wind(time, x, y), full);
    }
    this.hazeCredit += delta * (full ? 14 : 4);
    if (this.hazeCredit >= 1) {
      this.hazeCredit %= 1;
      this.emitHaze(view, time);
    }
    this.roofCredit += delta * (full ? 7 : 3);
    if (this.roofCredit >= 1) {
      this.roofCredit %= 1;
      this.emitRoofDrip(view);
    }
  }

  private sample(x: number, y: number): WeatherSample | undefined {
    const cell = this.map.cellAt(x, y);
    if (!cell) return undefined;
    let roll = Math.random();
    for (let index = 0; index < this.regions.length; index++) {
      const weight = cell.weights[index]!;
      const state = this.states[index]!;
      roll -= state.event.intensity * weight;
      if (roll < 0) return state.event;
      if (!state.baseline) continue;
      roll -= state.baseline.intensity * weight;
      if (roll < 0) return state.baseline;
    }
    return undefined;
  }

  private wind(time: number, x: number, y: number): number {
    const cell = this.map.cellAt(x, y);
    let gust = 0;
    if (cell) {
      for (let index = 0; index < this.regions.length; index++) {
        gust +=
          cell.weights[index]! *
          this.states[index]!.event.intensity *
          (this.states[index]!.event.kind === "rain" ? 0.65 : 1);
      }
    }
    // The slow traveling wave ties the precipitation and nearby vegetation together.
    return (0.65 + gust * 1.65) * Math.sin(time * 0.7 - x * 0.002 - y * 0.001) + 0.45 + gust * 0.7;
  }

  private emitAir(sample: WeatherSample, x: number, y: number, wind: number, full: boolean): void {
    if (sample.kind === "rain") {
      const near = full && Math.random() < 0.3;
      const lifespan = (near ? 0.18 : 0.26) + Math.random() * 0.12;
      const vx = wind * 72;
      const vy = near ? 580 : 410;
      this.particles.spawn("air", {
        frame: "rain",
        x: x - vx * lifespan,
        y: y - vy * lifespan,
        vx,
        vy,
        lifespan,
        rotation: -Math.atan2(vx, vy),
        scale: near ? 1.08 : 0.68,
        alpha: near ? 0.53 : 0.32,
        onLand: Math.random() < (full ? 0.32 : 0.18) ? this.emitImpact : undefined
      });
      return;
    }
    const blizzard = sample.kind === "blizzard";
    const dust = sample.kind === "sandstorm";
    const ash = sample.kind === "ash";
    const lifespan = 0.9 + Math.random() * 1.45;
    const vx = wind * (blizzard || dust ? 37 : 12) + (dust ? 44 : 0);
    const vy = ash ? -12 : dust ? 4 : blizzard ? 36 : 22;
    this.particles.spawn("air", {
      frame: ash ? (Math.random() < 0.09 ? "ember" : "ash") : dust ? "grit" : "flake",
      x: x - vx * lifespan * 0.5,
      y: y - vy * lifespan * 0.5,
      vx,
      vy,
      lifespan,
      alpha: dust ? 0.4 : 0.57,
      scale: 0.42 + Math.random() * (full ? 0.68 : 0.38),
      sway: dust ? 1 : 5 + Math.random() * 6,
      zoneOpacity: sample.zoneOpacity
    });
  }

  private emitImpact = (x: number, y: number): void => {
    const surface = this.map.cellAt(x, y)?.surface;
    if (!surface || !this.isRevealed(x, y)) return;
    const water = surface === "water";
    this.particles.spawn("surface", {
      frame: water ? "ring" : "splash",
      x,
      y,
      lifespan: water ? 0.43 + Math.random() * 0.22 : 0.16,
      alpha: water ? 0.59 : 0.46,
      scale: water ? 0.27 : 0.6,
      endScale: water ? 0.72 : 0.84,
      isVisible: () => this.isRevealed(x, y)
    });
  };

  private emitHaze(view: Phaser.Geom.Rectangle, time: number): void {
    const x = view.left + Math.random() * view.width;
    const y = view.top + Math.random() * view.height;
    const sample = this.sample(x, y);
    if (!sample || (sample.kind !== "blizzard" && sample.kind !== "sandstorm") || sample.intensity < 0.3) return;
    const dust = sample.kind === "sandstorm";
    this.particles.spawn("haze", {
      frame: "haze",
      x,
      y,
      vx: (dust ? 24 : 12) + this.wind(time, x, y) * 9,
      vy: -4,
      lifespan: 1.5 + Math.random() * 0.8,
      alpha: dust ? 0.34 : 0.2,
      scale: 5 + Math.random() * 3,
      tint: dust ? 0xb77b44 : 0xc5d7e3,
      zoneOpacity: sample.zoneOpacity
    });
  }

  private emitRoofDrip(view: Phaser.Geom.Rectangle): void {
    const building = this.roofObjects[Math.floor(Math.random() * this.roofObjects.length)];
    if (!building || !view.contains(building.x, building.y) || !this.roofVisible(building)) return;
    const weights = this.map.cellAt(building.x, building.y)?.weights;
    if (!weights || !weights.some((weight, index) => weight * this.states[index]!.runoffStrength > 0.4)) return;
    // Eave positions are authored for the Infantry Inn silhouette, relative to its prefab origin.
    const x = building.x + (Math.random() < 0.5 ? -35 : 22) * building.scaleX;
    const y = building.y - 47 * building.scaleY;
    this.particles.spawn("air", {
      frame: "rain",
      x,
      y,
      vy: 115,
      lifespan: 0.28,
      scale: 0.47,
      alpha: 0.7,
      isVisible: () => this.roofVisible(building)
    });
  }

  private roofVisible(building: InfantryInn): boolean {
    return Boolean(
      building.scene && building.visible && building.hasVisibleRoof && this.isRevealed(building.x, building.y)
    );
  }

  private isRevealed(x: number, y: number): boolean {
    return this.fog.isTileCurrentlyRevealed(this.map.tileX(x, y), this.map.tileY(x, y));
  }

  private onAdded(object: Phaser.GameObjects.GameObject): void {
    this.vegetation.add(object);
    if (object instanceof InfantryInn && !this.roofObjects.includes(object)) {
      this.roofObjects.push(object);
    }
  }

  private onRemoved(object: Phaser.GameObjects.GameObject): void {
    this.vegetation.remove(object);
    if (!(object instanceof InfantryInn)) return;
    const index = this.roofObjects.indexOf(object);
    if (index >= 0) this.roofObjects.splice(index, 1);
  }

  private drawRegions(): void {
    this.debug = this.scene.add.graphics().setDepth(1_000_002);
    const colors = [0x9de8ff, 0x31aaff, 0xb066ff, 0xffc75c];
    this.regions.forEach((region, index) => {
      if (!region.polygon) return;
      const points = region.polygon.map(
        ([x, y]) => new Phaser.Math.Vector2(this.map.worldX(x, y), this.map.worldY(x, y))
      );
      this.debug!.lineStyle(3, colors[index % colors.length]!, 0.8).strokePoints(points, true);
    });
  }

  private destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, this.onAdded, this);
    this.scene.events.off(Phaser.Scenes.Events.REMOVED_FROM_SCENE, this.onRemoved, this);
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.update, this);
    this.optionsSubscription?.unsubscribe();
    this.particles.destroy();
    this.debug?.destroy();
    this.roofObjects.length = 0;
  }
}
