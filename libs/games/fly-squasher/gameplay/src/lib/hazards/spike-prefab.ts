import Phaser from "phaser";
import { Subject } from "rxjs";
import { SPIKE_CONSTANTS } from "./spike-config";
import { type SpikePhase, type SpikeState } from "./spike-state";

// TODO(#951): Replace synthesized placeholder spike sprites (`hazards/spike-warning`,
// `hazards/spike-active`) with final human-authored pixel art.
const SPIKE_ATLAS_KEY = "fly-squasher-spritesheet";
const SPIKE_WARNING_FRAME = "hazards/spike-warning";
const SPIKE_ACTIVE_FRAME = "hazards/spike-active";

export class SpikePrefab extends Phaser.GameObjects.Container {
  readonly onHit = new Subject<number>();

  private readonly warningSprite: Phaser.GameObjects.Image;
  private readonly activeSprite: Phaser.GameObjects.Image;
  private readonly telegraphRing: Phaser.GameObjects.Graphics;
  private currentPhase?: SpikePhase;

  constructor(
    scene: Phaser.Scene,
    readonly spikeId: number,
    initialState: SpikeState
  ) {
    super(scene, initialState.x, initialState.y);

    this.setDepth(SPIKE_CONSTANTS.spikeDepth);

    this.telegraphRing = scene.add.graphics();
    this.add(this.telegraphRing);

    this.warningSprite = scene.add.image(0, 0, SPIKE_ATLAS_KEY, SPIKE_WARNING_FRAME);
    this.warningSprite.setOrigin(0.5, 0.5);
    this.add(this.warningSprite);

    this.activeSprite = scene.add.image(0, 0, SPIKE_ATLAS_KEY, SPIKE_ACTIVE_FRAME);
    this.activeSprite.setOrigin(0.5, 0.5);
    this.activeSprite.setVisible(false);
    this.add(this.activeSprite);

    const targetDiameter = initialState.radius * 2;
    const baseSize = Math.max(this.warningSprite.width || 64, this.warningSprite.height || 64);
    const spriteScale = targetDiameter / baseSize;
    this.warningSprite.setScale(spriteScale);
    this.activeSprite.setScale(spriteScale);

    this.on("pointerdown", () => {
      if (this.currentPhase === "active") {
        this.onHit.next(this.spikeId);
      }
    });

    this.syncState(initialState);
  }

  syncState(state: SpikeState): void {
    this.setPosition(state.x, state.y);

    if (this.currentPhase !== state.phase) {
      this.enterPhase(state);
    }

    if (state.phase === "telegraph") {
      const progress = Math.min(1, state.elapsedMs / Math.max(1, state.telegraphDurationMs));
      const pulse = 1 + Math.sin(progress * Math.PI * 6) * 0.08;
      this.warningSprite.setScale(((state.radius * 2) / 64) * pulse);
      this.drawTelegraphArc(state.radius, progress);
    } else if (state.phase === "retracting") {
      const progress = Math.min(1, state.elapsedMs / Math.max(1, state.retractDurationMs));
      const baseScale = (state.radius * 2) / 64;
      this.activeSprite.setScale(baseScale, Math.max(0.15, baseScale * (1 - progress * 0.85)));
      this.activeSprite.setAlpha(Math.max(0.2, 1 - progress * 0.8));
    }
  }

  private enterPhase(state: SpikeState): void {
    this.currentPhase = state.phase;
    this.telegraphRing.clear();

    if (state.phase === "telegraph") {
      this.warningSprite.setVisible(true);
      this.activeSprite.setVisible(false);
      this.disableInteractive();
      return;
    }

    if (state.phase === "active") {
      this.warningSprite.setVisible(false);
      this.activeSprite.setVisible(true);
      const baseScale = (state.radius * 2) / 64;
      this.activeSprite.setScale(baseScale);
      this.activeSprite.setAlpha(1);
      this.setInteractive(new Phaser.Geom.Circle(0, 0, state.radius), Phaser.Geom.Circle.Contains);
      return;
    }

    // retracting: immediately non-lethal
    this.warningSprite.setVisible(false);
    this.activeSprite.setVisible(true);
    this.disableInteractive();
  }

  private drawTelegraphArc(radius: number, progress: number): void {
    this.telegraphRing.clear();
    this.telegraphRing.lineStyle(3, 0xf59e0b, 0.45);
    this.telegraphRing.strokeCircle(0, 0, radius + 4);

    this.telegraphRing.lineStyle(3, 0xef4444, 0.95);
    this.telegraphRing.beginPath();
    this.telegraphRing.arc(0, 0, radius + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress, false);
    this.telegraphRing.strokePath();
  }

  override destroy(fromScene?: boolean): void {
    this.removeAllListeners();
    this.onHit.complete();
    super.destroy(fromScene);
  }
}
