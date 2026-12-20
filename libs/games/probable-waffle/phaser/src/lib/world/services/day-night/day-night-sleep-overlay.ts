import Phaser from "phaser";
import { getGameObjectBoundsRaw, getGameObjectDepth, getGameObjectVisibility } from "../../../data/game-object-helper";
import { markGameObjectIgnoreSceneLighting } from "../lighting/lighting-game-object-meta";

type OverlayEntry = {
  text: Phaser.GameObjects.Text;
  onDestroy: () => void;
};

/**
 * Presentation-only floating "Zzz" indicator above sleeping neutral mobs and diurnal wildlife.
 * Keeps lighting disabled on the text so indicators stay readable at night and tears down on actor/scene destroy.
 */
export class DayNightSleepOverlay {
  private readonly entries = new Map<Phaser.GameObjects.GameObject, OverlayEntry>();

  constructor(private readonly scene: Phaser.Scene) {}

  syncSleepingActors(sleepingActors: ReadonlySet<Phaser.GameObjects.GameObject>): void {
    for (const actor of Array.from(this.entries.keys())) {
      if (!sleepingActors.has(actor) || !actor.active) {
        this.removeActor(actor);
      }
    }

    for (const actor of sleepingActors) {
      if (!actor.active || actor.scene !== this.scene) continue;
      let entry = this.entries.get(actor);
      if (!entry) {
        entry = this.createEntry(actor);
        this.entries.set(actor, entry);
      }
      this.positionEntry(actor, entry.text);
    }
  }

  removeActor(actor: Phaser.GameObjects.GameObject): void {
    const entry = this.entries.get(actor);
    if (!entry) return;
    actor.off(Phaser.GameObjects.Events.DESTROY, entry.onDestroy);
    entry.text.destroy();
    this.entries.delete(actor);
  }

  destroy(): void {
    for (const actor of Array.from(this.entries.keys())) {
      this.removeActor(actor);
    }
  }

  private createEntry(actor: Phaser.GameObjects.GameObject): OverlayEntry {
    const text = this.scene.add.text(0, 0, "Zzz", {
      color: "#d9e8ff",
      fontFamily: "disposabledroid",
      fontSize: "14px",
      stroke: "#0c1424",
      strokeThickness: 3,
      resolution: 4
    });
    text.setOrigin(0.5, 1);
    markGameObjectIgnoreSceneLighting(text);
    const onDestroy = () => this.removeActor(actor);
    actor.once(Phaser.GameObjects.Events.DESTROY, onDestroy);
    return { text, onDestroy };
  }

  private positionEntry(actor: Phaser.GameObjects.GameObject, text: Phaser.GameObjects.Text): void {
    const visibility = getGameObjectVisibility(actor);
    const isVisible = visibility ? visibility.visible : true;
    text.setVisible(isVisible);
    if (!isVisible) return;

    const bounds = getGameObjectBoundsRaw(actor);
    if (bounds) {
      text.setPosition(bounds.centerX, bounds.top - 4);
    }
    text.setDepth((getGameObjectDepth(actor) ?? 0) + 50);
  }
}
