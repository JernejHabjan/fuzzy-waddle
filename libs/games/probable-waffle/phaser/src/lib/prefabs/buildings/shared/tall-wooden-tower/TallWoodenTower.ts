import Phaser from "phaser";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../../entity/components/construction/construction-game-object-interface-component";
import { setActorData } from "../../../../data/actor-data";
import { StructureTopologyService } from "../../tivara/navigation-topology.events";
import { registerStructureNeighbourType } from "../../tivara/structure-neighbour-types";
import { TilemapComponent } from "../../../../world/tilemap/tilemap.component";
import { ActorDepthOverlay } from "../../../../world/services/actor-depth-overlay";
import { tallWoodenTowerDefinition } from "./tall-wooden-tower.definition";
import TallWoodenTowerCursor from "./TallWoodenTowerCursor";
import TallWoodenTowerFoundation from "./TallWoodenTowerFoundation";
import TallWoodenTowerLevel1 from "./TallWoodenTowerLevel1";

export default class TallWoodenTower extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 64, y ?? 303);

    this.blendMode = Phaser.BlendModes.SKIP_CHECK;

    const tallWoodenTowerCursor = new TallWoodenTowerCursor(scene, 0, 0);
    tallWoodenTowerCursor.visible = false;
    this.add(tallWoodenTowerCursor);

    const tallWoodenTowerFoundation = new TallWoodenTowerFoundation(scene, 0, 0);
    tallWoodenTowerFoundation.visible = false;
    this.add(tallWoodenTowerFoundation);

    const tallWoodenTowerLevel1 = new TallWoodenTowerLevel1(scene, 0, 0);
    this.add(tallWoodenTowerLevel1);

    this.tallWoodenTowerCursor = tallWoodenTowerCursor;
    this.tallWoodenTowerFoundation = tallWoodenTowerFoundation;
    this.tallWoodenTowerLevel1 = tallWoodenTowerLevel1;

    this.setup();
  }

  private tallWoodenTowerCursor: TallWoodenTowerCursor;
  private tallWoodenTowerFoundation: TallWoodenTowerFoundation;
  private tallWoodenTowerLevel1: TallWoodenTowerLevel1;

  override name = ObjectNames.TallWoodenTower;
  private readonly frontOverlay = new ActorDepthOverlay(this);
  private readonly topologyService = new StructureTopologyService(this, {});

  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.tallWoodenTowerCursor)],
      []
    );
    this.frontOverlay.setFrame({
      texture: "factions",
      frame: "buildings/shared/tall_wooden_tower/tall_wooden_tower_front.png",
      originX: this.tallWoodenTowerLevel1.originX,
      originY: this.tallWoodenTowerLevel1.originY,
      depthOffset: TALL_WOODEN_TOWER_FRONT_OVERLAY_DEPTH_OFFSET
    });
    this.frontOverlay.setActive(this.tallWoodenTowerLevel1.visible);
    this.topologyService.init();
  }

  private handlePrefabVisibility = (progress: number | null) => {
    const wasCursorVisible = this.tallWoodenTowerCursor.visible;
    const wasLevelVisible = this.tallWoodenTowerLevel1.visible;
    this.tallWoodenTowerCursor.visible = progress === null;
    this.tallWoodenTowerLevel1.visible = progress === 100;
    this.tallWoodenTowerFoundation.visible = progress !== null && progress < 100;
    this.frontOverlay.setActive(this.tallWoodenTowerLevel1.visible);
    this.topologyService.notifyIfVisibilityChanged(
      [wasCursorVisible, wasLevelVisible],
      [this.tallWoodenTowerCursor.visible, this.tallWoodenTowerLevel1.visible]
    );
  };

  override setVisible(value: boolean): this {
    super.setVisible(value);
    this.frontOverlay.syncFromOwner();
    return this;
  }

  override setAlpha(value?: number): this {
    super.setAlpha(value);
    this.frontOverlay.syncFromOwner();
    return this;
  }

  override destroy(fromScene?: boolean) {
    this.topologyService.destroy();
    this.frontOverlay.destroy();
    super.destroy(fromScene);
  }
}

/**
 * Units standing on the southernmost tile of a 2x2 tall wooden tower sort at
 * `towerY + tileHeight + navigableHeight * 2` (424), where isometric
 * `tileHeight = TilemapComponent.tileWidth / 2` (32). Placing the front parapet
 * overlay at `+10` above that (434) keeps it in front of units on top while
 * staying behind units on an adjacent tall wooden tower south (440).
 */
export const TALL_WOODEN_TOWER_FRONT_OVERLAY_DEPTH_OFFSET =
  tallWoodenTowerDefinition.components.navigable.navigableHeight * 2 + TilemapComponent.tileWidth / 2 + 10;

registerStructureNeighbourType(TallWoodenTower);
