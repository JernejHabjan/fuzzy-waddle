import Phaser from "phaser";
import type { TerritoryBiome } from "@fuzzy-waddle/probable-waffle-protocol";
import { hashTerritoryCoord } from "@fuzzy-waddle/probable-waffle-gameplay";
import { FogOfWarComponent } from "../../tilemap/fog-of-war.component";
import { IsoHelper } from "../../tilemap/iso-helper";
import { MAP_RENDER_DEPTH } from "../../tilemap/tilemap.component";
import { markGameObjectIgnoreSceneLighting } from "../lighting/lighting-game-object-meta";
import { getSceneComponent, getSceneService } from "../scene-component-helpers";
import { TERRAIN_TILES_CHANGED_EVENT, type TerrainTilesChangedPayload } from "./territory-events";
import { TerritoryService } from "./territory.service";

const OVERLAY_DEPTH = (MAP_RENDER_DEPTH.terrain + MAP_RENDER_DEPTH.fog) / 2;
const PARTICLE_TEXTURE_KEY = "__territory_frontier_particle__";
const MAX_FRONTIER_PARTICLES = 72;
const FRONTIER_REDRAW_INTERVAL_MS = 80;
const FOG_REFRESH_INTERVAL_MS = 400;

interface FrontierParticle {
  readonly image: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  ageMs: number;
  lifeMs: number;
  baseAlpha: number;
}

/**
 * Renders the feathered organic frontier overlay (solving missing Snow<->Grass / Sand<->Snow
 * tileset transitions) and pooled frontier frost/sand particles strictly below FogOfWar.
 */
export class TerritoryVisualRenderer {
  private readonly frontierGraphics: Phaser.GameObjects.Graphics;
  private readonly particleLayer: Phaser.GameObjects.Layer;
  private readonly activeParticles: FrontierParticle[] = [];
  private readonly freeParticles: FrontierParticle[] = [];
  private dirty = true;
  private elapsedSinceRedrawMs = 0;
  private elapsedSinceFogRefreshMs = 0;
  private destroyed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly tilemap: Phaser.Tilemaps.Tilemap
  ) {
    this.frontierGraphics = scene.add.graphics();
    this.frontierGraphics.setDepth(OVERLAY_DEPTH);
    markGameObjectIgnoreSceneLighting(this.frontierGraphics);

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
    this.frontierGraphics.destroy();
    for (const particle of [...this.activeParticles, ...this.freeParticles]) {
      particle.image.destroy();
    }
    this.activeParticles.length = 0;
    this.freeParticles.length = 0;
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
      const world = IsoHelper.isometricTileToWorldXY(this.scene, tile.x, tile.y);
      this.spawnFrontierParticle(world.x, world.y, biome, tile.biome === null);
    }
  }

  private onUpdate(_time: number, delta: number): void {
    if (this.destroyed) return;
    this.updateParticles(delta);

    const territory = getSceneService(this.scene, TerritoryService);
    if (!territory) return;

    if (territory.grid.hasAnimatingEmitters()) {
      this.elapsedSinceRedrawMs += delta;
      if (this.elapsedSinceRedrawMs >= FRONTIER_REDRAW_INTERVAL_MS) {
        this.dirty = true;
        this.elapsedSinceRedrawMs = 0;
      }
    } else if (territory.grid.getOrderedEmitters().length > 0) {
      // Refresh periodically so enemy frontiers reveal promptly when scouts lift fog of war.
      this.elapsedSinceFogRefreshMs += delta;
      if (this.elapsedSinceFogRefreshMs >= FOG_REFRESH_INTERVAL_MS) {
        this.dirty = true;
        this.elapsedSinceFogRefreshMs = 0;
      }
    }

    if (this.dirty) {
      this.dirty = false;
      this.redrawFrontier(territory);
    }
  }

  private redrawFrontier(territory: TerritoryService): void {
    this.frontierGraphics.clear();
    const { grid } = territory;
    const fog = getSceneComponent(this.scene, FogOfWarComponent);
    const halfW = this.tilemap.tileWidth / 2;
    const halfH = this.tilemap.tileHeight / 2;

    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const tileState = grid.getTileState(x, y);
        if (!tileState || (!tileState.biome && !tileState.contested)) continue;
        if (fog && fog.getTileVisibility(x, y) === "unexplored") continue;

        const world = IsoHelper.isometricTileToWorldXY(this.scene, x, y);
        if (tileState.contested) {
          this.drawContestedTile(world.x, world.y, halfW, halfH);
          continue;
        }

        const biome = tileState.biome!;
        const isBorder = this.isBiomeEdgeTile(grid, x, y, biome);
        if (!isBorder && tileState.coverage >= 0.78) continue;

        this.drawFeatheredFrontierTile(x, y, world.x, world.y, halfW, halfH, biome, tileState.coverage, isBorder);
      }
    }
  }

  private isBiomeEdgeTile(
    grid: TerritoryService["grid"],
    x: number,
    y: number,
    biome: TerritoryBiome
  ): boolean {
    const neighbors = [
      grid.getTileState(x - 1, y),
      grid.getTileState(x + 1, y),
      grid.getTileState(x, y - 1),
      grid.getTileState(x, y + 1)
    ];
    return neighbors.some((neighbor) => !neighbor || neighbor.biome !== biome || neighbor.contested);
  }

  private drawFeatheredFrontierTile(
    tx: number,
    ty: number,
    wx: number,
    wy: number,
    halfW: number,
    halfH: number,
    biome: TerritoryBiome,
    coverage: number,
    isBorder: boolean
  ): void {
    const fillColor = biome === "snow" ? 0xeaf5fc : 0xdcb87a;
    const rimColor = biome === "snow" ? 0xbae6fd : 0xf59e0b;
    const alpha = Math.min(0.85, Math.max(0.25, coverage * 0.85));

    // Organic feathered multi-lobe ellipses blend smoothly across Snow<->Grass and Sand<->Snow seams.
    const lobeCount = isBorder ? 4 : 3;
    for (let i = 0; i < lobeCount; i++) {
      const ox = (hashTerritoryCoord(tx * 5 + i, ty * 7 + 3) - 0.5) * halfW * 0.85;
      const oy = (hashTerritoryCoord(tx * 11 + 1, ty * 3 + i) - 0.5) * halfH * 0.85;
      const rx = halfW * (0.62 + hashTerritoryCoord(tx + i * 3, ty + 9) * 0.35);
      const ry = halfH * (0.62 + hashTerritoryCoord(tx + 13, ty + i * 5) * 0.35);

      this.frontierGraphics.fillStyle(fillColor, alpha * 0.42);
      this.frontierGraphics.fillEllipse(wx + ox, wy + oy, rx * 2, ry * 2);
    }

    if (coverage < 0.85) {
      this.frontierGraphics.lineStyle(1.5, rimColor, (1 - coverage) * 0.65);
      this.frontierGraphics.strokeEllipse(wx, wy, halfW * 1.35, halfH * 1.35);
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
    this.frontierGraphics.fillStyle(0x7c4a7a, 0.32);
    this.frontierGraphics.fillPoints(diamond.points, true);
  }

  private spawnFrontierParticle(wx: number, wy: number, biome: TerritoryBiome, receding: boolean): void {
    if (this.activeParticles.length >= MAX_FRONTIER_PARTICLES) return;
    let particle = this.freeParticles.pop();
    if (!particle) {
      this.ensureParticleTexture();
      const image = this.scene.add.image(0, 0, PARTICLE_TEXTURE_KEY);
      markGameObjectIgnoreSceneLighting(image);
      this.particleLayer.add(image);
      particle = { image, vx: 0, vy: 0, ageMs: 0, lifeMs: 600, baseAlpha: 0.75 };
    }

    const jitterX = (Math.random() - 0.5) * 20;
    const jitterY = (Math.random() - 0.5) * 10;
    const dir = receding ? -1 : 1;
    particle.vx = biome === "sand" ? (14 + Math.random() * 14) * dir : (Math.random() - 0.5) * 12;
    particle.vy = biome === "snow" ? -(10 + Math.random() * 10) : -(4 + Math.random() * 6);
    particle.ageMs = 0;
    particle.lifeMs = 500 + Math.random() * 450;
    particle.baseAlpha = biome === "snow" ? 0.8 : 0.72;

    particle.image
      .setPosition(wx + jitterX, wy + jitterY)
      .setTint(biome === "snow" ? 0xe0f2fe : 0xf5c876)
      .setScale(biome === "snow" ? 0.65 : 0.85, biome === "snow" ? 0.65 : 0.45)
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
    g.fillCircle(4, 4, 4);
    g.generateTexture(PARTICLE_TEXTURE_KEY, 8, 8);
    g.destroy();
  }
}
