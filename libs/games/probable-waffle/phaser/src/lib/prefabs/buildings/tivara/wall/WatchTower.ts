import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import WatchTowerCursor from "../WatchTower/WatchTowerCursor";
import WatchTowerFoundation1 from "../WatchTower/WatchTowerFoundation1";
import WatchTowerFoundation2 from "../WatchTower/WatchTowerFoundation2";
import WatchTowerLevel1 from "../WatchTower/WatchTowerLevel1";
/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../../entity/components/construction/construction-game-object-interface-component";
import { setActorData } from "../../../../data/actor-data";
import { StructureTopologyService } from "../navigation-topology.events";
import { registerStructureNeighbourType } from "../structure-neighbour-types";
import { TilemapComponent } from "../../../../world/tilemap/tilemap.component";
import { ActorDepthOverlay } from "../../../../world/services/actor-depth-overlay";
import { watchTowerDefinition } from "../WatchTower/watch-tower.definition";
/* END-USER-IMPORTS */

export default class WatchTower extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 96, y ?? 222);

    this.blendMode = Phaser.BlendModes.SKIP_CHECK;

    // watchTowerCursor
    const watchTowerCursor = new WatchTowerCursor(scene, 0, 0);
    watchTowerCursor.visible = false;
    this.add(watchTowerCursor);

    // watchTowerFoundation1
    const watchTowerFoundation1 = new WatchTowerFoundation1(scene, 0, 0);
    watchTowerFoundation1.visible = false;
    this.add(watchTowerFoundation1);

    // watchTowerFoundation2
    const watchTowerFoundation2 = new WatchTowerFoundation2(scene, 0, 0);
    this.add(watchTowerFoundation2);

    // watchTowerLevel1
    const watchTowerLevel1 = new WatchTowerLevel1(scene, 0, 0);
    this.add(watchTowerLevel1);

    this.watchTowerCursor = watchTowerCursor;
    this.watchTowerFoundation1 = watchTowerFoundation1;
    this.watchTowerFoundation2 = watchTowerFoundation2;
    this.watchTowerLevel1 = watchTowerLevel1;

    /* START-USER-CTR-CODE */
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private watchTowerCursor: WatchTowerCursor;
  private watchTowerFoundation1: WatchTowerFoundation1;
  private watchTowerFoundation2: WatchTowerFoundation2;
  private watchTowerLevel1: WatchTowerLevel1;

  /* START-USER-CODE */
  override name = ObjectNames.WatchTower;
  private readonly frontOverlay = new ActorDepthOverlay(this);
  private readonly topologyService = new StructureTopologyService(this, {});
  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.watchTowerCursor)],
      []
    );
    this.frontOverlay.setFrame({
      texture: "factions",
      frame: "buildings/tivara/watchtower/watchtower_front.png",
      originX: this.watchTowerLevel1.originX,
      originY: this.watchTowerLevel1.originY,
      depthOffset: WATCH_TOWER_FRONT_OVERLAY_DEPTH_OFFSET
    });
    this.frontOverlay.setActive(this.watchTowerLevel1.visible);
    this.topologyService.init();
  }

  private handlePrefabVisibility = (progress: number | null) => {
    const wasCursorVisible = this.watchTowerCursor.visible;
    const wasLevelVisible = this.watchTowerLevel1.visible;
    this.watchTowerCursor.visible = progress === null;
    this.watchTowerLevel1.visible = progress === 100;
    this.watchTowerFoundation1.visible = progress !== null && progress < 50;
    this.watchTowerFoundation2.visible = progress !== null && progress >= 50 && progress < 100;
    this.frontOverlay.setActive(this.watchTowerLevel1.visible);
    this.topologyService.notifyIfVisibilityChanged(
      [wasCursorVisible, wasLevelVisible],
      [this.watchTowerCursor.visible, this.watchTowerLevel1.visible]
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
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

/**
 * Units on the southernmost tile of a 3x3 watchtower sort at
 * `towerY + tileHeight + navigableHeight * 2` (344), where isometric
 * `tileHeight = TilemapComponent.tileWidth / 2` (32). Placing the front merlon
 * overlay at `+10` above that (354) keeps it in front of units on top while
 * staying behind units on an adjacent watchtower south (360).
 */
export const WATCH_TOWER_FRONT_OVERLAY_DEPTH_OFFSET =
  watchTowerDefinition.components.navigable.navigableHeight * 2 + TilemapComponent.tileWidth / 2 + 10;

registerStructureNeighbourType(WatchTower);

