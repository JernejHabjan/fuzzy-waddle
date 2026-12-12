import Phaser from "phaser";

/* START OF COMPILED CODE */

export default class EditorDecoration {
  constructor(gameObject: Phaser.GameObjects.GameObject) {
    /* START-USER-CTR-CODE */
    // Map startup and save restoration identify actors by their prefab name.
    gameObject.setName("").removeInteractive();
    /* END-USER-CTR-CODE */
  }
}

/* END OF COMPILED CODE */
