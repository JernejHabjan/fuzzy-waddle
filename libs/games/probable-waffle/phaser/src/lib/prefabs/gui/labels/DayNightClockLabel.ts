import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import type { ProbableWaffleDayNightPhase } from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { DayNightCycleService } from "../../../world/services/day-night/day-night-cycle.service";
import { SceneLightingService } from "../../../world/services/lighting/scene-lighting.service";
/* END-USER-IMPORTS */

export default class DayNightClockLabel extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 13, y ?? 692);

    // clockText
    const clockText = scene.add.text(0, 0, "", {});
    clockText.setOrigin(0, 1);
    clockText.setStyle({
      color: "#ffffffff",
      fontFamily: "disposabledroid",
      fontSize: "18px",
      stroke: "#000000ff",
      strokeThickness: 3,
      resolution: 10
    });
    this.add(clockText);

    this.clockText = clockText;

    /* START-USER-CTR-CODE */
    this.visible = false;
    this.phaseIcon = scene.add.graphics();
    this.add(this.phaseIcon);
    this.clockText.setPosition(22, 0);
    this.clockText.setInteractive({ useHandCursor: true });
    this.clockText.on("pointerover", this.showTooltip, this);
    this.clockText.on("pointerout", this.hideTooltip, this);
    this.scene.events.on(Phaser.Scenes.Events.UPDATE, this.handleSceneUpdate, this);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    /* END-USER-CTR-CODE */
  }

  private clockText: Phaser.GameObjects.Text;

  /* START-USER-CODE */
  private probableWaffleScene?: ProbableWaffleScene;
  private readonly refreshIntervalMs = 100;
  private accumulatorMs = 0;
  private lastText = "";
  private lastPhase?: ProbableWaffleDayNightPhase;
  private currentTooltip = "";
  private phaseIcon: Phaser.GameObjects.Graphics;
  private tooltipContainer?: Phaser.GameObjects.Container;
  private suppressed = false;

  initializeWithParentScene(probableWaffleScene: ProbableWaffleScene): void {
    this.probableWaffleScene = probableWaffleScene;
    this.refreshClock(true);
  }

  /** Keeps periodic clock updates hidden while full-HUD cinematic suppression is active. */
  setSuppressed(suppressed: boolean): void {
    this.suppressed = suppressed;
    if (suppressed) {
      this.visible = false;
      this.hideTooltip();
      return;
    }
    this.refreshClock(true);
  }

  private handleSceneUpdate(_time: number, delta: number): void {
    this.accumulatorMs += delta;
    if (this.accumulatorMs < this.refreshIntervalMs) {
      return;
    }

    this.accumulatorMs = 0;
    this.refreshClock();
  }

  /**
   * Mirrors the deterministic day/night clock state (falling back to lighting service if absent).
   */
  private refreshClock(force = false): void {
    const dayNightService = this.probableWaffleScene
      ? getSceneService(this.probableWaffleScene, DayNightCycleService)
      : undefined;
    const lightingService = this.probableWaffleScene
      ? getSceneService(this.probableWaffleScene, SceneLightingService)
      : undefined;

    const cycleClock = dayNightService?.getClockState();
    const fallbackClock = lightingService?.getDayNightClockState();
    const nextVisible = cycleClock?.enabled ?? fallbackClock?.enabled ?? false;
    const nextPhase: ProbableWaffleDayNightPhase | undefined = cycleClock?.phase;
    const nextText = nextVisible
      ? cycleClock
        ? `${cycleClock.displayText} ${cycleClock.phaseLabel}`
        : (fallbackClock?.displayText ?? "")
      : "";
    this.currentTooltip = cycleClock?.tooltip ?? "";

    this.visible = !this.suppressed && nextVisible;
    if (!nextVisible) {
      this.lastText = "";
      this.lastPhase = undefined;
      this.hideTooltip();
      return;
    }

    if (force || this.lastPhase !== nextPhase) {
      this.drawPhaseIcon(nextPhase ?? "day");
      this.lastPhase = nextPhase;
    }

    if (!force && this.lastText === nextText) {
      return;
    }

    this.clockText.setText(nextText);
    if (this.clockText.input?.hitArea instanceof Phaser.Geom.Rectangle) {
      this.clockText.input.hitArea.setSize(this.clockText.width, this.clockText.height);
    }
    this.lastText = nextText;
  }

  private drawPhaseIcon(phase: ProbableWaffleDayNightPhase): void {
    this.phaseIcon.clear();
    const cx = 8;
    const cy = -9;
    if (phase === "night") {
      this.phaseIcon.fillStyle(0xb9d4ff, 1);
      this.phaseIcon.fillCircle(cx, cy, 6);
      this.phaseIcon.fillStyle(0x162238, 1);
      this.phaseIcon.fillCircle(cx + 3, cy - 2, 5);
      return;
    }
    const color = phase === "day" ? 0xffdf6b : phase === "dawn" ? 0xffb36b : 0xff8c5a;
    this.phaseIcon.fillStyle(color, 1);
    this.phaseIcon.fillCircle(cx, cy, 6);
    this.phaseIcon.lineStyle(2, 0x162238, 1);
    this.phaseIcon.strokeCircle(cx, cy, 6);
  }

  private showTooltip(): void {
    if (!this.currentTooltip) return;
    this.hideTooltip();
    const label = this.scene.add.text(8, 6, this.currentTooltip, {
      color: "#f4f7ff",
      fontFamily: "disposabledroid",
      fontSize: "14px",
      wordWrap: { width: 320 },
      resolution: 4
    });
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x0d1524, 0.9);
    bg.lineStyle(1, 0x6f8ab7, 0.9);
    bg.fillRoundedRect(0, 0, label.width + 16, label.height + 12, 6);
    bg.strokeRoundedRect(0, 0, label.width + 16, label.height + 12, 6);
    this.tooltipContainer = this.scene.add.container(this.x, this.y - (label.height + 36) * this.scaleY, [bg, label]);
    this.tooltipContainer.setScale(this.scaleX, this.scaleY);
    this.tooltipContainer.setDepth(20_000);
  }

  private hideTooltip(): void {
    this.tooltipContainer?.destroy(true);
    this.tooltipContainer = undefined;
  }

  override destroy(fromScene?: boolean): void {
    this.clockText?.off("pointerover", this.showTooltip, this);
    this.clockText?.off("pointerout", this.hideTooltip, this);
    this.hideTooltip();
    this.scene?.events.off(Phaser.Scenes.Events.UPDATE, this.handleSceneUpdate, this);
    super.destroy(fromScene);
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
