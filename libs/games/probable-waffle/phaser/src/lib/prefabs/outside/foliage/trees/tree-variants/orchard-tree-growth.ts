import type Phaser from "phaser";
import { getActorComponent } from "../../../../../data/actor-component";
import { onObjectReady } from "../../../../../data/game-object-helper";
import { TendableComponent, type TendablePhase } from "../../../../../entity/components/tendable/tendable-component";

/** Restores the current frame at spawn and follows simulation-driven growth thereafter. */
export function bindOrchardTreeGrowth(
  tree: Phaser.GameObjects.Sprite,
  frames: readonly [string, string, string, string, string]
): void {
  const baseTextureKey = tree.texture.key;
  tree.setInteractive();
  onObjectReady(tree, () => {
    const growth = getActorComponent(tree, TendableComponent);
    if (!growth) return;
    const showPhase = (phase: TendablePhase) => {
      if (tree.texture.key !== baseTextureKey) {
        tree.setTexture(baseTextureKey, frames[phase]);
      } else {
        tree.setFrame(frames[phase]);
      }
    };
    showPhase(growth.phase);
    growth.phaseChanged.subscribe(showPhase);
  }, tree);
}
