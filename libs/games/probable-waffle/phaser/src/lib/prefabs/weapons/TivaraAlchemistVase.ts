import Phaser from "phaser";

// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
/* END-USER-IMPORTS */

export const ALCHEMIST_VASE_TEXTURE_KEY = "factions";
export const ALCHEMIST_VASE_FRAMES = ["weapons/vase1.png", "weapons/vase2.png", "weapons/vase3.png"] as const;

export function pickAlchemistVaseFrame(randomValue = Math.random()): string {
  const clamped = Math.min(Math.max(randomValue, 0), 0.999999);
  const index = Math.floor(clamped * ALCHEMIST_VASE_FRAMES.length);
  return ALCHEMIST_VASE_FRAMES[index] ?? ALCHEMIST_VASE_FRAMES[0];
}

export default class TivaraAlchemistVase extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 8, y ?? 8, texture || ALCHEMIST_VASE_TEXTURE_KEY, frame ?? ALCHEMIST_VASE_FRAMES[0]);

    /* START-USER-CTR-CODE */
    if (!texture && frame === undefined) {
      this.setFrame(pickAlchemistVaseFrame());
    }
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */

  // Write your code here.

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
