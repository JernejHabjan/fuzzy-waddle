import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../../entity/components/construction/construction-game-object-interface-component";
import { setActorData } from "../../../../data/actor-data";
/* END-USER-IMPORTS */

export default class Moat extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 32, y ?? 48);

    const hitPolygon = new Phaser.Geom.Polygon("0 16 16 0 32 16 16 32");

    // foundation
    const foundation = scene.add.image(0, 0, "environment_1", "goblin/tall tiles/soil_1.png");
    foundation.setInteractive(hitPolygon, Phaser.Geom.Polygon.Contains);
    foundation.setScale(2, 1.25);
    foundation.setOrigin(0.5, 0.75);
    foundation.visible = false;
    this.add(foundation);

    // cursor
    const cursor = scene.add.image(0, 0, "environment_1", "goblin/tall tiles/water_1.png");
    cursor.setScale(2, 1.25);
    cursor.setOrigin(0.5, 0.75);
    cursor.visible = false;
    this.add(cursor);

    // moatSurface — subtle interactive surface over the swapped water tile so
    // units can click/right-click the moat to refill it.
    const moatSurface = scene.add.image(0, 0, "environment_1", "goblin/tall tiles/water_1.png");
    moatSurface.setInteractive(hitPolygon, Phaser.Geom.Polygon.Contains);
    moatSurface.setScale(2, 1.25);
    moatSurface.setOrigin(0.5, 0.75);
    moatSurface.setAlpha(0.1);
    this.add(moatSurface);

    this.foundation = foundation;
    this.cursor = cursor;
    this.moatSurface = moatSurface;

    /* START-USER-CTR-CODE */
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private foundation: Phaser.GameObjects.Image;
  private cursor: Phaser.GameObjects.Image;
  private moatSurface: Phaser.GameObjects.Image;

  /* START-USER-CODE */
  override name = ObjectNames.Moat;

  private setup() {
    this.foundation.setTint(0x9b7a57);
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.cursor)],
      []
    );
  }

  private handlePrefabVisibility = (progress: number | null) => {
    this.cursor.visible = progress === null;
    this.moatSurface.visible = progress === 100;
    this.foundation.visible = progress !== null && progress < 100;
  };
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
