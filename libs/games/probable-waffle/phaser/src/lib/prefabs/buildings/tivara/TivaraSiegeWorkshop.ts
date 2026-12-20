import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import TivaraSiegeWorkshopCursor from "./TivaraSiegeWorkshop/TivaraSiegeWorkshopCursor";
import TivaraSiegeWorkshopFoundation1 from "./TivaraSiegeWorkshop/TivaraSiegeWorkshopFoundation1";
import TivaraSiegeWorkshopFoundation2 from "./TivaraSiegeWorkshop/TivaraSiegeWorkshopFoundation2";
import TivaraSiegeWorkshopLevel1 from "./TivaraSiegeWorkshop/TivaraSiegeWorkshopLevel1";
/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../entity/components/construction/construction-game-object-interface-component";
import { setActorData } from "../../../data/actor-data";
/* END-USER-IMPORTS */

export default class TivaraSiegeWorkshop extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 96, y ?? 143.6042587285707);

    this.setInteractive(
      new Phaser.Geom.Polygon(
        "-104.32588326182653 -100.70597208243328 -14.41402276087858 -155.9896160390972 105.26595371673449 -103.74353493719507 122.88381827435273 15.328928969465693 0 48 -107.97095868754059 -3.503960730057173"
      ),
      Phaser.Geom.Polygon.Contains
    );
    this.scaleX = 0.75;
    this.scaleY = 0.75;

    // tivaraSiegeWorkshopCursor
    const tivaraSiegeWorkshopCursor = new TivaraSiegeWorkshopCursor(scene, 0, -32.80567830476093);
    tivaraSiegeWorkshopCursor.visible = false;
    this.add(tivaraSiegeWorkshopCursor);

    // tivaraSiegeWorkshopFoundation1
    const tivaraSiegeWorkshopFoundation1 = new TivaraSiegeWorkshopFoundation1(scene, 0, -32.80567830476093);
    tivaraSiegeWorkshopFoundation1.visible = false;
    this.add(tivaraSiegeWorkshopFoundation1);

    // tivaraSiegeWorkshopFoundation2
    const tivaraSiegeWorkshopFoundation2 = new TivaraSiegeWorkshopFoundation2(scene, 0, -32.80567830476093);
    tivaraSiegeWorkshopFoundation2.visible = false;
    this.add(tivaraSiegeWorkshopFoundation2);

    // tivaraSiegeWorkshopLevel1
    const tivaraSiegeWorkshopLevel1 = new TivaraSiegeWorkshopLevel1(scene, 0, -32.80567830476093);
    this.add(tivaraSiegeWorkshopLevel1);

    this.tivaraSiegeWorkshopCursor = tivaraSiegeWorkshopCursor;
    this.tivaraSiegeWorkshopFoundation1 = tivaraSiegeWorkshopFoundation1;
    this.tivaraSiegeWorkshopFoundation2 = tivaraSiegeWorkshopFoundation2;
    this.tivaraSiegeWorkshopLevel1 = tivaraSiegeWorkshopLevel1;

    /* START-USER-CTR-CODE */
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private tivaraSiegeWorkshopCursor: TivaraSiegeWorkshopCursor;
  private tivaraSiegeWorkshopFoundation1: TivaraSiegeWorkshopFoundation1;
  private tivaraSiegeWorkshopFoundation2: TivaraSiegeWorkshopFoundation2;
  private tivaraSiegeWorkshopLevel1: TivaraSiegeWorkshopLevel1;

  /* START-USER-CODE */
  override name = ObjectNames.TivaraSiegeWorkshop;

  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.tivaraSiegeWorkshopCursor)],
      []
    );
  }

  private handlePrefabVisibility = (progress: number | null) => {
    this.tivaraSiegeWorkshopCursor.visible = progress === null;
    this.tivaraSiegeWorkshopLevel1.visible = progress === 100;
    this.tivaraSiegeWorkshopFoundation1.visible = progress !== null && progress < 50;
    this.tivaraSiegeWorkshopFoundation2.visible = progress !== null && progress >= 50 && progress < 100;
  };
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
