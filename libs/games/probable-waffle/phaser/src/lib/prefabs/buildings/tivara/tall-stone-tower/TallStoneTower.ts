import Phaser from "phaser";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../../entity/components/construction/construction-game-object-interface-component";
import { setActorData } from "../../../../data/actor-data";
import { StructureTopologyService } from "../navigation-topology.events";
import { registerStructureNeighbourType } from "../structure-neighbour-types";
import { TilemapComponent } from "../../../../world/tilemap/tilemap.component";
import { ActorDepthOverlay } from "../../../../world/services/actor-depth-overlay";
import { tallStoneTowerDefinition } from "./tall-stone-tower.definition";
import TallStoneTowerCursor from "./TallStoneTowerCursor";
import TallStoneTowerFoundation1 from "./TallStoneTowerFoundation1";
import TallStoneTowerFoundation2 from "./TallStoneTowerFoundation2";
import TallStoneTowerLevel1 from "./TallStoneTowerLevel1";

export default class TallStoneTower extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 64, y ?? 267);

    this.blendMode = Phaser.BlendModes.SKIP_CHECK;

    const tallStoneTowerCursor = new TallStoneTowerCursor(scene, 0, 0);
    tallStoneTowerCursor.visible = false;
    this.add(tallStoneTowerCursor);

    const tallStoneTowerFoundation1 = new TallStoneTowerFoundation1(scene, 0, 0);
    tallStoneTowerFoundation1.visible = false;
    this.add(tallStoneTowerFoundation1);

    const tallStoneTowerFoundation2 = new TallStoneTowerFoundation2(scene, 0, 0);
    tallStoneTowerFoundation2.visible = false;
    this.add(tallStoneTowerFoundation2);

    const tallStoneTowerLevel1 = new TallStoneTowerLevel1(scene, 0, 0);
    this.add(tallStoneTowerLevel1);

    this.tallStoneTowerCursor = tallStoneTowerCursor;
    this.tallStoneTowerFoundation1 = tallStoneTowerFoundation1;
    this.tallStoneTowerFoundation2 = tallStoneTowerFoundation2;
    this.tallStoneTowerLevel1 = tallStoneTowerLevel1;

    this.setup();
  }

  private tallStoneTowerCursor: TallStoneTowerCursor;
  private tallStoneTowerFoundation1: TallStoneTowerFoundation1;
  private tallStoneTowerFoundation2: TallStoneTowerFoundation2;
  private tallStoneTowerLevel1: TallStoneTowerLevel1;

  override name = ObjectNames.TallStoneTower;
  private readonly frontOverlay = new ActorDepthOverlay(this);
  private readonly topologyService = new StructureTopologyService(this, {});

  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.tallStoneTowerCursor)],
      []
    );
    this.frontOverlay.setFrame({
      texture: "factions",
      frame: "buildings/tivara/tall_stone_tower/tall_stone_tower_front.png",
      originX: this.tallStoneTowerLevel1.originX,
      originY: this.tallStoneTowerLevel1.originY,
      depthOffset: TALL_STONE_TOWER_FRONT_OVERLAY_DEPTH_OFFSET
    });
    this.frontOverlay.setActive(this.tallStoneTowerLevel1.visible);
    this.topologyService.init();
  }

  private handlePrefabVisibility = (progress: number | null) => {
    const wasCursorVisible = this.tallStoneTowerCursor.visible;
    const wasLevelVisible = this.tallStoneTowerLevel1.visible;
    this.tallStoneTowerCursor.visible = progress === null;
    this.tallStoneTowerLevel1.visible = progress === 100;
    this.tallStoneTowerFoundation1.visible = progress !== null && progress < 50;
    this.tallStoneTowerFoundation2.visible = progress !== null && progress >= 50 && progress < 100;
    this.frontOverlay.setActive(this.tallStoneTowerLevel1.visible);
    this.topologyService.notifyIfVisibilityChanged(
      [wasCursorVisible, wasLevelVisible],
      [this.tallStoneTowerCursor.visible, this.tallStoneTowerLevel1.visible]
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
 * Units on the southernmost tile of a 2x2 tall stone tower sort at
 * `towerY + tileHeight + navigableHeight * 2` (472), where isometric
 * `tileHeight = TilemapComponent.tileWidth / 2` (32). Placing the front merlon
 * overlay at `+10` above that (482) keeps it in front of units on top while
 * staying behind units on an adjacent tall stone tower south (488).
 */
export const TALL_STONE_TOWER_FRONT_OVERLAY_DEPTH_OFFSET =
  tallStoneTowerDefinition.components.navigable.navigableHeight * 2 + TilemapComponent.tileWidth / 2 + 10;

registerStructureNeighbourType(TallStoneTower);
