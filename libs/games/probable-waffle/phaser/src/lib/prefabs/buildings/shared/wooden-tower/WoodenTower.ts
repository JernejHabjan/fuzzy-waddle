import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import WoodenTowerCursor from "./WoodenTowerCursor";
import WoodenTowerFoundation from "./WoodenTowerFoundation";
import WoodenTowerLevel1 from "./WoodenTowerLevel1";
/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../../entity/components/construction/construction-game-object-interface-component";
import { setActorData } from "../../../../data/actor-data";
import { getActorComponent } from "../../../../data/actor-component";
import { getGameObjectLogicalTransform, onObjectReady } from "../../../../data/game-object-helper";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../../../world/services/ActorIndexSystem";
import { ActorTranslateComponent } from "../../../../entity/components/movement/actor-translate-component";
import { FlyingComponent } from "../../../../entity/components/movement/flying-component";
import { HealthComponent } from "../../../../entity/components/combat/components/health-component";
import { StructureTopologyService } from "../../tivara/navigation-topology.events";
import { registerStructureNeighbourType } from "../../tivara/structure-neighbour-types";
import { TilemapComponent } from "../../../../world/tilemap/tilemap.component";
import { ActorDepthOverlay } from "../../../../world/services/actor-depth-overlay";
import { woodenTowerDefinition } from "./wooden-tower.definition";
/* END-USER-IMPORTS */

export default class WoodenTower extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 64, y ?? 211);

    this.blendMode = Phaser.BlendModes.SKIP_CHECK;

    // woodenTowerCursor
    const woodenTowerCursor = new WoodenTowerCursor(scene, 0, 0);
    woodenTowerCursor.visible = false;
    this.add(woodenTowerCursor);

    // woodenTowerFoundation
    const woodenTowerFoundation = new WoodenTowerFoundation(scene, 0, 0);
    woodenTowerFoundation.visible = false;
    this.add(woodenTowerFoundation);

    // woodenTowerLevel1
    const woodenTowerLevel1 = new WoodenTowerLevel1(scene, 0, 0);
    this.add(woodenTowerLevel1);

    this.woodenTowerCursor = woodenTowerCursor;
    this.woodenTowerFoundation = woodenTowerFoundation;
    this.woodenTowerLevel1 = woodenTowerLevel1;

    /* START-USER-CTR-CODE */
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private woodenTowerCursor: WoodenTowerCursor;
  private woodenTowerFoundation: WoodenTowerFoundation;
  private woodenTowerLevel1: WoodenTowerLevel1;

  /* START-USER-CODE */
  override name = ObjectNames.WoodenTower;
  private readonly frontOverlay = new ActorDepthOverlay(this);
  private readonly topologyService = new StructureTopologyService(this, {});
  private isRoofHidden = false;

  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.woodenTowerCursor)],
      []
    );
    this.frontOverlay.setFrame({
      texture: "factions",
      frame: "buildings/shared/wooden_tower/wooden_tower_front.png",
      originX: 0.5,
      originY: 0.879,
      depthOffset: WOODEN_TOWER_FRONT_OVERLAY_DEPTH_OFFSET
    });
    this.syncFrontOverlayVisibility();
    this.topologyService.init();
    onObjectReady(this, this.subscribeToRoofOccupancy, this);
  }

  private subscribeToRoofOccupancy() {
    if (!this.active || !this.scene) return;
    // Roof visibility is presentation. One read after all simulation ticks is sufficient for the frame.
    this.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.updateRoofVisibility, this);
  }

  private updateRoofVisibility() {
    if (!this.active || !this.woodenTowerLevel1.visible) return;
    const hasActorOnTop = this.hasActorStandingOnTop();
    if (hasActorOnTop === this.isRoofHidden) return;
    this.isRoofHidden = hasActorOnTop;
    this.woodenTowerLevel1.setRoofHidden(hasActorOnTop);
    this.syncFrontOverlayVisibility();
  }

  /**
   * Show the front parapet overlay only while the tower roof is hidden (units
   * standing on top). When the roof is visible, the front overlay's roof post
   * would otherwise draw over the roof sprite.
   */
  private syncFrontOverlayVisibility() {
    this.frontOverlay.setActive(this.woodenTowerLevel1.visible && this.isRoofHidden);
  }

  private hasActorStandingOnTop(): boolean {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return false;

    return actorIndex.getActiveActorsAtTiles(actorIndex.getActorFootprint(this), (actor) =>
      actor !== this &&
      !!getActorComponent(actor, ActorTranslateComponent) &&
      !getActorComponent(actor, HealthComponent)?.killed &&
      !getActorComponent(actor, FlyingComponent) &&
      (getGameObjectLogicalTransform(actor)?.z ?? 0) > 0
    ).size > 0;
  }

  private handlePrefabVisibility = (progress: number | null) => {
    const wasCursorVisible = this.woodenTowerCursor.visible;
    const wasLevelVisible = this.woodenTowerLevel1.visible;
    this.woodenTowerCursor.visible = progress === null;
    this.woodenTowerLevel1.visible = progress === 100;
    this.woodenTowerFoundation.visible = progress !== null && progress < 100;
    this.syncFrontOverlayVisibility();
    this.topologyService.notifyIfVisibilityChanged(
      [wasCursorVisible, wasLevelVisible],
      [this.woodenTowerCursor.visible, this.woodenTowerLevel1.visible]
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
    this.scene?.events.off(Phaser.Scenes.Events.POST_UPDATE, this.updateRoofVisibility, this);
    this.topologyService.destroy();
    this.frontOverlay.destroy();
    super.destroy(fromScene);
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

/**
 * Units on the southernmost tile of a 2x2 wooden tower sort at
 * `towerY + tileHeight / 2 + navigableHeight * 2` (224), where isometric
 * `tileHeight = TilemapComponent.tileWidth / 2` (32). Placing the front parapet
 * overlay at `+10` above that (234) keeps it in front of units on top while
 * staying behind units on an adjacent wooden tower south (240).
 */
export const WOODEN_TOWER_FRONT_OVERLAY_DEPTH_OFFSET =
  woodenTowerDefinition.components.navigable.navigableHeight * 2 + TilemapComponent.tileWidth / 4 + 10;

registerStructureNeighbourType(WoodenTower);
