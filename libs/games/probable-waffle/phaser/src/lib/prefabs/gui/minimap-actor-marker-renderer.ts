import Phaser from "phaser";
import type { PlayerNumber, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { ObjectDescriptorComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/object-descriptor-component";
import { getActorComponent } from "../../data/actor-component";
import { isActorConcealedFromPlayer } from "../../entity/components/building/trap-visibility.helper";
import { OwnerComponent } from "../../entity/components/owner-component";
import { VisionComponent } from "../../entity/components/vision-component";
import { isBuilding } from "../../library/building-helpers";
import { getTileCoordsUnderObject } from "../../library/tile-under-object";
import type HudProbableWaffle from "../../world/scenes/hud-scenes/HudProbableWaffle";
import { FogOfWarMode, type FogOfWarComponent } from "../../world/tilemap/fog-of-war.component";
import type { MinimapLayout } from "./minimap-layout";

interface MinimapMarkerDiamond {
  readonly cx: number;
  readonly cy: number;
  readonly color: number;
}

/**
 * Renders and incrementally updates batched actor markers on the minimap using a single Graphics
 * overlay (eliminating hundreds of per-tile Polygon display objects in HudProbableWaffle).
 * Maintains occupied tile indices (for FULL_EXPLORATION fog reveals) and per-owner building counts
 * (for last-enemy-building highlighting) without full-scene scans on incremental updates.
 */
export class MinimapActorMarkerRenderer {
  private readonly blackColor = new Phaser.Display.Color(0, 0, 0);
  private readonly actorMarkers = new Map<Phaser.GameObjects.GameObject, MinimapMarkerDiamond[]>();
  private readonly actorOccupiedTileKeys = new Map<Phaser.GameObjects.GameObject, number[]>();
  private readonly actorsByTileKey = new Map<number, Set<Phaser.GameObjects.GameObject>>();
  private readonly trackedBuildingOwner = new Map<Phaser.GameObjects.GameObject, PlayerNumber>();
  private readonly buildingsByOwner = new Map<PlayerNumber, Set<Phaser.GameObjects.GameObject>>();

  private markerGraphics?: Phaser.GameObjects.Graphics;
  private markerDiamondPixelWidth = 0;
  private markerDiamondPixelHeight = 0;
  private graphicsDirty = false;

  constructor(private readonly lastBuildingsThreshold: number) {}

  getActorsOnTileKey(tileKey: number): ReadonlySet<Phaser.GameObjects.GameObject> | undefined {
    return this.actorsByTileKey.get(tileKey);
  }

  syncAllActors(
    hudScene: HudProbableWaffle,
    fogOfWarComponent: FogOfWarComponent | undefined,
    actors: readonly Phaser.GameObjects.GameObject[],
    currentPlayer: PlayerNumber | undefined,
    layout: MinimapLayout,
    tilemap: Phaser.Tilemaps.Tilemap,
    cellSizeChanged: boolean
  ): void {
    if (cellSizeChanged) {
      this.markerDiamondPixelWidth = layout.pixelWidth;
      this.markerDiamondPixelHeight = layout.pixelHeight;
      this.graphicsDirty = true;
    }

    const activeSet = new Set(actors);
    for (const trackedActor of Array.from(this.actorMarkers.keys())) {
      if (!activeSet.has(trackedActor)) {
        this.removeActor(trackedActor);
      }
    }
    for (const trackedActor of Array.from(this.actorOccupiedTileKeys.keys())) {
      if (!activeSet.has(trackedActor)) {
        this.removeActor(trackedActor);
      }
    }

    this.rebuildBuildingCounts(actors);
    for (const actor of actors) {
      this.syncActor(hudScene, fogOfWarComponent, actor, currentPlayer, layout, tilemap);
    }
    this.flushGraphics(hudScene, layout);
  }

  syncActor(
    hudScene: HudProbableWaffle,
    fogOfWarComponent: FogOfWarComponent | undefined,
    actor: Phaser.GameObjects.GameObject,
    currentPlayer: PlayerNumber | undefined,
    layout: MinimapLayout,
    tilemap: Phaser.Tilemaps.Tilemap
  ): void {
    const objectDescriptor = getActorComponent(actor, ObjectDescriptorComponent);
    if (!objectDescriptor) {
      this.clearActorOccupiedTiles(actor);
      this.releaseActorMarkers(actor);
      return;
    }

    const tilesUnderObject = getTileCoordsUnderObject(tilemap, actor);
    this.updateActorOccupiedTiles(actor, tilesUnderObject, layout.widthInTiles);

    // Concealment takes precedence over both the fog mode and last-building reveal.
    if (isActorConcealedFromPlayer(actor, currentPlayer)) {
      this.releaseActorMarkers(actor);
      return;
    }

    const isLastBuilding = this.isTrackedLastEnemyBuilding(actor, currentPlayer);
    if (!isLastBuilding && !this.shouldShowActorOnMinimap(fogOfWarComponent, actor)) {
      this.releaseActorMarkers(actor);
      return;
    }

    const color = this.resolveActorMarkerColor(actor, objectDescriptor, isLastBuilding);
    if (!color) {
      this.releaseActorMarkers(actor);
      return;
    }

    const visibleTiles = this.filterVisibleActorTiles(fogOfWarComponent, tilesUnderObject, isLastBuilding);
    if (visibleTiles.length === 0) {
      this.releaseActorMarkers(actor);
      return;
    }

    this.markerDiamondPixelWidth = layout.pixelWidth;
    this.markerDiamondPixelHeight = layout.pixelHeight;

    const markers: MinimapMarkerDiamond[] = [];
    for (let index = 0; index < visibleTiles.length; index++) {
      const tile = visibleTiles[index];
      if (!tile) continue;
      const isoX = layout.offsetX + (tile.x - tile.y) * (layout.pixelWidth / 2);
      const isoY = (tile.x + tile.y) * (layout.pixelHeight / 2);
      markers.push({
        cx: layout.x + isoX + layout.pixelWidth / 2,
        cy: layout.y + isoY + layout.pixelHeight / 2,
        color: color.color
      });
    }

    this.actorMarkers.set(actor, markers);
    this.graphicsDirty = true;
  }

  /** Replays all active minimap actor markers into a single Graphics object when dirty. */
  flushGraphics(hudScene: HudProbableWaffle, layout?: MinimapLayout): void {
    if (!this.graphicsDirty) return;
    this.graphicsDirty = false;

    if (layout) {
      this.markerDiamondPixelWidth = layout.pixelWidth;
      this.markerDiamondPixelHeight = layout.pixelHeight;
    }

    if (this.actorMarkers.size === 0) {
      this.markerGraphics?.clear();
      return;
    }

    if (!this.markerGraphics && typeof hudScene.add?.graphics === "function") {
      this.markerGraphics = hudScene.add.graphics();
    }
    const graphics = this.markerGraphics;
    if (!graphics) return;

    graphics.clear();
    const halfW = this.markerDiamondPixelWidth / 2;
    const halfH = this.markerDiamondPixelHeight / 2;
    if (halfW <= 0 || halfH <= 0) return;

    // Group markers by color to minimize fillStyle transitions
    const byColor = new Map<number, MinimapMarkerDiamond[]>();
    for (const markers of this.actorMarkers.values()) {
      for (let i = 0; i < markers.length; i++) {
        const m = markers[i]!;
        let group = byColor.get(m.color);
        if (!group) {
          group = [];
          byColor.set(m.color, group);
        }
        group.push(m);
      }
    }

    for (const [fillColor, group] of byColor) {
      graphics.fillStyle(fillColor, 1);
      for (let i = 0; i < group.length; i++) {
        const { cx, cy } = group[i]!;
        graphics.beginPath();
        graphics.moveTo(cx, cy - halfH);
        graphics.lineTo(cx + halfW, cy);
        graphics.lineTo(cx, cy + halfH);
        graphics.lineTo(cx - halfW, cy);
        graphics.closePath();
        graphics.fillPath();
      }
    }
  }

  /**
   * Updates building membership for an added/changed actor and returns any sibling buildings whose
   * last-enemy-building highlight status flipped across {@link lastBuildingsThreshold}.
   * Pass `ownerOverride` (`null` for unowned) when reacting to {@link ActorIndexSystem.actorOwnershipChanged},
   * which fires before `OwnerComponent` updates its stored owner field.
   */
  syncActorBuildingMembership(
    actor: Phaser.GameObjects.GameObject,
    ownerOverride?: PlayerNumber | null
  ): Phaser.GameObjects.GameObject[] {
    const affected: Phaser.GameObjects.GameObject[] = [];
    const previousOwner = this.trackedBuildingOwner.get(actor);
    const nextOwner = this.getCountedBuildingOwner(actor, ownerOverride);
    if (previousOwner === nextOwner) return affected;

    if (previousOwner !== undefined) {
      this.removeBuildingFromOwnerSet(actor, previousOwner, affected);
    }
    if (nextOwner !== undefined) {
      this.trackedBuildingOwner.set(actor, nextOwner);
      let ownerBuildings = this.buildingsByOwner.get(nextOwner);
      if (!ownerBuildings) {
        ownerBuildings = new Set<Phaser.GameObjects.GameObject>();
        this.buildingsByOwner.set(nextOwner, ownerBuildings);
      }
      const wasThreshold = this.isCountAtLastBuildingThreshold(ownerBuildings.size);
      ownerBuildings.add(actor);
      if (wasThreshold !== this.isCountAtLastBuildingThreshold(ownerBuildings.size)) {
        ownerBuildings.forEach((building) => affected.push(building));
      }
    } else {
      this.trackedBuildingOwner.delete(actor);
    }
    return affected;
  }

  /**
   * Removes an actor's markers and indices, returning any remaining sibling buildings whose
   * last-enemy-building highlight status flipped across {@link lastBuildingsThreshold}.
   */
  removeActor(actor: Phaser.GameObjects.GameObject): Phaser.GameObjects.GameObject[] {
    const affected: Phaser.GameObjects.GameObject[] = [];
    const previousOwner = this.trackedBuildingOwner.get(actor);
    if (previousOwner !== undefined) {
      this.trackedBuildingOwner.delete(actor);
      this.removeBuildingFromOwnerSet(actor, previousOwner, affected);
    }
    this.clearActorOccupiedTiles(actor);
    this.releaseActorMarkers(actor);
    return affected;
  }

  releaseAll(): void {
    if (this.actorMarkers.size > 0) {
      this.actorMarkers.clear();
      this.graphicsDirty = true;
    }
    this.markerGraphics?.clear();
    this.actorOccupiedTileKeys.clear();
    this.actorsByTileKey.clear();
    this.trackedBuildingOwner.clear();
    this.buildingsByOwner.clear();
  }

  destroy(): void {
    this.actorMarkers.clear();
    this.markerGraphics?.destroy();
    this.markerGraphics = undefined;
    this.actorOccupiedTileKeys.clear();
    this.actorsByTileKey.clear();
    this.trackedBuildingOwner.clear();
    this.buildingsByOwner.clear();
    this.markerDiamondPixelWidth = 0;
    this.markerDiamondPixelHeight = 0;
    this.graphicsDirty = false;
  }

  private releaseActorMarkers(actor: Phaser.GameObjects.GameObject): void {
    if (this.actorMarkers.delete(actor)) {
      this.graphicsDirty = true;
    }
  }

  private updateActorOccupiedTiles(
    actor: Phaser.GameObjects.GameObject,
    tiles: readonly Vector2Simple[],
    widthInTiles: number
  ): void {
    this.clearActorOccupiedTiles(actor);
    if (tiles.length === 0) return;
    const keys: number[] = [];
    for (const tile of tiles) {
      if (tile.x < 0 || tile.y < 0 || tile.x >= widthInTiles || tile.y >= widthInTiles) continue;
      const key = tile.y * widthInTiles + tile.x;
      keys.push(key);
      let actorsOnTile = this.actorsByTileKey.get(key);
      if (!actorsOnTile) {
        actorsOnTile = new Set<Phaser.GameObjects.GameObject>();
        this.actorsByTileKey.set(key, actorsOnTile);
      }
      actorsOnTile.add(actor);
    }
    if (keys.length > 0) {
      this.actorOccupiedTileKeys.set(actor, keys);
    }
  }

  private clearActorOccupiedTiles(actor: Phaser.GameObjects.GameObject): void {
    const previousKeys = this.actorOccupiedTileKeys.get(actor);
    if (!previousKeys) return;
    for (const key of previousKeys) {
      const actorsOnTile = this.actorsByTileKey.get(key);
      if (actorsOnTile) {
        actorsOnTile.delete(actor);
        if (actorsOnTile.size === 0) {
          this.actorsByTileKey.delete(key);
        }
      }
    }
    this.actorOccupiedTileKeys.delete(actor);
  }

  private rebuildBuildingCounts(actors: readonly Phaser.GameObjects.GameObject[]): void {
    this.trackedBuildingOwner.clear();
    this.buildingsByOwner.clear();
    for (const actor of actors) {
      const owner = this.getCountedBuildingOwner(actor);
      if (owner === undefined) continue;
      this.trackedBuildingOwner.set(actor, owner);
      let set = this.buildingsByOwner.get(owner);
      if (!set) {
        set = new Set<Phaser.GameObjects.GameObject>();
        this.buildingsByOwner.set(owner, set);
      }
      set.add(actor);
    }
  }

  private removeBuildingFromOwnerSet(
    actor: Phaser.GameObjects.GameObject,
    owner: PlayerNumber,
    affected: Phaser.GameObjects.GameObject[]
  ): void {
    const ownerBuildings = this.buildingsByOwner.get(owner);
    if (!ownerBuildings) return;
    const wasThreshold = this.isCountAtLastBuildingThreshold(ownerBuildings.size);
    ownerBuildings.delete(actor);
    if (ownerBuildings.size === 0) {
      this.buildingsByOwner.delete(owner);
      return;
    }
    if (wasThreshold !== this.isCountAtLastBuildingThreshold(ownerBuildings.size)) {
      ownerBuildings.forEach((building) => affected.push(building));
    }
  }

  private getCountedBuildingOwner(
    actor: Phaser.GameObjects.GameObject,
    ownerOverride?: PlayerNumber | null
  ): PlayerNumber | undefined {
    if (!getActorComponent(actor, ObjectDescriptorComponent)) return undefined;
    if (!isBuilding(actor)) return undefined;
    if (ownerOverride !== undefined) return ownerOverride ?? undefined;
    return getActorComponent(actor, OwnerComponent)?.getOwner();
  }

  private isCountAtLastBuildingThreshold(count: number): boolean {
    return count > 0 && count <= this.lastBuildingsThreshold;
  }

  private isTrackedLastEnemyBuilding(
    actor: Phaser.GameObjects.GameObject,
    currentPlayer: PlayerNumber | undefined
  ): boolean {
    if (currentPlayer === undefined) return false;
    const owner = this.trackedBuildingOwner.get(actor);
    if (owner === undefined || owner === currentPlayer) return false;
    const count = this.buildingsByOwner.get(owner)?.size ?? 0;
    return this.isCountAtLastBuildingThreshold(count);
  }

  private shouldShowActorOnMinimap(
    fogOfWarComponent: FogOfWarComponent | undefined,
    actor: Phaser.GameObjects.GameObject
  ): boolean {
    if (!fogOfWarComponent) return true;
    if (fogOfWarComponent.hasReplayPerspective) {
      const visibility = fogOfWarComponent.getActorReplayVisibility(actor);
      if (visibility !== undefined) return visibility;
    }
    if (fogOfWarComponent.getMode() === FogOfWarMode.ALL_VISIBLE) return true;
    const visionComponent = getActorComponent(actor, VisionComponent);
    if (visionComponent) return visionComponent.visibilityByCurrentPlayer;
    return true;
  }

  private resolveActorMarkerColor(
    actor: Phaser.GameObjects.GameObject,
    objectDescriptor: ObjectDescriptorComponent,
    isLastBuilding: boolean
  ): Phaser.Display.Color | null {
    const ownerColor = getActorComponent(actor, OwnerComponent)?.ownerColor;
    const defaultColor = objectDescriptor.objectDescriptorDefinition?.color;
    const fallbackColor =
      defaultColor === null ? null : defaultColor ? Phaser.Display.Color.IntegerToColor(defaultColor) : this.blackColor;
    const baseColor = ownerColor ?? fallbackColor;
    if (!baseColor) return null;
    if (!isLastBuilding) return baseColor;
    return new Phaser.Display.Color(
      Math.min(255, baseColor.red + 80),
      Math.min(255, baseColor.green + 80),
      Math.min(255, baseColor.blue + 80)
    );
  }

  private filterVisibleActorTiles(
    fogOfWarComponent: FogOfWarComponent | undefined,
    tiles: readonly Vector2Simple[],
    isLastBuilding: boolean
  ): readonly Vector2Simple[] {
    if (isLastBuilding || !fogOfWarComponent || fogOfWarComponent.getMode() !== FogOfWarMode.FULL_EXPLORATION) {
      return tiles;
    }
    return tiles.filter((tile) => fogOfWarComponent.getTileVisibility(tile.x, tile.y) !== "unexplored");
  }
}
