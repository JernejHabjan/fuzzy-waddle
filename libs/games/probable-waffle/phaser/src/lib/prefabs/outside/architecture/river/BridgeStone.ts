import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { setActorData } from "../../../../data/actor-data";
import { ColliderComponent } from "../../../../entity/components/movement/collider-component";
import { NavigableComponent } from "../../../../entity/components/movement/navigable-component";
import { ObjectDescriptorComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/object-descriptor-component";
import type { ObjectDescriptorDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/object-descriptor-definition";
import type { ColliderDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/collider-definition";
import type { NavigableDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/navigable-definition";
import { ActorDepthOverlay, setActorBaseDepthOffset } from "../../../../world/services/actor-depth-overlay";
/* END-USER-IMPORTS */

export default class BridgeStone extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 160, y ?? 96, texture || "outside", frame ?? "architecture/river/bridge_stone.png");

    this.setInteractive(
      new Phaser.Geom.Polygon(
        "76.20450677413014 103.3684282381837 188.70588473344927 47.26014606606756 224.59240023439665 46.97533245098068 269.5929514181243 71.4693033484527 89.3059330681268 171.15406862886206 35.19134620161887 145.5208432710425"
      ),
      Phaser.Geom.Polygon.Contains
    );

    /* START-USER-CTR-CODE */
    const navigableComponent = new NavigableComponent(this, { shrinkPathToRight: 4 } satisfies NavigableDefinition);
    // BridgeStone's 1x5 walkable strip runs along the logical Y axis (top-right <-> bottom-left in iso view).
    // Keep only the two bridge ends open so units cannot step sideways through the stone parapets onto shore tiles.
    navigableComponent.allowNavigablePath({
      top: true,
      bottom: true
    });
    setActorData(
      this,
      [
        new ObjectDescriptorComponent({
          color: 0x97a09e
        } satisfies ObjectDescriptorDefinition),
        new ColliderComponent(this, {
          enabled: true,
          blockingTileOffsets: BRIDGE_STONE_BLOCKING_TILE_OFFSETS
        } satisfies ColliderDefinition),
        navigableComponent
      ],
      []
    );
    this.setupPerTileDepthSlices();
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.BridgeStone;
  private readonly sliceOverlays: ActorDepthOverlay[] = [];

  /**
   * Splits the 1x5 diagonal bridge into 7 per-tile isometric strips (base deck +
   * back parapet, and front parapet) so units crossing the upper half sort in
   * front of the deck while units on the south shore sort in front of the front
   * parapet at every tile along the bridge.
   */
  private setupPerTileDepthSlices(): void {
    const firstBaseFrame = "architecture/river/bridge_stone_base_0.png";
    if (this.scene?.textures?.getFrame?.("outside", firstBaseFrame)) {
      this.setFrame(firstBaseFrame);
    }
    setActorBaseDepthOffset(this, BRIDGE_STONE_BASE_SLICE_DEPTH_OFFSETS[0]);

    for (let s = 1; s < BRIDGE_STONE_SLICE_COUNT; s++) {
      const overlay = new ActorDepthOverlay(this);
      overlay.setFrame({
        texture: "outside",
        frame: `architecture/river/bridge_stone_base_${s}.png`,
        originX: this.originX,
        originY: this.originY,
        depthOffset: BRIDGE_STONE_BASE_SLICE_DEPTH_OFFSETS[s]!,
        anchorToOwnerY: true,
        isoBoxMode: "bridge-slice",
        sliceTileOffsetV: BRIDGE_STONE_SLICE_TILE_OFFSETS_V[s],
        sliceLayer: "base"
      });
      this.sliceOverlays.push(overlay);
    }

    for (let s = 0; s < BRIDGE_STONE_SLICE_COUNT; s++) {
      // The two tapered ramp end-caps (slices 0 and 6) slope down to ground level,
      // so treat them as base-layer ramp geometry rather than raised front parapets
      // to prevent them from clipping units entering or exiting the bridge.
      const isRampCap = s === 0 || s === BRIDGE_STONE_SLICE_COUNT - 1;
      const overlay = new ActorDepthOverlay(this);
      overlay.setFrame({
        texture: "outside",
        frame: `architecture/river/bridge_stone_front_${s}.png`,
        originX: this.originX,
        originY: this.originY,
        depthOffset: BRIDGE_STONE_FRONT_SLICE_DEPTH_OFFSETS[s]!,
        anchorToOwnerY: true,
        isoBoxMode: "bridge-slice",
        sliceTileOffsetV: BRIDGE_STONE_SLICE_TILE_OFFSETS_V[s],
        sliceLayer: isRampCap ? "base" : "front"
      });
      this.sliceOverlays.push(overlay);
    }
  }

  override setVisible(value: boolean): this {
    super.setVisible(value);
    for (const overlay of this.sliceOverlays) {
      overlay.syncFromOwner();
    }
    return this;
  }

  override setAlpha(topLeft?: number, topRight?: number, bottomLeft?: number, bottomRight?: number): this {
    super.setAlpha(topLeft, topRight, bottomLeft, bottomRight);
    for (const overlay of this.sliceOverlays) {
      overlay.syncFromOwner();
    }
    return this;
  }

  override destroy(fromScene?: boolean) {
    for (const overlay of this.sliceOverlays) {
      overlay.destroy();
    }
    this.sliceOverlays.length = 0;
    super.destroy(fromScene);
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

/**
 * 7 isometric tile slices along the bridge's `dv` axis (`j = -3..+3`).
 * At each slice `j`, the walkable centerline sits at `bridgeY + j * 16 + 8`:
 * - Base slice (deck + back parapet) sorts at `j * 16 - 2` (in front of north shore, behind units on the bridge).
 * - Front parapet slice sorts at `j * 16 + 18` (in front of units on the bridge, behind south shore),
 *   with the bottom-leftmost ramp cap (`j = +3`) at `+56` (above the last walkable bridge tile at `+48`,
 *   below units exiting onto the south/west shore at `+64`).
 */
export const BRIDGE_STONE_SLICE_COUNT = 7;
export const BRIDGE_STONE_SLICE_TILE_OFFSETS_V = [-3, -2, -1, 0, 1, 2, 3] as const;
export const BRIDGE_STONE_BASE_SLICE_DEPTH_OFFSETS = [-50, -34, -18, -2, 14, 30, 46] as const;
export const BRIDGE_STONE_FRONT_SLICE_DEPTH_OFFSETS = [-49, -14, 2, 18, 34, 50, 47] as const;

/** Depth offset of the southernmost raised front parapet slice (above last bridge tile `+48`, below shore exit `+64`). */
export const BRIDGE_STONE_FRONT_OVERLAY_DEPTH_OFFSET = BRIDGE_STONE_FRONT_SLICE_DEPTH_OFFSETS[5];

/**
 * Tile offsets under BridgeStone's stone parapets (both sides of the 1x5 walkable
 * center strip, including the sloped ramp ends) that must remain unwalkable even
 * when placed over walkable terrain such as sand or grass.
 */
export const BRIDGE_STONE_BLOCKING_TILE_OFFSETS = [
  { x: -1, y: -3 },
  { x: -1, y: -2 },
  { x: -1, y: -1 },
  { x: -1, y: 0 },
  { x: -1, y: 1 },
  { x: -1, y: 2 },
  { x: -1, y: 3 },
  { x: 1, y: -3 },
  { x: 1, y: -2 },
  { x: 1, y: -1 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 1, y: 2 },
  { x: 1, y: 3 }
] as const;
