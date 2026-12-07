import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import WoodenTowerCursor from "./WoodenTowerCursor";
import WoodenTowerFoundation from "./WoodenTowerFoundation";
import WoodenTowerLevel1 from "./WoodenTowerLevel1";
/* START-USER-IMPORTS */
import { Subscription } from "rxjs";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../../entity/components/construction/construction-game-object-interface-component";
import { setActorData } from "../../../../data/actor-data";
import { getActorComponent } from "../../../../data/actor-component";
import { getGameObjectLogicalTransform, onObjectReady } from "../../../../data/game-object-helper";
import { getTileCoordsUnderObject } from "../../../../library/tile-under-object";
import { getSceneComponent, getSceneService } from "../../../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../../../world/services/ActorIndexSystem";
import { SimulationTickService } from "../../../../world/services/simulation-tick.service";
import { TilemapComponent } from "../../../../world/tilemap/tilemap.component";
import { ActorTranslateComponent } from "../../../../entity/components/movement/actor-translate-component";
import { FlyingComponent } from "../../../../entity/components/movement/flying-component";
import { HealthComponent } from "../../../../entity/components/combat/components/health-component";
import { StructureTopologyService } from "../../tivara/navigation-topology.events";
import { registerStructureNeighbourType } from "../../tivara/structure-neighbour-types";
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
  private readonly topologyService = new StructureTopologyService(this, {});
  private tickSubscription?: Subscription;
  private isRoofHidden = false;

  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.woodenTowerCursor)],
      []
    );
    this.topologyService.init();
    onObjectReady(this, this.subscribeToRoofOccupancy, this);
  }

  private subscribeToRoofOccupancy() {
    if (!this.active || !this.scene) return;
    const tickService = getSceneService(this.scene, SimulationTickService);
    if (!tickService) return;
    this.tickSubscription?.unsubscribe();
    this.tickSubscription = tickService.tick$.subscribe(() => this.updateRoofVisibility());
  }

  private updateRoofVisibility() {
    if (!this.active || !this.woodenTowerLevel1.visible) return;
    const hasActorOnTop = this.hasActorStandingOnTop();
    if (hasActorOnTop === this.isRoofHidden) return;
    this.isRoofHidden = hasActorOnTop;
    this.woodenTowerLevel1.setRoofHidden(hasActorOnTop);
  }

  private hasActorStandingOnTop(): boolean {
    const tilemap = getSceneComponent(this.scene, TilemapComponent)?.tilemap;
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!tilemap || !actorIndex) return false;

    const towerTiles = getTileCoordsUnderObject(tilemap, this);
    for (const tile of towerTiles) {
      const actors = actorIndex.getActorsAtTile(tile);
      for (const actor of actors) {
        if (actor === this || !actor.active) continue;
        if (getActorComponent(actor, HealthComponent)?.killed) continue;
        if (!getActorComponent(actor, ActorTranslateComponent)) continue;
        if (getActorComponent(actor, FlyingComponent)) continue;
        const z = getGameObjectLogicalTransform(actor)?.z ?? 0;
        if (z > 0) return true;
      }
    }
    return false;
  }

  private handlePrefabVisibility = (progress: number | null) => {
    const wasCursorVisible = this.woodenTowerCursor.visible;
    const wasLevelVisible = this.woodenTowerLevel1.visible;
    this.woodenTowerCursor.visible = progress === null;
    this.woodenTowerLevel1.visible = progress === 100;
    this.woodenTowerFoundation.visible = progress !== null && progress < 100;
    this.topologyService.notifyIfVisibilityChanged(
      [wasCursorVisible, wasLevelVisible],
      [this.woodenTowerCursor.visible, this.woodenTowerLevel1.visible]
    );
  };

  override destroy(fromScene?: boolean) {
    this.tickSubscription?.unsubscribe();
    this.tickSubscription = undefined;
    this.topologyService.destroy();
    super.destroy(fromScene);
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

registerStructureNeighbourType(WoodenTower);
