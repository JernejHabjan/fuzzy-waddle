import Phaser from "phaser";

/* START OF COMPILED CODE */

export default class EditorWindSway {
  constructor(gameObject: Phaser.GameObjects.Image) {
    this.gameObject = gameObject;
    (gameObject as any)["__EditorWindSway"] = this;
  }

  static getComponent(gameObject: Phaser.GameObjects.GameObject): EditorWindSway | undefined {
    return (gameObject as any)["__EditorWindSway"];
  }

  private gameObject: Phaser.GameObjects.Image;
  public flexibility = 2;
}

/* END OF COMPILED CODE */
