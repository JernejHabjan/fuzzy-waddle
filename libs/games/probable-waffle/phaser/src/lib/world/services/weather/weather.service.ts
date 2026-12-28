import Phaser from "phaser";
import { environment } from "@fuzzy-waddle/environments/environment";
import { GameOptionsService } from "../../../core/game-options.service";
import { GameSettings, type WeatherPreview, type WeatherQuality } from "../../../core/gameSettings";
import InfantryInn from "../../../prefabs/buildings/skaduwee/InfantryInn";
import type GameProbableWaffleScene from "../../scenes/GameProbableWaffleScene";
import { FogOfWarComponent } from "../../tilemap/fog-of-war.component";
import { getSceneComponent, getSceneExternalComponent, getSceneService } from "../scene-component-helpers";
import { AudioService } from "../audio.service";
import { SimulationTickService } from "../simulation-tick.service";
import { WeatherMap } from "./weather-map";
import { WeatherParticles } from "./weather-particles";
import { emitWeatherAir } from "./weather-air";
import { readWeatherAreas } from "./weather-areas";
import { WeatherAudio } from "./weather-audio";
import { emitWeatherHaze } from "./weather-haze";
import { emitWeatherImpact } from "./weather-impact";
import { createWeatherEventSampler, type WeatherKind, type WeatherRegion } from "./weather-profile";
import { TilemapComponent } from "../../tilemap/tilemap.component";
import { emitWeatherRoofDrip } from "./weather-roof-drip";
import type { WeatherSample } from "./weather-sample";
import { WeatherVegetation } from "./weather-vegetation";

type RegionWeather = {
  baseline?: WeatherSample;
  event: WeatherSample;
  sampleEvent: (time: number) => number;
  runoffStrength: number;
};

/** Samples regional weather from the match clock. Only the local scene owns the particles. */
export class WeatherService {
  private readonly map: WeatherMap;
  private readonly regions: readonly WeatherRegion[];
  private readonly clock: SimulationTickService;
  private readonly fog: FogOfWarComponent;
  private readonly particles: WeatherParticles;
  private readonly vegetation: WeatherVegetation;
  private readonly audio: WeatherAudio;
  private readonly states: RegionWeather[];
  private readonly seed: string;
  private preview: WeatherPreview = "scheduled";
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

  constructor(private readonly scene: GameProbableWaffleScene) {
    this.clock = getSceneService(scene, SimulationTickService)!;
    this.fog = getSceneComponent(scene, FogOfWarComponent)!;
    const tilemap = getSceneComponent(scene, TilemapComponent)!.tilemap;
    const mapObjects = scene.children.getChildren();
    this.seed = `${scene.sys.settings.key}/${scene.sys.game.config.seed?.[0] ?? "weather"}`;
    this.regions = readWeatherAreas(mapObjects);
    this.map = new WeatherMap(tilemap, this.regions);
    this.particles = new WeatherParticles(scene);
    this.vegetation = new WeatherVegetation();
    this.audio = new WeatherAudio(scene, () => getSceneService(scene, AudioService)?.sfxVolumeNormalized);
    this.states = this.regions.map((region, index) => {
      const zoneOpacity = (x: number, y: number) => this.map.regionWeightAt(x, y, index);
      return {
        baseline: region.baseline && { ...region.baseline, zoneOpacity },
        event: { kind: region.event.kind, intensity: 0, zoneOpacity },
        sampleEvent: createWeatherEventSampler(region, this.seed),
        runoffStrength: 0
      };
    });
    this.applyOptions(GameSettings.loadFromLocalStorage());
    const options = getSceneExternalComponent(scene, GameOptionsService);
    this.optionsSubscription = options?.optionsChanged().subscribe((change) => {
      if (change.type === "game") this.applyOptions(change.payload as GameSettings);
    });
    for (const object of mapObjects) this.onAdded(object);
    scene.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, this.onAdded, this);
    scene.events.on(Phaser.Scenes.Events.REMOVED_FROM_SCENE, this.onRemoved, this);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.update, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private applyOptions(settings: GameSettings): void {
    this.setQuality(settings.weatherQuality);
    const preview = environment.production ? "scheduled" : settings.weatherPreview;
    this.applyPreview(preview);
  }

  /** Returns the active development weather preview mode. */
  getDebugPreview(): WeatherPreview {
    return this.preview;
  }

  /** Switches weather preview mode at runtime in development builds without mutating saved user settings. */
  setDebugPreview(preview: WeatherPreview): void {
    if (environment.production) return;
    this.applyPreview(preview);
  }

  private applyPreview(preview: WeatherPreview): void {
    if (this.preview === preview) return;
    this.preview = preview;
    this.nextClimateUpdate = 0;
    this.debug?.destroy();
    this.debug = undefined;
    if (preview === "zones" || preview === "peak-and-zones") this.drawRegions();
  }

  private setQuality(quality: WeatherQuality): void {
    if (quality === this.quality) return;
    this.quality = quality;
    this.particles.setLimits(quality === "full");
    if (quality === "off") {
      this.vegetation.reset();
      this.particles.destroy();
      this.audio.stop();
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
      if (this.regions.length) this.updateWeatherAudio(view, jumped ? 0.5 : 0.1);
    }
    if (!this.regions.length || (delta <= 0 && !this.startBudget)) return;
    this.particles.advance(delta, view);
    this.emitWeather(view, time, delta);
  }

  private refreshWeather(time: number): void {
    this.regions.forEach((region, index) => {
      const state = this.states[index]!;
      const forced = this.preview === "peak" || this.preview === "peak-and-zones";
      const strength = forced ? 1 : state.sampleEvent(time);
      state.event.intensity = strength * region.event.intensity;
      if (state.baseline) state.baseline.intensity = region.baseline!.intensity * (1 - strength);
      // The ramp itself is derived from match time, so runoff also reconstructs after a seek.
      state.runoffStrength =
        region.event.kind === "rain"
          ? (forced ? 1 : state.sampleEvent(Math.max(0, time - 8))) * region.event.intensity
          : 0;
    });
  }

  private emitWeather(view: Phaser.Geom.Rectangle, time: number, delta: number): void {
    const camera = this.scene.cameras.main;
    const density =
      Math.max(0.35, Math.min(1, (camera.width * camera.height) / (1280 * 720))) *
      Math.min(1, Math.max(0.5, camera.zoom));
    const full = this.quality === "full";
    let peakStorm = 0;
    for (const state of this.states) {
      if (state.event.intensity > peakStorm) peakStorm = state.event.intensity;
    }
    this.spawnCredit += delta * density * (full ? 230 + peakStorm * 420 : 94 + peakStorm * 90);
    const maxAttempts = full ? 28 : 14;
    const attempts = this.startBudget ? (full ? 72 : 24) : Math.min(maxAttempts, Math.floor(this.spawnCredit));
    this.startBudget = false;
    this.spawnCredit = this.spawnCredit % 1;
    for (let index = 0; index < attempts; index++) {
      const x = view.left - 24 + Math.random() * (view.width + 48);
      const y = view.top - 24 + Math.random() * (view.height + 168);
      const sample = this.sample(x, y);
      if (sample) emitWeatherAir(this.particles, sample, x, y, this.wind(time, x, y), full, this.onImpact);
    }
    this.hazeCredit += delta * (full ? 14 + peakStorm * 22 : 4 + peakStorm * 6);
    const hazeAttempts = Math.min(3, Math.floor(this.hazeCredit));
    if (hazeAttempts > 0) {
      this.hazeCredit %= 1;
      for (let index = 0; index < hazeAttempts; index++) {
        const x = view.left + Math.random() * view.width;
        const y = view.top + Math.random() * view.height;
        const sample = this.sample(x, y);
        if (sample) emitWeatherHaze(this.particles, sample, x, y, this.wind(time, x, y));
      }
    }
    this.roofCredit += delta * (full ? 7 + peakStorm * 9 : 3 + peakStorm * 3);
    if (this.roofCredit >= 1) {
      this.roofCredit %= 1;
      this.sampleRoofDrip(view);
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
    return (0.65 + gust * 2.45) * Math.sin(time * (0.7 + gust * 0.55) - x * 0.002 - y * 0.001) + 0.45 + gust * 1.45;
  }

  private onImpact = (x: number, y: number): void => {
    emitWeatherImpact(this.particles, x, y, this.map.cellAt(x, y)?.surface, () => this.isRevealed(x, y));
  };

  private sampleRoofDrip(view: Phaser.Geom.Rectangle): void {
    const building = this.roofObjects[Math.floor(Math.random() * this.roofObjects.length)];
    if (!building || !view.contains(building.x, building.y) || !this.roofVisible(building)) return;
    const weights = this.map.cellAt(building.x, building.y)?.weights;
    if (!weights || !weights.some((weight, index) => weight * this.states[index]!.runoffStrength > 0.4)) return;
    emitWeatherRoofDrip(this.particles, building, () => this.roofVisible(building));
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
    for (const region of this.regions) {
      const points = region.polygon.map(([x, y]) => new Phaser.Math.Vector2(x, y));
      this.debug.lineStyle(3, region.outlineColor, 0.8).strokePoints(points, true);
    }
  }

  private updateWeatherAudio(view: Phaser.Geom.Rectangle, deltaSeconds: number): void {
    const samplePoints: readonly (readonly [number, number])[] = [
      [view.centerX, view.centerY],
      [view.left + view.width * 0.25, view.top + view.height * 0.25],
      [view.left + view.width * 0.75, view.top + view.height * 0.25],
      [view.left + view.width * 0.25, view.top + view.height * 0.75],
      [view.left + view.width * 0.75, view.top + view.height * 0.75]
    ];
    const totals: Partial<Record<WeatherKind, number>> = {};
    for (const [x, y] of samplePoints) {
      const cell = this.map.cellAt(x, y);
      if (!cell) continue;
      for (let index = 0; index < this.regions.length; index++) {
        const contribution = cell.weights[index]! * this.states[index]!.event.intensity;
        if (contribution <= 0) continue;
        const kind = this.states[index]!.event.kind;
        totals[kind] = (totals[kind] ?? 0) + contribution;
      }
    }
    const peakByKind: Partial<Record<WeatherKind, number>> = {};
    for (const [kind, total] of Object.entries(totals) as [WeatherKind, number][]) {
      peakByKind[kind] = Math.min(1, total / samplePoints.length);
    }
    this.audio.update(peakByKind, deltaSeconds, this.quality === "full" ? 1 : 0.65);
  }

  private destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, this.onAdded, this);
    this.scene.events.off(Phaser.Scenes.Events.REMOVED_FROM_SCENE, this.onRemoved, this);
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.update, this);
    this.optionsSubscription?.unsubscribe();
    this.particles.destroy();
    this.audio.destroy();
    this.debug?.destroy();
    this.roofObjects.length = 0;
  }
}
