import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { Subscription } from "rxjs";
import type {
  CampaignObjectiveProjection,
  CampaignObjectiveProjectionItem
} from "@fuzzy-waddle/probable-waffle-campaign";
import type { CampaignMissionRuntimeState } from "@fuzzy-waddle/probable-waffle-protocol";
import { environment } from "@fuzzy-waddle/environments/environment";
import type { CampaignMissionDirector } from "../../../campaign/campaign-mission-director";
import type { CampaignObjectiveNotification } from "../../../campaign/objectives/campaign-objective-projection-store";
import CampaignQuestLog from "./CampaignQuestLog";
/* END-USER-IMPORTS */

export default class CampaignObjectivesHud extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 920, y ?? 70);

    // trackerBackground
    const trackerBackground = scene.add.rectangle(0, 0, 340, 220, 0x18130f, 0.88);
    trackerBackground.setOrigin(0, 0);
    trackerBackground.isFilled = true;
    this.add(trackerBackground);

    // trackerTitle
    const trackerTitle = scene.add.text(12, 10, "", {});
    trackerTitle.text = "Objectives";
    trackerTitle.setStyle({
      color: "#f1d6a4",
      fontFamily: "disposabledroid",
      fontSize: "22px",
      stroke: "#000000",
      strokeThickness: 2,
      resolution: 10
    });
    this.add(trackerTitle);

    // logButton
    const logButton = scene.add.text(226, 13, "", {});
    logButton.text = "[ Mission log ]";
    logButton.setStyle({ color: "#e6c27a", fontFamily: "disposabledroid", fontSize: "16px", resolution: 10 });
    this.add(logButton);

    // trackerBody
    const trackerBody = scene.add.text(12, 44, "", {});
    trackerBody.setStyle({
      color: "#ffffff",
      fontFamily: "disposabledroid",
      fontSize: "17px",
      lineSpacing: 3,
      resolution: 10
    });
    trackerBody.setWordWrapWidth(316);
    this.add(trackerBody);

    // encounterDiagnosticsText
    const encounterDiagnosticsText = scene.add.text(12, 0, "", {});
    encounterDiagnosticsText.setStyle({
      color: "#82d9ff",
      fontFamily: "monospace",
      fontSize: "12px",
      lineSpacing: 2,
      resolution: 4
    });
    encounterDiagnosticsText.setWordWrapWidth(316);
    this.add(encounterDiagnosticsText);

    // notificationText
    const notificationText = scene.add.text(0, 0, "", {});
    notificationText.setOrigin(0.5, 0);
    notificationText.setStyle({
      backgroundColor: "#18130fee",
      color: "#f6dfad",
      fontFamily: "disposabledroid",
      fontSize: "24px",
      padding: { x: 18, y: 10 },
      align: "center",
      stroke: "#000000",
      strokeThickness: 2,
      resolution: 10
    });
    notificationText.setWordWrapWidth(520);
    this.add(notificationText);

    this.trackerBackground = trackerBackground;
    this.trackerTitle = trackerTitle;
    this.logButton = logButton;
    this.trackerBody = trackerBody;
    this.encounterDiagnosticsText = encounterDiagnosticsText;
    this.notificationText = notificationText;

    /* START-USER-CTR-CODE */
    this.setDepth(9000);
    this.setVisible(false);
    this.notificationText.setVisible(false);
    this.logButton.setInteractive({ useHandCursor: true });
    this.trackerBody.setInteractive({ useHandCursor: true });
    this.logButton.on(Phaser.Input.Events.POINTER_UP, this.toggleQuestLog, this);
    this.trackerBody.on(Phaser.Input.Events.POINTER_UP, this.focusFirstTrackedObjective, this);
    this.questLog = new CampaignQuestLog(scene);
    scene.add.existing(this.questLog);
    // Keep dialogue subtitles from covering the journal controls during gameplay.
    this.questLog.setDepth(10001);
    scene.scale.on("resize", this.handleResize, this);
    /* END-USER-CTR-CODE */
  }

  private trackerBackground: Phaser.GameObjects.Rectangle;
  private trackerTitle: Phaser.GameObjects.Text;
  private logButton: Phaser.GameObjects.Text;
  private trackerBody: Phaser.GameObjects.Text;
  private encounterDiagnosticsText: Phaser.GameObjects.Text;
  private notificationText: Phaser.GameObjects.Text;

  /* START-USER-CODE */
  private readonly subscriptions = new Subscription();
  private readonly pendingNotifications: CampaignObjectiveNotification[] = [];
  private notificationTimer?: Phaser.Time.TimerEvent;
  private director?: CampaignMissionDirector;
  private currentProjection?: CampaignObjectiveProjection;
  private readonly questLog: CampaignQuestLog;

  setup(director: CampaignMissionDirector): void {
    this.director = director;
    this.setVisible(true);
    this.handleResize({ width: this.scene.scale.width, height: this.scene.scale.height });
    this.subscriptions.add(director.objectiveProjection.projection$.subscribe((projection) => this.render(projection)));
    this.subscriptions.add(director.effects$.subscribe(() => this.renderEncounterDiagnostics(director.snapshot())));
    this.renderEncounterDiagnostics(director.snapshot());
    this.subscriptions.add(
      director.objectiveProjection.notifications$.subscribe((notification) => {
        this.pendingNotifications.push(notification);
        this.showNextNotification();
      })
    );
  }

  setPresentationVisible(visible: boolean): void {
    this.setVisible(visible);
    if (!visible) this.questLog.hide();
  }

  private render(projection: CampaignObjectiveProjection): void {
    this.currentProjection = projection;
    this.trackerBody.setText(projection.tracker.flatMap(formatTrackerObjective));
    this.updateTrackerHeight();
    this.questLog.setProjection(projection);
  }

  private renderEncounterDiagnostics(state: CampaignMissionRuntimeState): void {
    const lines = formatCampaignEncounterDiagnostics(state);
    this.encounterDiagnosticsText
      .setText(lines)
      .setPosition(12, this.trackerBody.y + this.trackerBody.height + 8)
      .setVisible(!environment.production && lines.length > 0);
    this.updateTrackerHeight();
  }

  private updateTrackerHeight(): void {
    const diagnosticsHeight = this.encounterDiagnosticsText.visible ? this.encounterDiagnosticsText.height + 8 : 0;
    this.trackerBackground.height = Math.max(84, this.trackerBody.height + diagnosticsHeight + 58);
  }

  private showNextNotification(): void {
    if (this.notificationTimer || this.pendingNotifications.length === 0) return;
    const notification = this.pendingNotifications.shift()!;
    this.notificationText.setText(notification.text).setVisible(true);
    // Intentional wall-clock timer: mission notification duration is presentation-only.
    this.notificationTimer = this.scene.time.delayedCall(3200, () => {
      this.notificationTimer = undefined;
      this.notificationText.setVisible(false);
      this.showNextNotification();
    });
  }

  private toggleQuestLog(): void {
    if (this.questLog.visible) this.questLog.hide();
    else this.questLog.show();
  }

  private focusFirstTrackedObjective(): void {
    const objective = this.currentProjection?.tracker.find((candidate) => candidate.focus);
    if (objective) this.director?.focusObjective(objective.id);
  }

  private handleResize(gameSize: { width: number; height: number }): void {
    this.x = Math.max(8, gameSize.width - 356);
    this.y = 72;
    this.questLog.resize(gameSize.width, gameSize.height);
    this.notificationText.x = gameSize.width / 2 - this.x;
    this.notificationText.y = 8 - this.y;
    this.notificationText.setWordWrapWidth(Math.min(520, gameSize.width - 32));
    const scale = gameSize.width < 900 ? 0.78 : 1;
    this.trackerBackground.setScale(scale);
    this.trackerTitle.setScale(scale);
    this.logButton.setScale(scale);
    this.trackerBody.setScale(scale);
    this.encounterDiagnosticsText.setScale(scale);
  }

  override destroy(fromScene?: boolean): void {
    this.subscriptions.unsubscribe();
    this.notificationTimer?.destroy();
    this.scene.scale.off("resize", this.handleResize, this);
    this.logButton.off(Phaser.Input.Events.POINTER_UP, this.toggleQuestLog, this);
    this.trackerBody.off(Phaser.Input.Events.POINTER_UP, this.focusFirstTrackedObjective, this);
    this.questLog.destroy();
    super.destroy(fromScene);
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

function formatTrackerObjective(objective: CampaignObjectiveProjectionItem): string[] {
  const lines = [`• ${objective.title} — ${objective.statusText}`];
  for (const item of objective.checklist) {
    lines.push(
      `  ${item.status === "completed" ? "✓" : "○"} ${item.text}${item.progressText ? ` (${item.progressText})` : ""}`
    );
    if (item.inputPrompt) lines.push(`    ${item.inputPrompt.text}`);
  }
  return lines;
}

export function formatCampaignEncounterDiagnostics(state: CampaignMissionRuntimeState): string[] {
  const entries = Object.entries(state.encounters);
  if (entries.length === 0) return [];
  const lines = ["ENCOUNTERS"];
  for (const [id, encounter] of entries) {
    const timing = encounter.nextEligibleTick === undefined ? "" : ` next=${encounter.nextEligibleTick}`;
    const failure = encounter.failureReason ? ` failure=${encounter.failureReason}` : "";
    lines.push(
      `${id}: ${encounter.status} wave=${encounter.waveIndex} living=${encounter.livingSpawnedActorIds.length} cursor=${encounter.spawnCursor} blocked=${encounter.blockedAttempts}${timing}${failure}`
    );
  }
  return lines;
}

// You can write more code here
