import Phaser from "phaser";

// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";

export type GoblinPotState = "empty" | "cooking" | "boiling" | "boilingPoison";

const GOBLIN_POT_FRAMES: Record<GoblinPotState, string> = {
  empty: "goblin/pot_empty.png",
  cooking: "goblin/pot_cooking.png",
  boiling: "goblin/pot_boiling.png",
  boilingPoison: "goblin/pot_boiling_poison.png"
};
/* END-USER-IMPORTS */

export default class GoblinPot extends Phaser.GameObjects.Image {

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 32, y ?? 48, texture || "environment_1", frame ?? "goblin/pot_empty.png");

    this.setInteractive(new Phaser.Geom.Circle(16, 16, 16), Phaser.Geom.Circle.Contains);
    this.setOrigin(0.5, 0.75);

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  override name = ObjectNames.GoblinPot;

  private _potState: GoblinPotState = "empty";

  public get potState(): GoblinPotState {
    return this._potState;
  }

  public set potState(state: GoblinPotState) {
    this.setPotState(state);
  }

  public setPotState(state: GoblinPotState): void {
    this._potState = state;
    this.setFrame(GOBLIN_POT_FRAMES[state]);
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
