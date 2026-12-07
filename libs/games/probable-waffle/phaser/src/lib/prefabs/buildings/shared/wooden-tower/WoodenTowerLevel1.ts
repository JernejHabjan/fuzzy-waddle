import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
/* END-USER-IMPORTS */

export default class WoodenTowerLevel1 extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 64, y ?? 211);

    const hitPolygon = new Phaser.Geom.Polygon("8 68 64 38 120 68 120 210 64 240 8 210");

    // withRoofBase
    const withRoofBase = scene.add.image(
      0,
      0,
      "factions",
      "buildings/shared/wooden_tower/wooden_tower_with_roof_base.png"
    );
    withRoofBase.setInteractive(hitPolygon, Phaser.Geom.Polygon.Contains);
    withRoofBase.setOrigin(0.5, 0.879);
    this.add(withRoofBase);

    // onlyRoof
    const onlyRoof = scene.add.image(
      0,
      0,
      "factions",
      "buildings/shared/wooden_tower/wooden_tower_with_roof_only_roof.png"
    );
    onlyRoof.setOrigin(0.5, 0.879);
    this.add(onlyRoof);

    // withoutRoof
    const withoutRoof = scene.add.image(
      0,
      0,
      "factions",
      "buildings/shared/wooden_tower/wooden_tower_without_roof.png"
    );
    withoutRoof.setInteractive(hitPolygon, Phaser.Geom.Polygon.Contains);
    withoutRoof.setOrigin(0.5, 0.879);
    withoutRoof.visible = false;
    this.add(withoutRoof);

    this.withRoofBase = withRoofBase;
    this.onlyRoof = onlyRoof;
    this.withoutRoof = withoutRoof;

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  private withRoofBase: Phaser.GameObjects.Image;
  private onlyRoof: Phaser.GameObjects.Image;
  private withoutRoof: Phaser.GameObjects.Image;

  /* START-USER-CODE */
  /**
   * Switches between the roofed sprite pair and the open-top sprite when units
   * are standing on the tower platform.
   */
  public setRoofHidden(hideRoof: boolean): void {
    this.withRoofBase.visible = !hideRoof;
    this.onlyRoof.visible = !hideRoof;
    this.withoutRoof.visible = hideRoof;
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
