import Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getActorComponent } from "../../../data/actor-component";
import { getGameObjectLogicalTransform, getGameObjectVisibility } from "../../../data/game-object-helper";
import { getResearchedLevelForActor } from "../../../data/actor-level-utils";
import { getBlockingTileCoordsUnderObject, getTileCoordsUnderObject } from "../../../library/tile-under-object";
import { getPwActorDefinition } from "../../../prefabs/definitions/actor-definitions";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { SelectableComponent } from "../../../entity/components/selectable-component";
import { IsoHelper } from "../../tilemap/iso-helper";
import { MAP_RENDER_DEPTH } from "../../tilemap/tilemap.component";
import type { FogScenery, FogShade } from "../../tilemap/fog-of-war/fog-scenery";
import { getSceneService } from "../scene-component-helpers";
import { SceneLightingService } from "../lighting/scene-lighting.service";
import { markGameObjectAmbientResponsive } from "../lighting/lighting-game-object-meta";
import { FLAT_VIEW_ATLAS_KEY, FLAT_VIEW_TILE_FRAMES, type ResolvedFlatViewSpec } from "./flat-view-policy";
import { setFlatViewOwner } from "./flat-view-owner";

/**
 * Depth band for flattened landscape pads: above terrain & fog overlay (-998)
 * and strictly below all world actors/units (which start at positive Y depths).
 */
export const FLAT_VIEW_BASE_DEPTH = MAP_RENDER_DEPTH.fog + 400; // -598

const OPEN_GATE_TILE_ALPHA = 0.28;
const ELEVATED_BORDER_COLOR = 0xe8dec8;
const NEUTRAL_BORDER_COLOR = 0x2a2a2a;
const ICON_BACKDROP_COLOR = 0x111111;
const ICON_BACKDROP_ALPHA = 0.55;
const ICON_ALPHA = 0.92;

const ISO_PERIMETER_NEIGHBORS: ReadonlyArray<{
  readonly dx: number;
  readonly dy: number;
  readonly edge: readonly [readonly [number, number], readonly [number, number]];
}> = [
  // Top-right neighbor (tx, ty - 1): top vertex -> right vertex
  {
    dx: 0,
    dy: -1,
    edge: [
      [0, -1],
      [1, 0]
    ]
  },
  // Bottom-right neighbor (tx + 1, ty): right vertex -> bottom vertex
  {
    dx: 1,
    dy: 0,
    edge: [
      [1, 0],
      [0, 1]
    ]
  },
  // Bottom-left neighbor (tx, ty + 1): bottom vertex -> left vertex
  {
    dx: 0,
    dy: 1,
    edge: [
      [0, 1],
      [-1, 0]
    ]
  },
  // Top-left neighbor (tx - 1, ty): left vertex -> top vertex
  {
    dx: -1,
    dy: 0,
    edge: [
      [-1, 0],
      [0, -1]
    ]
  }
];

/**
 * Manages the sibling flat-ground proxy container for one collapsed world actor:
 * flat isometric tiles, outer perimeter border, optional centered building icon,
 * diamond pointer hit areas, and cached visual bounds.
 */
export class FlatViewProxy {
  public readonly container: Phaser.GameObjects.Container;
  public visualBounds: Phaser.Geom.Rectangle;
  public readonly depth: number;

  private readonly tileImages: Phaser.GameObjects.Image[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly tilemap: Phaser.Tilemaps.Tilemap,
    public readonly actor: Phaser.GameObjects.GameObject,
    private readonly spec: ResolvedFlatViewSpec
  ) {
    this.container = this.scene.add.container(0, 0);
    const logicalY = getGameObjectLogicalTransform(actor)?.y ?? 0;
    this.depth = FLAT_VIEW_BASE_DEPTH + logicalY * 0.001;
    this.container.setDepth(this.depth);
    this.visualBounds = new Phaser.Geom.Rectangle(0, 0, this.tilemap.tileWidth, this.tilemap.tileHeight);

    this.buildVisuals();
    this.syncVisibility();
  }

  /** Rebuilds tiles, perimeter outline, and icon (e.g. on gate toggle, owner color, or construction completion). */
  rebuild(): void {
    this.tileImages.length = 0;
    this.container.removeAll(true);
    this.buildVisuals();
    this.syncVisibility();
  }

  /** Mirrors the owning actor's Fog-of-War / container visibility without mutating actor.visible. */
  syncVisibility(): void {
    const actorVisible = getGameObjectVisibility(this.actor)?.visible ?? true;
    const active = this.actor.active && actorVisible;
    if (this.container.visible !== active) {
      this.container.setVisible(active);
    }
  }

  /** Applies scenery fog shading (for neutral trees/rocks) to all flat tile images. */
  applySceneryFog(sceneryFog: FogScenery, shade: FogShade | undefined): void {
    for (const tileImage of this.tileImages) {
      sceneryFog.apply(tileImage, shade);
    }
  }

  destroy(): void {
    this.tileImages.length = 0;
    this.container.destroy(true);
  }

  private buildVisuals(): void {
    const footprintTiles = this.resolveFootprintTiles();
    if (footprintTiles.length === 0) return;

    const tileWidth = this.tilemap.tileWidth;
    const tileHeight = this.tilemap.tileHeight;
    const halfWidth = tileWidth / 2;
    const halfHeight = tileHeight / 2;

    const blockingKeys = this.spec.isGate
      ? new Set(getBlockingTileCoordsUnderObject(this.tilemap, this.actor).map(toTileKey))
      : null;

    const footprintKeySet = new Set(footprintTiles.map(toTileKey));
    const frame = FLAT_VIEW_TILE_FRAMES[this.spec.tile];
    const isSelectable = !!getActorComponent(this.actor, SelectableComponent);

    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    const tileCenters: Array<{ tile: Vector2Simple; center: Vector2Simple }> = [];

    for (const tile of footprintTiles) {
      const center = this.getTileWorldCenterSafe(tile);
      if (!center) continue;
      tileCenters.push({ tile, center });

      minX = Math.min(minX, center.x - halfWidth);
      maxX = Math.max(maxX, center.x + halfWidth);
      minY = Math.min(minY, center.y - halfHeight);
      maxY = Math.max(maxY, center.y + halfHeight);

      const tileImage = this.scene.add.image(center.x, center.y, FLAT_VIEW_ATLAS_KEY, frame);
      tileImage.setOrigin(0.5, 0.5);
      tileImage.setDisplaySize(tileWidth, tileHeight);

      if (blockingKeys && !blockingKeys.has(toTileKey(tile))) {
        tileImage.setAlpha(OPEN_GATE_TILE_ALPHA);
      }

      if (isSelectable) {
        this.attachDiamondHitArea(tileImage, tileWidth, tileHeight);
        setFlatViewOwner(tileImage, this.actor);
      }

      this.container.add(tileImage);
      this.tileImages.push(tileImage);
    }

    if (tileCenters.length === 0) return;

    this.visualBounds = new Phaser.Geom.Rectangle(minX, minY, maxX - minX, maxY - minY);
    this.drawFootprintBorder(tileCenters, footprintKeySet, halfWidth, halfHeight);

    if (this.spec.showIcon) {
      this.addCenteredBuildingIcon();
    }

    getSceneService(this.scene, SceneLightingService)?.syncGameObjectTree(this.container);
  }

  private resolveFootprintTiles(): Vector2Simple[] {
    const tiles = getTileCoordsUnderObject(this.tilemap, this.actor);
    if (tiles.length > 0) return tiles;

    const logical = getGameObjectLogicalTransform(this.actor);
    if (!logical) return [];
    const fallbackTile = this.tilemap.getTileAtWorldXY(logical.x, logical.y + this.tilemap.tileHeight / 2);
    return fallbackTile ? [{ x: fallbackTile.x, y: fallbackTile.y }] : [];
  }

  private getTileWorldCenterSafe(tile: Vector2Simple): Vector2Simple | null {
    try {
      return IsoHelper.isometricTileToWorldXY(this.scene, tile.x, tile.y);
    } catch {
      const world = this.tilemap.tileToWorldXY(tile.x, tile.y);
      if (!world) return null;
      return {
        x: world.x + this.tilemap.tileWidth / 2,
        y: world.y + this.tilemap.tileHeight / 2
      };
    }
  }

  private attachDiamondHitArea(image: Phaser.GameObjects.Image, fallbackWidth: number, fallbackHeight: number): void {
    // Phaser tests input polygons in unscaled local texture frame coordinates (e.g. 32x16 for wood_2.png).
    const fw = image.frame?.width || fallbackWidth;
    const fh = image.frame?.height || fallbackHeight;
    const polygon = new Phaser.Geom.Polygon([
      { x: fw / 2, y: 0 },
      { x: fw, y: fh / 2 },
      { x: fw / 2, y: fh },
      { x: 0, y: fh / 2 }
    ]);
    image.setInteractive(polygon, Phaser.Geom.Polygon.Contains);
  }

  private drawFootprintBorder(
    tileCenters: ReadonlyArray<{ tile: Vector2Simple; center: Vector2Simple }>,
    footprintKeySet: ReadonlySet<string>,
    halfWidth: number,
    halfHeight: number
  ): void {
    const ownerColor = getActorComponent(this.actor, OwnerComponent)?.ownerColor?.color;
    const borderColor = ownerColor ?? (this.spec.isElevatedStructure ? ELEVATED_BORDER_COLOR : NEUTRAL_BORDER_COLOR);
    const borderAlpha = ownerColor !== undefined ? 0.9 : this.spec.isElevatedStructure ? 0.65 : 0.35;
    const lineWidth = ownerColor !== undefined ? 2 : 1.5;

    const border = this.scene.add.graphics();
    markGameObjectAmbientResponsive(border);
    border.lineStyle(lineWidth, borderColor, borderAlpha);

    for (const { tile, center } of tileCenters) {
      for (const neighbor of ISO_PERIMETER_NEIGHBORS) {
        const neighborKey = `${tile.x + neighbor.dx},${tile.y + neighbor.dy}`;
        if (footprintKeySet.has(neighborKey)) continue;

        const [start, end] = neighbor.edge;
        border.beginPath();
        border.moveTo(center.x + start[0] * halfWidth, center.y + start[1] * halfHeight);
        border.lineTo(center.x + end[0] * halfWidth, center.y + end[1] * halfHeight);
        border.strokePath();
      }
    }

    this.container.add(border);
  }

  private addCenteredBuildingIcon(): void {
    const definition = getPwActorDefinition(this.actor.name, getResearchedLevelForActor(this.actor));
    const smallImage = definition?.components?.info?.smallImage;
    if (!smallImage) return;
    if (!this.scene.textures?.exists(smallImage.key)) return;

    const texture = this.scene.textures.get(smallImage.key);
    if (smallImage.frame && !texture.has(smallImage.frame)) return;

    const cx = this.visualBounds.x + this.visualBounds.width / 2;
    const cy = this.visualBounds.y + this.visualBounds.height / 2;
    const maxIconExtent = Math.min(
      Math.max(Math.min(this.visualBounds.width, this.visualBounds.height) * 0.68, 22),
      44
    );

    const backdrop = this.scene.add.graphics();
    markGameObjectAmbientResponsive(backdrop);
    const radius = maxIconExtent * 0.58;
    backdrop.fillStyle(ICON_BACKDROP_COLOR, ICON_BACKDROP_ALPHA);
    backdrop.fillCircle(cx, cy, radius);
    const ownerColor = getActorComponent(this.actor, OwnerComponent)?.ownerColor?.color;
    if (ownerColor !== undefined) {
      backdrop.lineStyle(1.5, ownerColor, 0.85);
      backdrop.strokeCircle(cx, cy, radius);
    }
    this.container.add(backdrop);

    const icon = this.scene.add.image(cx, cy, smallImage.key, smallImage.frame);
    icon.setOrigin(0.5, 0.5);
    const srcWidth = icon.width || 1;
    const srcHeight = icon.height || 1;
    const scale = maxIconExtent / Math.max(srcWidth, srcHeight);
    icon.setScale(scale);
    icon.setAlpha(ICON_ALPHA);
    this.container.add(icon);
  }
}

function toTileKey(tile: Vector2Simple): string {
  return `${tile.x},${tile.y}`;
}
