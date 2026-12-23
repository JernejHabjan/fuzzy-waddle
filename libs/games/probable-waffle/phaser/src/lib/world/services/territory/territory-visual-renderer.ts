import Phaser from "phaser";
import type { TerritoryBiome } from "@fuzzy-waddle/probable-waffle-protocol";
import { hashTerritoryCoord } from "@fuzzy-waddle/probable-waffle-gameplay";
import { FogOfWarComponent } from "../../tilemap/fog-of-war.component";
import { IsoHelper } from "../../tilemap/iso-helper";
import { MAP_RENDER_DEPTH } from "../../tilemap/tilemap.component";
import { markGameObjectReceiveSceneLighting } from "../lighting/lighting-game-object-meta";
import { SceneLightingService } from "../lighting/scene-lighting.service";
import { getSceneComponent, getSceneService } from "../scene-component-helpers";
import { TERRAIN_TILES_CHANGED_EVENT, type TerrainTilesChangedPayload } from "./territory-events";
import { TerritoryService } from "./territory.service";

const OVERLAY_DEPTH = (MAP_RENDER_DEPTH.terrain + MAP_RENDER_DEPTH.fog) / 2;
const PARTICLE_TEXTURE_KEY = "__territory_frontier_particle__";
const MAX_FRONTIER_PARTICLES = 96;
const WAVE_FLASH_DURATION_MS = 520;
const FOG_REFRESH_INTERVAL_MS = 400;

/** Exact map palette colors from tiles.tsx (Sand #fad7a8, Snow #e2e8f5). */
const SAND_BASE_COLOR = 0xfad7a8;
const SAND_HIGHLIGHT_COLOR = 0xffe6c2;
const SNOW_BASE_COLOR = 0xe2e8f5;
const SNOW_HIGHLIGHT_COLOR = 0xf4f9ff;
const SNOW_FROST_RIM_COLOR = 0xbae6fd;

interface FrontierParticle {
  readonly image: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  ageMs: number;
  lifeMs: number;
  baseAlpha: number;
}

interface TileWavePulse {
  readonly x: number;
  readonly y: number;
  readonly biome: TerritoryBiome;
  readonly receding: boolean;
  ageMs: number;
}

/**
 * Renders crisp isometric pixel-art edge softening along non-wangset biome borders (e.g. Snow<->Grass
 * and Sand<->Snow), animated tile-conversion wave sweeps as Olival/Emberstone expand or recede,
 * contested enemy seams, and pooled sand/frost particles strictly below FogOfWar.
 */
export class TerritoryVisualRenderer {
  private readonly edgeGraphics: Phaser.GameObjects.Graphics;
  private readonly waveGraphics: Phaser.GameObjects.Graphics;
  private readonly particleLayer: Phaser.GameObjects.Layer;
  private readonly activeParticles: FrontierParticle[] = [];
  private readonly freeParticles: FrontierParticle[] = [];
  private readonly wavePulses: TileWavePulse[] = [];
  private dirty = true;
  private elapsedSinceFogRefreshMs = 0;
  private destroyed = false;
  private lastCamLeft = Number.NaN;
  private lastCamTop = Number.NaN;
  private lastCamRight = Number.NaN;
  private lastCamBottom = Number.NaN;
  private static readonly BORDER_CULL_MARGIN_PX = 128;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly tilemap: Phaser.Tilemaps.Tilemap
  ) {
    this.edgeGraphics = scene.add.graphics();
    this.edgeGraphics.setDepth(OVERLAY_DEPTH);
    markGameObjectReceiveSceneLighting(this.edgeGraphics);

    this.waveGraphics = scene.add.graphics();
    this.waveGraphics.setDepth(OVERLAY_DEPTH + 0.05);
    markGameObjectReceiveSceneLighting(this.waveGraphics);

    const lightingService = getSceneService(scene, SceneLightingService);
    lightingService?.registerDynamicGameObject(this.edgeGraphics);
    lightingService?.registerDynamicGameObject(this.waveGraphics);

    this.particleLayer = scene.add.layer();
    this.particleLayer.setDepth(OVERLAY_DEPTH + 0.1);

    scene.events.on(TERRAIN_TILES_CHANGED_EVENT, this.onTilesChanged, this);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.onUpdate, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.scene.events.off(TERRAIN_TILES_CHANGED_EVENT, this.onTilesChanged, this);
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.onUpdate, this);
    this.edgeGraphics.destroy();
    this.waveGraphics.destroy();
    for (const particle of [...this.activeParticles, ...this.freeParticles]) {
      particle.image.destroy();
    }
    this.activeParticles.length = 0;
    this.freeParticles.length = 0;
    this.wavePulses.length = 0;
    this.particleLayer.destroy();
  }

  private onTilesChanged(payload: TerrainTilesChangedPayload): void {
    if (this.destroyed) return;
    this.dirty = true;
    const fog = getSceneComponent(this.scene, FogOfWarComponent);

    for (const tile of payload.tiles) {
      if (tile.biome === tile.previousBiome) continue;
      if (fog && fog.getTileVisibility(tile.x, tile.y) === "unexplored") continue;
      const biome = tile.biome ?? tile.previousBiome;
      if (!biome) continue;

      const receding = tile.biome === null;
      this.wavePulses.push({ x: tile.x, y: tile.y, biome, receding, ageMs: 0 });
      const world = IsoHelper.isometricTileToWorldXY(this.scene, tile.x, tile.y);
      this.spawnFrontierParticle(world.x, world.y, biome, receding);
      this.spawnFrontierParticle(world.x, world.y, biome, receding);
    }
  }

  private onUpdate(_time: number, delta: number): void {
    if (this.destroyed) return;
    this.updateParticles(delta);
    this.updateWavePulses(delta);

    const territory = getSceneService(this.scene, TerritoryService);
    if (!territory) return;

    if (territory.grid.getOrderedEmitters().length > 0) {
      this.elapsedSinceFogRefreshMs += delta;
      if (this.elapsedSinceFogRefreshMs >= FOG_REFRESH_INTERVAL_MS) {
        this.dirty = true;
        this.elapsedSinceFogRefreshMs = 0;
      }
    }

    const view = this.scene.cameras?.main?.worldView;
    if (view && view.right > view.left && view.bottom > view.top) {
      const margin = TerritoryVisualRenderer.BORDER_CULL_MARGIN_PX;
      const left = view.left - margin;
      const top = view.top - margin;
      const right = view.right + margin;
      const bottom = view.bottom + margin;
      if (
        left !== this.lastCamLeft ||
        top !== this.lastCamTop ||
        right !== this.lastCamRight ||
        bottom !== this.lastCamBottom
      ) {
        this.lastCamLeft = left;
        this.lastCamTop = top;
        this.lastCamRight = right;
        this.lastCamBottom = bottom;
        this.dirty = true;
      }
    }

    if (this.dirty) {
      this.dirty = false;
      this.redrawBorders(territory);
    }
  }

  private redrawBorders(territory: TerritoryService): void {
    this.edgeGraphics.clear();
    const { grid } = territory;
    const fog = getSceneComponent(this.scene, FogOfWarComponent);
    const halfW = this.tilemap.tileWidth / 2;
    const halfH = this.tilemap.tileHeight / 2;
    const view = this.scene.cameras?.main?.worldView;
    const hasView = !!view && view.right > view.left && view.bottom > view.top;
    const margin = TerritoryVisualRenderer.BORDER_CULL_MARGIN_PX;
    const minX = hasView ? view.left - margin : -Infinity;
    const maxX = hasView ? view.right + margin : Infinity;
    const minY = hasView ? view.top - margin : -Infinity;
    const maxY = hasView ? view.bottom + margin : Infinity;

    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const tileState = grid.getTileState(x, y);
        if (!tileState || (!tileState.biome && !tileState.contested)) continue;
        if (fog && fog.getTileVisibility(x, y) === "unexplored") continue;

        const world = IsoHelper.isometricTileToWorldXY(this.scene, x, y);
        if (world.x < minX || world.x > maxX || world.y < minY || world.y > maxY) continue;
        if (tileState.contested) {
          this.drawContestedTile(world.x, world.y, halfW, halfH);
          continue;
        }

        const biome = tileState.biome!;
        // Draw crisp isometric edge tufts strictly along external edges facing a different biome
        // (softening Snow<->Grass, Snow<->Sand, and Sand<->Snow seams without floating round circles).
        this.drawIsometricSeamTufts(grid, x, y, world.x, world.y, halfW, halfH, biome);
      }
    }
  }

  private drawIsometricSeamTufts(
    grid: TerritoryService["grid"],
    tx: number,
    ty: number,
    wx: number,
    wy: number,
    halfW: number,
    halfH: number,
    biome: TerritoryBiome
  ): void {
    const fillColor = biome === "snow" ? SNOW_BASE_COLOR : SAND_BASE_COLOR;
    const highlightColor = biome === "snow" ? SNOW_HIGHLIGHT_COLOR : SAND_HIGHLIGHT_COLOR;

    // 4 cardinal isometric edges: (dx, dy) and edge midpoint vectors relative to tile center.
    const edges: ReadonlyArray<{ dx: number; dy: number; ex: number; ey: number; txv: number; tyv: number }> = [
      { dx: 0, dy: -1, ex: halfW * 0.5, ey: -halfH * 0.5, txv: halfW * 0.42, tyv: halfH * 0.42 },
      { dx: 1, dy: 0, ex: halfW * 0.5, ey: halfH * 0.5, txv: halfW * 0.42, tyv: -halfH * 0.42 },
      { dx: 0, dy: 1, ex: -halfW * 0.5, ey: halfH * 0.5, txv: halfW * 0.42, tyv: halfH * 0.42 },
      { dx: -1, dy: 0, ex: -halfW * 0.5, ey: -halfH * 0.5, txv: halfW * 0.42, tyv: -halfH * 0.42 }
    ];

    for (let eIdx = 0; eIdx < edges.length; eIdx++) {
      const edge = edges[eIdx]!;
      const neighbor = grid.getTileState(tx + edge.dx, ty + edge.dy);
      // Skip internal edges of the same biome and out-of-bounds edges.
      if (!neighbor || neighbor.biome === biome) continue;
      // Sand already uses native tiles.tsx wangset transitions against Grass/Stone/Water;
      // only feather Sand edges when bordering Snow (allied/contested seam).
      if (biome === "sand" && neighbor.biome !== "snow") continue;

      for (let s = 0; s < 3; s++) {
        const along = (s - 1) * 0.55 + (hashTerritoryCoord(tx * 7 + eIdx, ty * 11 + s) - 0.5) * 0.25;
        const px = Math.round(wx + edge.ex + edge.txv * along);
        const py = Math.round(wy + edge.ey + edge.tyv * along);
        const sizeScale = 0.2 + hashTerritoryCoord(tx * 3 + s, ty * 5 + eIdx) * 0.14;
        const dw = Math.max(4, Math.round(halfW * sizeScale));
        const dh = Math.max(2, Math.round(halfH * sizeScale));

        this.edgeGraphics.fillStyle(s === 1 ? highlightColor : fillColor, 0.72);
        this.edgeGraphics.beginPath();
        this.edgeGraphics.moveTo(px, py - dh);
        this.edgeGraphics.lineTo(px + dw, py);
        this.edgeGraphics.lineTo(px, py + dh);
        this.edgeGraphics.lineTo(px - dw, py);
        this.edgeGraphics.closePath();
        this.edgeGraphics.fillPath();
      }
    }
  }

  private updateWavePulses(deltaMs: number): void {
    this.waveGraphics.clear();
    if (this.wavePulses.length === 0) return;

    const halfW = this.tilemap.tileWidth / 2;
    const halfH = this.tilemap.tileHeight / 2;
    for (let i = this.wavePulses.length - 1; i >= 0; i--) {
      const pulse = this.wavePulses[i]!;
      pulse.ageMs += deltaMs;
      if (pulse.ageMs >= WAVE_FLASH_DURATION_MS) {
        this.wavePulses.splice(i, 1);
        continue;
      }
      const progress = pulse.ageMs / WAVE_FLASH_DURATION_MS;
      const intensity = Math.sin(progress * Math.PI);
      const scale = pulse.receding ? 1 - progress * 0.35 : 0.65 + progress * 0.35;
      const world = IsoHelper.isometricTileToWorldXY(this.scene, pulse.x, pulse.y);
      const dw = halfW * scale;
      const dh = halfH * scale;
      const diamond = new Phaser.Geom.Polygon([
        world.x,
        world.y - dh,
        world.x + dw,
        world.y,
        world.x,
        world.y + dh,
        world.x - dw,
        world.y
      ]);

      const fill = pulse.biome === "snow" ? SNOW_HIGHLIGHT_COLOR : SAND_HIGHLIGHT_COLOR;
      const stroke = pulse.biome === "snow" ? SNOW_FROST_RIM_COLOR : SAND_BASE_COLOR;
      this.waveGraphics.fillStyle(fill, intensity * 0.42);
      this.waveGraphics.fillPoints(diamond.points, true);
      this.waveGraphics.lineStyle(1.5, stroke, intensity * 0.75);
      this.waveGraphics.strokePoints(diamond.points, true);
    }
  }

  private drawContestedTile(wx: number, wy: number, halfW: number, halfH: number): void {
    const diamond = new Phaser.Geom.Polygon([
      wx,
      wy - halfH,
      wx + halfW,
      wy,
      wx,
      wy + halfH,
      wx - halfW,
      wy
    ]);
    this.edgeGraphics.fillStyle(0x7c4a7a, 0.28);
    this.edgeGraphics.fillPoints(diamond.points, true);
    this.edgeGraphics.lineStyle(1, 0xc084fc, 0.45);
    this.edgeGraphics.strokePoints(diamond.points, true);
  }

  private spawnFrontierParticle(wx: number, wy: number, biome: TerritoryBiome, receding: boolean): void {
    if (this.activeParticles.length >= MAX_FRONTIER_PARTICLES) return;
    let particle = this.freeParticles.pop();
    if (!particle) {
      this.ensureParticleTexture();
      const image = this.scene.add.image(0, 0, PARTICLE_TEXTURE_KEY);
      this.particleLayer.add(image);
      getSceneService(this.scene, SceneLightingService)?.registerDynamicGameObject(image);
      particle = { image, vx: 0, vy: 0, ageMs: 0, lifeMs: 600, baseAlpha: 0.85 };
    }

    const jitterX = (Math.random() - 0.5) * 24;
    const jitterY = (Math.random() - 0.5) * 12;
    const dir = receding ? -1 : 1;
    particle.vx = biome === "sand" ? (16 + Math.random() * 18) * dir : (Math.random() - 0.5) * 14;
    particle.vy = biome === "snow" ? -(12 + Math.random() * 12) : -(5 + Math.random() * 7);
    particle.ageMs = 0;
    particle.lifeMs = 450 + Math.random() * 400;
    particle.baseAlpha = biome === "snow" ? 0.9 : 0.82;

    particle.image
      .setPosition(wx + jitterX, wy + jitterY)
      .setTint(biome === "snow" ? SNOW_HIGHLIGHT_COLOR : SAND_HIGHLIGHT_COLOR)
      .setScale(biome === "snow" ? 0.5 : 0.75, biome === "snow" ? 0.5 : 0.38)
      .setAlpha(0)
      .setVisible(true);
    this.activeParticles.push(particle);
  }

  private updateParticles(deltaMs: number): void {
    const dt = deltaMs / 1000;
    for (let i = this.activeParticles.length - 1; i >= 0; i--) {
      const particle = this.activeParticles[i]!;
      particle.ageMs += deltaMs;
      if (particle.ageMs >= particle.lifeMs) {
        particle.image.setVisible(false);
        this.activeParticles.splice(i, 1);
        this.freeParticles.push(particle);
        continue;
      }
      const progress = particle.ageMs / particle.lifeMs;
      particle.image.setPosition(particle.image.x + particle.vx * dt, particle.image.y + particle.vy * dt);
      particle.image.setAlpha(Math.sin(progress * Math.PI) * particle.baseAlpha);
    }
  }

  private ensureParticleTexture(): void {
    if (this.scene.textures.exists(PARTICLE_TEXTURE_KEY)) return;
    const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 0, 4, 4);
    g.generateTexture(PARTICLE_TEXTURE_KEY, 4, 4);
    g.destroy();
  }
}
