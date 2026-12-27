import Phaser from "phaser";
import { getActorComponent } from "../../data/actor-component";
import { getGameObjectBounds, getGameObjectLogicalTransform } from "../../data/game-object-helper";
import { ActorTranslateComponent } from "../../entity/components/movement/actor-translate-component";
import { ColliderComponent } from "../../entity/components/movement/collider-component";
import { FlyingComponent } from "../../entity/components/movement/flying-component";
import { NavigableComponent } from "../../entity/components/movement/navigable-component";
import { RepresentableComponent } from "../../entity/components/representable-component";
import { isActorArmedGroundTrap } from "../../entity/components/building/trap-visibility.helper";
import { getTileCoordsUnderObject } from "../../library/tile-under-object";
import { TilemapComponent } from "../tilemap/tilemap.component";
import {
  getActorBaseDepthOffset,
  getActorDepthOverlays,
  isManagedDepthOverlay,
  registerSceneDepthDirtyNotifier,
  unregisterSceneDepthDirtyNotifier,
  type ActorDepthOverlay
} from "./actor-depth-overlay";
import { resolveIsoDepths, type IsoDepthBox, type IsoDepthSortableItem } from "./iso-depth-box";

const UNIT_HALF_TILE_RADIUS = 0.35;
const UNIT_DEPTH_HEIGHT = 32;
const FRONT_PARAPET_HEIGHT = 24;
const SCREEN_BOUNDS_PADDING = 16;

const sceneDepthSorters = new WeakMap<Phaser.Scene, IsoDepthSortService>();

/**
 * Notifies the scene's {@link IsoDepthSortService} (if registered) that depth
 * ordering needs to be refreshed on the next `POST_UPDATE`.
 */
export function markSceneDepthDirty(scene?: Phaser.Scene): void {
  if (!scene) return;
  sceneDepthSorters.get(scene)?.markDirty();
}

/**
 * Scene-owned 2.5D isometric bounding-box topological depth sorter.
 *
 * Replaces scalar `y + z * 2` sorting for active world actors and their managed
 * depth overlays so elevated units on stairs/walls behind towers cannot bleed
 * through tower bodies, while units standing on top of multi-tile towers still
 * sort above the tower body and behind its front parapet overlay.
 */
export class IsoDepthSortService {
  private dirty = true;
  private destroyed = false;
  private tileOriginX = 0;
  private tileOriginY = 16;
  private tileOriginResolved = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly tilemap: Phaser.Tilemaps.Tilemap
  ) {
    sceneDepthSorters.set(scene, this);
    registerSceneDepthDirtyNotifier(scene, () => this.markDirty());
    this.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate, this);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  markDirty(): void {
    this.dirty = true;
  }

  /**
   * Synchronously resolves and applies 2.5D isometric depths for all active
   * sortable actors and managed overlays in the scene.
   */
  sortNow(): void {
    if (this.destroyed) return;
    this.dirty = false;
    this.ensureTileOrigin();

    const entries: Array<{
      readonly target: Phaser.GameObjects.Components.Depth;
      readonly item: IsoDepthSortableItem;
    }> = [];
    const children = this.scene.children?.list;
    if (!children || children.length === 0) return;

    let nextId = 0;
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (!child || !child.active || isManagedDepthOverlay(child)) continue;

      const visibleComp = child as unknown as Partial<Phaser.GameObjects.Components.Visible>;
      if (visibleComp.visible === false) continue;

      const alphaComp = child as unknown as Partial<Phaser.GameObjects.Components.AlphaSingle>;
      if (typeof alphaComp.alpha === "number" && alphaComp.alpha <= 0) continue;

      const depthComp = child as unknown as Partial<Phaser.GameObjects.Components.Depth>;
      if (typeof depthComp.setDepth !== "function") continue;

      if (!this.isSortableWorldActor(child)) continue;

      const transform = getGameObjectLogicalTransform(child);
      if (!transform) continue;

      const ownerResult = this.buildOwnerEntry(child, transform, nextId++);
      if (!ownerResult) continue;

      entries.push(ownerResult.entry);

      const overlays = getActorDepthOverlays(child);
      if (overlays) {
        for (const overlay of overlays) {
          const overlayEntry = this.buildOverlayEntry(
            overlay,
            transform,
            ownerResult.entry.item,
            ownerResult.centerU,
            ownerResult.centerV,
            nextId++
          );
          if (overlayEntry) {
            entries.push(overlayEntry);
          }
        }
      }
    }

    if (entries.length === 0) return;

    const items = entries.map((e) => e.item);
    const resolved = resolveIsoDepths(items);

    for (let i = 0; i < entries.length; i++) {
      const target = entries[i]!.target;
      const nextDepth = resolved[i]!;
      if (Math.abs((target.depth ?? 0) - nextDepth) > 1e-4) {
        target.setDepth(nextDepth);
      }
    }
  }

  private onPostUpdate(): void {
    if (!this.dirty || this.destroyed) return;
    this.sortNow();
  }

  private ensureTileOrigin(): void {
    if (this.tileOriginResolved) return;
    const originTile = this.tilemap?.getTileAt?.(0, 0);
    if (originTile && typeof originTile.getCenterX === "function" && typeof originTile.getCenterY === "function") {
      this.tileOriginX = originTile.getCenterX();
      this.tileOriginY = originTile.getCenterY();
      this.tileOriginResolved = true;
    }
  }

  private worldToTileUV(x: number, y: number): { u: number; v: number } {
    const tileWidth = this.tilemap?.tileWidth || TilemapComponent.tileWidth;
    const tileHeight = this.tilemap?.tileHeight || tileWidth / 2;
    const dx = x - this.tileOriginX;
    const dy = y - this.tileOriginY;
    return {
      u: dy / tileHeight + dx / tileWidth + 0.5,
      v: dy / tileHeight - dx / tileWidth + 0.5
    };
  }

  private isSortableWorldActor(child: Phaser.GameObjects.GameObject): boolean {
    if (getActorDepthOverlays(child)) return true;
    if (getActorComponent(child, ActorTranslateComponent)) return true;
    if (getActorComponent(child, NavigableComponent)) return true;
    if (getActorComponent(child, RepresentableComponent)) return true;
    if (getActorComponent(child, ColliderComponent)) return true;
    if (getActorComponent(child, FlyingComponent)) return true;
    return false;
  }

  private computeScreenBounds(
    actor: Phaser.GameObjects.GameObject,
    x: number,
    y: number,
    z: number
  ): { minX: number; maxX: number; minY: number; maxY: number } {
    const bounds = getGameObjectBounds(actor);
    if (bounds && bounds.width > 0 && bounds.height > 0) {
      const left = typeof bounds.left === "number" ? bounds.left : bounds.x;
      const top = typeof bounds.top === "number" ? bounds.top : bounds.y;
      const right = typeof bounds.right === "number" ? bounds.right : left + bounds.width;
      const bottom = typeof bounds.bottom === "number" ? bounds.bottom : top + bounds.height;
      return {
        minX: left - SCREEN_BOUNDS_PADDING,
        maxX: right + SCREEN_BOUNDS_PADDING,
        minY: top - SCREEN_BOUNDS_PADDING,
        maxY: bottom + SCREEN_BOUNDS_PADDING
      };
    }
    const renderedY = y - z;
    return {
      minX: x - 64 - SCREEN_BOUNDS_PADDING,
      maxX: x + 64 + SCREEN_BOUNDS_PADDING,
      minY: renderedY - 96 - SCREEN_BOUNDS_PADDING,
      maxY: renderedY + 64 + SCREEN_BOUNDS_PADDING
    };
  }

  private buildOwnerEntry(
    actor: Phaser.GameObjects.GameObject,
    transform: { x: number; y: number; z: number },
    id: number
  ): {
    entry: { readonly target: Phaser.GameObjects.Components.Depth; readonly item: IsoDepthSortableItem };
    centerU: number;
    centerV: number;
  } | null {
    const target = actor as unknown as Phaser.GameObjects.Components.Depth;
    const { u, v } = this.worldToTileUV(transform.x, transform.y);
    const z = transform.z ?? 0;
    const s = this.computeScreenBounds(actor, transform.x, transform.y, z);
    const makeEntry = (baseDepth: number, box: IsoDepthBox) => ({
      centerU: u,
      centerV: v,
      entry: {
        target,
        item: {
          id,
          baseDepth,
          box,
          screenMinX: s.minX,
          screenMaxX: s.maxX,
          screenMinY: s.minY,
          screenMaxY: s.maxY
        }
      }
    });

    // Flying units always sort above ground and elevated structures.
    const flyingComponent = getActorComponent(actor, FlyingComponent);
    if (flyingComponent) {
      const flightHeight = flyingComponent.flightDefinition?.height ?? 0;
      const effectiveZ = z + flightHeight;
      return makeEntry(transform.y + flightHeight, {
        minU: u - UNIT_HALF_TILE_RADIUS,
        maxU: u + UNIT_HALF_TILE_RADIUS,
        minV: v - UNIT_HALF_TILE_RADIUS,
        maxV: v + UNIT_HALF_TILE_RADIUS,
        minZ: effectiveZ,
        maxZ: effectiveZ + UNIT_DEPTH_HEIGHT
      });
    }

    // Armed ground traps sit flush with the terrain below walking units.
    if (isActorArmedGroundTrap(actor)) {
      return makeEntry(transform.y - 16, {
        minU: u - 0.45,
        maxU: u + 0.45,
        minV: v - 0.45,
        maxV: v + 0.45,
        minZ: -16,
        maxZ: 0
      });
    }

    // Movable ground/elevated units: use logical Y with a tiny z tie-breaker
    // (not `z * 2`) so elevation is resolved by 3D box constraints instead of
    // inflating Y depth past foreground structures.
    if (getActorComponent(actor, ActorTranslateComponent)) {
      return makeEntry(transform.y + (z > 0 ? Math.min(0.4, z * 0.001) : 0), {
        minU: u - UNIT_HALF_TILE_RADIUS,
        maxU: u + UNIT_HALF_TILE_RADIUS,
        minV: v - UNIT_HALF_TILE_RADIUS,
        maxV: v + UNIT_HALF_TILE_RADIUS,
        minZ: z,
        maxZ: z + UNIT_DEPTH_HEIGHT
      });
    }

    // BridgeStone (or any actor with bridge-slice overlays): owner is top-rightmost base slice (`j = -3`).
    const overlays = getActorDepthOverlays(actor);
    if (overlays && this.hasBridgeSliceOverlay(overlays)) {
      const sliceBounds = this.computeBridgeSliceScreenBounds(transform.x, transform.y, -3);
      return {
        centerU: u,
        centerV: v,
        entry: {
          target,
          item: {
            id,
            baseDepth: transform.y + getActorBaseDepthOffset(actor),
            box: this.buildBridgeSliceBox(transform.x, transform.y, u, v, -3, "base"),
            screenMinX: sliceBounds.minX,
            screenMaxX: sliceBounds.maxX,
            screenMinY: sliceBounds.minY,
            screenMaxY: sliceBounds.maxY
          }
        }
      };
    }

    // Static structures (towers, walls, stairs, buildings, props): derive exact tilemap footprint bounds.
    return makeEntry(transform.y + getActorBaseDepthOffset(actor), this.buildStructureFootprintBox(actor, u, v, z));
  }

  private buildOverlayEntry(
    overlay: ActorDepthOverlay,
    ownerTransform: { x: number; y: number; z: number },
    ownerItem: IsoDepthSortableItem,
    centerU: number,
    centerV: number,
    id: number
  ): { readonly target: Phaser.GameObjects.Components.Depth; readonly item: IsoDepthSortableItem } | null {
    if (!overlay.isOverlayActive()) return null;
    const sprite = overlay.getSprite();
    const frameConfig = overlay.getFrameConfig();
    if (!sprite || !frameConfig || !sprite.visible) return null;

    if (frameConfig.isoBoxMode === "bridge-slice") {
      const tileOffsetV = frameConfig.sliceTileOffsetV ?? 0;
      const layer = frameConfig.sliceLayer ?? "front";
      const sliceBounds = this.computeBridgeSliceScreenBounds(ownerTransform.x, ownerTransform.y, tileOffsetV);
      return {
        target: sprite,
        item: {
          id,
          baseDepth: ownerTransform.y + frameConfig.depthOffset,
          box: this.buildBridgeSliceBox(ownerTransform.x, ownerTransform.y, centerU, centerV, tileOffsetV, layer),
          screenMinX: sliceBounds.minX,
          screenMaxX: sliceBounds.maxX,
          screenMinY: sliceBounds.minY,
          screenMaxY: sliceBounds.maxY
        }
      };
    }

    // Default `"front-parapet"` overlay (walls, watchtowers, tall towers):
    // sits directly above units standing on the structure's rooftop while
    // remaining behind units on tiles strictly in front/south of the structure.
    const minZ = ownerItem.box.maxZ + UNIT_DEPTH_HEIGHT;
    return {
      target: sprite,
      item: {
        id,
        baseDepth: ownerItem.baseDepth,
        box: {
          minU: ownerItem.box.minU,
          maxU: ownerItem.box.maxU,
          minV: ownerItem.box.minV,
          maxV: ownerItem.box.maxV,
          minZ,
          maxZ: minZ + FRONT_PARAPET_HEIGHT
        },
        screenMinX: ownerItem.screenMinX,
        screenMaxX: ownerItem.screenMaxX,
        screenMinY: ownerItem.screenMinY,
        screenMaxY: ownerItem.screenMaxY
      }
    };
  }

  private computeBridgeSliceScreenBounds(
    ownerX: number,
    ownerY: number,
    tileOffsetV: number
  ): { minX: number; maxX: number; minY: number; maxY: number } {
    const tileWidth = this.tilemap?.tileWidth || TilemapComponent.tileWidth;
    const tileHeight = this.tilemap?.tileHeight || tileWidth / 2;
    const sliceX = ownerX - tileOffsetV * (tileWidth / 2);
    const sliceY = ownerY + tileOffsetV * (tileHeight / 2);
    return {
      minX: sliceX - 80 - SCREEN_BOUNDS_PADDING,
      maxX: sliceX + 80 + SCREEN_BOUNDS_PADDING,
      minY: sliceY - 64 - SCREEN_BOUNDS_PADDING,
      maxY: sliceY + 64 + SCREEN_BOUNDS_PADDING
    };
  }

  private buildBridgeSliceBox(
    ownerX: number,
    ownerY: number,
    centerU: number,
    centerV: number,
    tileOffsetV: number,
    layer: "base" | "front"
  ): IsoDepthBox {
    // Derive the exact walkable column U from the tilemap (matching `getTileCoordsUnderObject`'s
    // `origin.y + 32` lookup), falling back to `centerU + 0.5` when no tilemap lookup is available.
    const centerTile = this.tilemap?.getTileAtWorldXY?.(ownerX, ownerY + 32);
    const walkU = centerTile ? centerTile.x + 0.5 : centerU + 0.5;
    const minV = centerV + tileOffsetV - 0.5;
    const maxV = centerV + tileOffsetV + 0.5;
    if (layer === "base") {
      // Keep base slice within `[walkU - 0.5, walkU + 0.5]` so north-shore units (`maxU <= walkU - 0.5`)
      // fall back to `baseDepth` (behind the back parapet), while units on the bridge (`u = walkU`)
      // sort strictly above the deck (`base.maxZ <= unit.minZ`).
      return {
        minU: walkU - 0.5,
        maxU: walkU + 0.5,
        minV,
        maxV,
        minZ: -16,
        maxZ: 0
      };
    }
    return {
      minU: walkU + 0.4,
      maxU: walkU + 0.55,
      minV,
      maxV,
      minZ: 0,
      maxZ: UNIT_DEPTH_HEIGHT
    };
  }

  private buildStructureFootprintBox(
    actor: Phaser.GameObjects.GameObject,
    fallbackU: number,
    fallbackV: number,
    z: number
  ): IsoDepthBox {
    let minU = Math.floor(fallbackU);
    let maxU = minU + 1;
    let minV = Math.floor(fallbackV);
    let maxV = minV + 1;

    const tiles =
      this.tilemap && typeof this.tilemap.getTileAtWorldXY === "function"
        ? getTileCoordsUnderObject(this.tilemap, actor)
        : [];
    if (tiles.length > 0) {
      const firstTile = tiles[0]!;
      minU = firstTile.x;
      maxU = firstTile.x + 1;
      minV = firstTile.y;
      maxV = firstTile.y + 1;
      for (let i = 1; i < tiles.length; i++) {
        const tile = tiles[i]!;
        const tx = tile.x;
        const ty = tile.y;
        if (tx < minU) minU = tx;
        if (tx + 1 > maxU) maxU = tx + 1;
        if (ty < minV) minV = ty;
        if (ty + 1 > maxV) maxV = ty + 1;
      }
    }

    const navigable = getActorComponent(actor, NavigableComponent);
    const navigableHeight = navigable?.isActive() ? navigable.getDestinationHeight() : 0;
    const representableHeight = getActorComponent(actor, RepresentableComponent)?.representableDefinition?.height ?? 0;

    const maxZ =
      navigableHeight > 0 ? navigableHeight : Math.max(UNIT_DEPTH_HEIGHT, Math.round(representableHeight * 0.6));

    return {
      minU,
      maxU,
      minV,
      maxV,
      minZ: z,
      maxZ: z + maxZ
    };
  }

  private hasBridgeSliceOverlay(overlays: ReadonlySet<ActorDepthOverlay>): boolean {
    for (const overlay of overlays) {
      if (overlay.getFrameConfig()?.isoBoxMode === "bridge-slice") {
        return true;
      }
    }
    return false;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    sceneDepthSorters.delete(this.scene);
    unregisterSceneDepthDirtyNotifier(this.scene);
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.onPostUpdate, this);
  }
}
