import Phaser from "phaser";
import { resolveTimeLimitMinutes } from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";

export type MatchTimerSeverity = "normal" | "warning" | "critical";

export interface MatchTimerViewModel {
  readonly visible: boolean;
  readonly text: string;
  readonly remainingSeconds: number;
  readonly severity: MatchTimerSeverity;
}

const SIMULATION_TICKS_PER_SECOND = 20;
const WARNING_THRESHOLD_SECONDS = 5 * 60;
const CRITICAL_THRESHOLD_SECONDS = 60;

/**
 * Pure deterministic projection of remaining match time from simulation ticks.
 * Hidden when no time limit is configured (Unlimited).
 */
export function resolveMatchTimerViewModel(
  maximumTimeLimitInMinutes: number | undefined | null,
  currentTick: number,
  isCampaign: boolean
): MatchTimerViewModel {
  if (isCampaign) {
    return { visible: false, text: "", remainingSeconds: 0, severity: "normal" };
  }
  const limitMinutes = resolveTimeLimitMinutes(maximumTimeLimitInMinutes);
  if (limitMinutes === undefined) {
    return { visible: false, text: "", remainingSeconds: 0, severity: "normal" };
  }
  const totalSeconds = limitMinutes * 60;
  const elapsedSeconds = Math.max(0, Math.floor(Math.max(0, currentTick) / SIMULATION_TICKS_PER_SECOND));
  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const text = `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  const severity: MatchTimerSeverity =
    remainingSeconds <= CRITICAL_THRESHOLD_SECONDS
      ? "critical"
      : remainingSeconds <= WARNING_THRESHOLD_SECONDS
        ? "warning"
        : "normal";

  return {
    visible: true,
    text,
    remainingSeconds,
    severity
  };
}

/**
 * Top-bar countdown label shown when a match has a configured time limit.
 */
export default class MatchTimerLabel extends Phaser.GameObjects.Container {
  private readonly background: Phaser.GameObjects.Graphics;
  private readonly timerText: Phaser.GameObjects.Text;
  private probableWaffleScene?: ProbableWaffleScene;
  private readonly refreshIntervalMs = 200;
  private accumulatorMs = 0;
  private lastText = "";
  private lastSeverity: MatchTimerSeverity = "normal";
  private suppressed = false;

  constructor(scene: Phaser.Scene, x = 0, y = 0) {
    super(scene, x, y);

    this.background = scene.add.graphics();
    this.timerText = scene.add.text(0, 0, "", {
      color: "#f5ecd9",
      fontFamily: "disposabledroid",
      fontSize: "20px",
      stroke: "#000000ff",
      strokeThickness: 3,
      resolution: 10
    });
    this.timerText.setOrigin(0.5, 0.5);

    this.add([this.background, this.timerText]);
    this.visible = false;

    this.scene.events.on(Phaser.Scenes.Events.UPDATE, this.handleSceneUpdate, this);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  initializeWithParentScene(probableWaffleScene: ProbableWaffleScene): void {
    this.probableWaffleScene = probableWaffleScene;
    this.refresh(true);
  }

  setSuppressed(suppressed: boolean): void {
    this.suppressed = suppressed;
    if (suppressed) {
      this.visible = false;
      return;
    }
    this.refresh(true);
  }

  private handleSceneUpdate(_time: number, delta: number): void {
    this.accumulatorMs += delta;
    if (this.accumulatorMs < this.refreshIntervalMs) return;
    this.accumulatorMs = 0;
    this.refresh();
  }

  private refresh(force = false): void {
    const parent = this.probableWaffleScene;
    if (!parent) {
      this.visible = false;
      return;
    }

    const isCampaign = Boolean(parent.baseGameData.gameInstance.gameInstanceMetadata.data.campaignContext);
    const limitMinutes = parent.baseGameData.gameInstance.gameMode?.data.tieConditions?.maximumTimeLimitInMinutes;
    const currentTick = getSceneService(parent, SimulationTickService)?.currentTick ?? 0;
    const view = resolveMatchTimerViewModel(limitMinutes, currentTick, isCampaign);

    this.visible = !this.suppressed && view.visible;
    if (!view.visible) {
      this.lastText = "";
      return;
    }

    if (!force && this.lastText === view.text && this.lastSeverity === view.severity) {
      return;
    }

    this.timerText.setText(view.text);
    const textColor = view.severity === "critical" ? "#ff6b6b" : view.severity === "warning" ? "#ffd166" : "#f5ecd9";
    const borderColor = view.severity === "critical" ? 0xff6b6b : view.severity === "warning" ? 0xffd166 : 0x6f5534;
    this.timerText.setColor(textColor);

    const padX = 14;
    const padY = 6;
    const width = Math.max(76, Math.ceil(this.timerText.width) + padX * 2);
    const height = Math.max(30, Math.ceil(this.timerText.height) + padY * 2);

    this.background.clear();
    this.background.fillStyle(0x101317, 0.86);
    this.background.lineStyle(1.5, borderColor, 0.9);
    this.background.fillRoundedRect(-width / 2, -height / 2, width, height, 6);
    this.background.strokeRoundedRect(-width / 2, -height / 2, width, height, 6);

    this.lastText = view.text;
    this.lastSeverity = view.severity;
  }

  override destroy(fromScene?: boolean): void {
    this.scene?.events.off(Phaser.Scenes.Events.UPDATE, this.handleSceneUpdate, this);
    super.destroy(fromScene);
  }
}
