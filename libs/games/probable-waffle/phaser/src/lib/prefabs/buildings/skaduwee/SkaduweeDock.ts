import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import SkaduweeDockCursor from "./SkaduweeDock/SkaduweeDockCursor";
import SkaduweeDockFoundation1 from "./SkaduweeDock/SkaduweeDockFoundation1";
import SkaduweeDockFoundation2 from "./SkaduweeDock/SkaduweeDockFoundation2";
import SkaduweeDockLevel1 from "./SkaduweeDock/SkaduweeDockLevel1";
/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../entity/components/construction/construction-game-object-interface-component";
import { setActorData } from "../../../data/actor-data";
/* END-USER-IMPORTS */

export default class SkaduweeDock extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 128, y ?? 160);

    this.setInteractive(
      new Phaser.Geom.Polygon(
        "-82.98768900874722 -85.08487347562769 -58.35649069754453 -77.54471072730033 2.970166322184525 -113.23481440271644 39.66562503071094 -89.60897112462408 94.96015185177811 -110.2187493033855 121.60206022920141 -64.97777281342141 122.60741526231175 -32.30373423733627 74.35037367301675 -2.143083244026883 122.60741526231175 34.552375464499534 85.91195655378533 67.22641404058467 22.07191195128047 33.5470204313892 -69.41539606175797 68.73444659025014 -114.65637255172209 42.092538212826895 -114.15369503516689 14.445274802293255 -68.4100410286477 -9.180568475799078 -118.67779268416331 -38.8385419525533 -118.67779268416331 -62.9670627472008"
      ),
      Phaser.Geom.Polygon.Contains
    );

    // skaduweeDockCursor
    const skaduweeDockCursor = new SkaduweeDockCursor(scene, 0, 0);
    skaduweeDockCursor.visible = false;
    this.add(skaduweeDockCursor);

    // skaduweeDockFoundation1
    const skaduweeDockFoundation1 = new SkaduweeDockFoundation1(scene, 0, 0);
    skaduweeDockFoundation1.visible = false;
    this.add(skaduweeDockFoundation1);

    // skaduweeDockFoundation2
    const skaduweeDockFoundation2 = new SkaduweeDockFoundation2(scene, 0, 0);
    skaduweeDockFoundation2.visible = false;
    this.add(skaduweeDockFoundation2);

    // skaduweeDockLevel1
    const skaduweeDockLevel1 = new SkaduweeDockLevel1(scene, 0, 0);
    this.add(skaduweeDockLevel1);

    this.skaduweeDockCursor = skaduweeDockCursor;
    this.skaduweeDockFoundation1 = skaduweeDockFoundation1;
    this.skaduweeDockFoundation2 = skaduweeDockFoundation2;
    this.skaduweeDockLevel1 = skaduweeDockLevel1;

    /* START-USER-CTR-CODE */
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private skaduweeDockCursor: SkaduweeDockCursor;
  private skaduweeDockFoundation1: SkaduweeDockFoundation1;
  private skaduweeDockFoundation2: SkaduweeDockFoundation2;
  private skaduweeDockLevel1: SkaduweeDockLevel1;

  /* START-USER-CODE */
  override name = ObjectNames.SkaduweeDock;

  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.skaduweeDockCursor)],
      []
    );
  }

  private handlePrefabVisibility = (progress: number | null) => {
    this.skaduweeDockCursor.visible = progress === null;
    this.skaduweeDockLevel1.visible = progress === 100;
    this.skaduweeDockFoundation1.visible = progress !== null && progress < 50;
    this.skaduweeDockFoundation2.visible = progress !== null && progress >= 50 && progress < 100;
  };
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
