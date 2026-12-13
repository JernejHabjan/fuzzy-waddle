import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import TivaraDockCursor from "./TivaraDock/TivaraDockCursor";
import TivaraDockFoundation1 from "./TivaraDock/TivaraDockFoundation1";
import TivaraDockFoundation2 from "./TivaraDock/TivaraDockFoundation2";
import TivaraDockLevel1 from "./TivaraDock/TivaraDockLevel1";
/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../entity/components/construction/construction-game-object-interface-component";
import { setActorData } from "../../../data/actor-data";
/* END-USER-IMPORTS */

export default class TivaraDock extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 128, y ?? 160);

    this.setInteractive(
      new Phaser.Geom.Polygon(
        "-99.98977341054152 -69.68882902074485 -84.4982028512566 -126.64313254752773 -22.98755504233108 -95.20435700074358 6.173048363381753 -113.88536855752837 76.79638473659256 -77.43461430038732 126.00490298373293 -53.74162403324564 125.0936341273044 -29.592999337889694 84.54217001623502 2.3014106371087166 121.60201516643167 27.34489326871892 120.53728984516178 46.953584602106474 88.6428798701634 66.5458650153198 33.05547962802328 35.5627238967499 5.261779506953218 57.88881087924881 -29.36643703733077 37.84089603782121 -88.14327827697068 67.91276829996258 -121.40459153661189 47.86485345853501 -84.4982028512566 13.236636914251022 -122.77149482125466 -31.87117147896103"
      ),
      Phaser.Geom.Polygon.Contains
    );

    // tivaraDockCursor
    const tivaraDockCursor = new TivaraDockCursor(scene, 0, 0);
    tivaraDockCursor.visible = false;
    this.add(tivaraDockCursor);

    // tivaraDockFoundation1
    const tivaraDockFoundation1 = new TivaraDockFoundation1(scene, 0, 0);
    tivaraDockFoundation1.visible = false;
    this.add(tivaraDockFoundation1);

    // tivaraDockFoundation2
    const tivaraDockFoundation2 = new TivaraDockFoundation2(scene, 0, 0);
    tivaraDockFoundation2.visible = false;
    this.add(tivaraDockFoundation2);

    // tivaraDockLevel1
    const tivaraDockLevel1 = new TivaraDockLevel1(scene, 0, 0);
    this.add(tivaraDockLevel1);

    this.tivaraDockCursor = tivaraDockCursor;
    this.tivaraDockFoundation1 = tivaraDockFoundation1;
    this.tivaraDockFoundation2 = tivaraDockFoundation2;
    this.tivaraDockLevel1 = tivaraDockLevel1;

    /* START-USER-CTR-CODE */
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private tivaraDockCursor: TivaraDockCursor;
  private tivaraDockFoundation1: TivaraDockFoundation1;
  private tivaraDockFoundation2: TivaraDockFoundation2;
  private tivaraDockLevel1: TivaraDockLevel1;

  /* START-USER-CODE */
  override name = ObjectNames.TivaraDock;

  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.tivaraDockCursor)],
      []
    );
  }

  private handlePrefabVisibility = (progress: number | null) => {
    this.tivaraDockCursor.visible = progress === null;
    this.tivaraDockLevel1.visible = progress === 100;
    this.tivaraDockFoundation1.visible = progress !== null && progress < 50;
    this.tivaraDockFoundation2.visible = progress !== null && progress >= 50 && progress < 100;
  };
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
