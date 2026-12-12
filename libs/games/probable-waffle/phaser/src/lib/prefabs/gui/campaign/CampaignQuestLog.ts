import Phaser from "phaser";
import type {
  CampaignObjectiveProjection,
  CampaignObjectiveProjectionItem,
  CampaignQuestLogObjectiveEntry,
  CampaignQuestLogPresentationKey,
  CampaignQuestLogSection
} from "@fuzzy-waddle/probable-waffle-campaign";

const panelWidth = 760;
const panelHeight = 550;
const contentTop = -194;
const contentBottom = 195;
const paginationY = 170;
const pagedContentBottom = paginationY - 6;
const listX = -342;
const listWidth = 300;
const detailX = 0;
const detailWidth = 338;

const colors = {
  panel: 0x202739,
  inset: 0x151b29,
  border: 0x49546c,
  row: 0x252f43,
  selected: 0x40382e,
  gold: 0xe9c575,
  paper: "#f6e8cd",
  muted: "#babdcc",
  goldText: "#e9c575"
};

const textStyle = { fontFamily: "disposabledroid", resolution: 2, color: colors.paper };

export default class CampaignQuestLog extends Phaser.GameObjects.Container {
  private readonly overlay: Phaser.GameObjects.Rectangle;
  private readonly rows: Phaser.GameObjects.Container;
  private readonly detailTitle: Phaser.GameObjects.Text;
  private readonly detailStatus: Phaser.GameObjects.Text;
  private readonly detailBody: Phaser.GameObjects.Text;
  private readonly listPrevious: Phaser.GameObjects.Text;
  private readonly listNext: Phaser.GameObjects.Text;
  private readonly detailPrevious: Phaser.GameObjects.Text;
  private readonly detailNext: Phaser.GameObjects.Text;
  private sections: readonly CampaignQuestLogSection[] = [];
  private renderedSections?: string;
  private selectedKey?: CampaignQuestLogPresentationKey;
  private listStart = 0;
  private listEnd = 0;
  private readonly listHistory: number[] = [];
  private detailPage = 0;

  constructor(scene: Phaser.Scene) {
    super(scene);
    this.setVisible(false);

    this.overlay = this.addRectangle(0, 0, 1280, 720, 0x000000, 0.62).setInteractive();
    this.overlay.on(Phaser.Input.Events.POINTER_UP, this.hide, this);
    this.addRectangle(0, 0, panelWidth, panelHeight, colors.panel).setStrokeStyle(2, colors.border).setInteractive();
    this.addText(0, -250, "MISSION LOG", 30, colors.goldText).setOrigin(0.5, 0);
    this.addRectangle(0, -211, 708, 2, colors.border);
    this.addRectangle(-192, 11, 324, 420, colors.inset).setStrokeStyle(1, colors.border);
    this.addRectangle(169, 11, 370, 420, colors.inset).setStrokeStyle(1, colors.border);
    this.rows = scene.add.container();
    this.add(this.rows);
    this.detailTitle = this.addText(detailX, contentTop, "", 25, colors.goldText).setWordWrapWidth(detailWidth, true);
    this.detailStatus = this.addText(detailX, 0, "", 17, colors.muted);
    this.detailBody = this.addText(detailX, 0, "", 20).setWordWrapWidth(detailWidth, true).setLineSpacing(4);

    this.listPrevious = this.addPageButton(listX, paginationY, "Previous", () => {
      this.listStart = this.listHistory.pop() ?? 0;
      this.renderList();
    });
    this.listNext = this.addPageButton(listX + listWidth, paginationY, "Next", () => {
      this.listHistory.push(this.listStart);
      this.listStart = this.listEnd;
      this.renderList();
    }).setOrigin(1, 0);
    this.detailPrevious = this.addPageButton(detailX, paginationY, "Previous", () => {
      this.detailPage--;
      this.renderDetail();
    });
    this.detailNext = this.addPageButton(detailX + detailWidth, paginationY, "Next", () => {
      this.detailPage++;
      this.renderDetail();
    }).setOrigin(1, 0);

    const close = this.addRectangle(0, 247, 126, 36, colors.gold).setInteractive({ useHandCursor: true });
    close.on(Phaser.Input.Events.POINTER_OVER, () => close.setFillStyle(0xffdf96));
    close.on(Phaser.Input.Events.POINTER_OUT, () => close.setFillStyle(colors.gold));
    close.on(Phaser.Input.Events.POINTER_UP, this.hide, this);
    this.addText(0, 247, "Done", 21, "#202739").setOrigin(0.5);
    const keyboard = scene.input.keyboard;
    keyboard?.on("keydown-ESC", this.hide, this);
    this.once(Phaser.GameObjects.Events.DESTROY, () => keyboard?.off("keydown-ESC", this.hide, this));
  }

  setProjection(projection: CampaignObjectiveProjection): void {
    this.sections = projection.questLog;
    if (this.visible) this.renderProjection();
  }

  show(): void {
    this.setVisible(true);
    this.renderProjection();
  }

  hide(): void {
    this.setVisible(false);
  }

  resize(width: number, height: number): void {
    this.setPosition(width / 2, height / 2);
    const scale = Math.min(1, (width - 16) / panelWidth, (height - 16) / panelHeight);
    if (scale <= 0) return;
    this.setScale(scale);
    this.overlay.setSize(width / scale, height / scale);
  }

  private renderProjection(): void {
    // The director publishes every tick. Keep active hit targets when the journal data hasn't changed.
    const snapshot = JSON.stringify(this.sections);
    if (snapshot === this.renderedSections) return;
    this.renderedSections = snapshot;
    const selected = selectQuestLogEntry(
      this.sections.flatMap((section) => section.entries),
      this.selectedKey
    );
    if (selected !== this.selectedKey) {
      this.selectedKey = selected;
      this.detailPage = 0;
    }
    this.render();
  }

  private render(): void {
    this.renderList();
    this.renderDetail();
  }

  private renderList(): void {
    this.rows.removeAll(true);
    const items = this.sections.flatMap<{ heading: string; entry?: CampaignQuestLogSection["entries"][number] }>(
      (section) =>
        section.entries.length
          ? section.entries.map((entry) => ({ heading: section.heading, entry }))
          : [{ heading: section.heading }]
    );
    if (this.listStart >= items.length) {
      this.listStart = 0;
      this.listHistory.length = 0;
    }

    let y = contentTop;
    let previousHeading: string | undefined;
    let index = this.listStart;
    for (const { heading, entry } of items.slice(this.listStart)) {
      const newSection = heading !== previousHeading;
      const title = entry?.type === "objective" ? entry.objective.title : (entry?.title ?? "No quests");
      const label = this.scene.add
        .text(listX + 12, 0, title, {
          ...textStyle,
          fontSize: "20px",
          color: entry?.type === "objective" ? colors.paper : colors.muted
        })
        .setWordWrapWidth(listWidth - 24, true);
      const status = entry?.type === "objective" ? entry.objective.statusText : "";
      const rowHeight = 16 + label.height + (status ? 19 : 0);
      const headingHeight = newSection ? (previousHeading ? 37 : 27) : 0;
      const bottom = index < items.length - 1 || this.listStart > 0 ? pagedContentBottom : contentBottom;
      if (index > this.listStart && y + headingHeight + rowHeight > bottom) {
        label.destroy();
        break;
      }
      if (newSection) {
        const headingText = this.scene.add.text(listX, y + headingHeight - 27, heading, {
          ...textStyle,
          fontSize: "19px",
          color: colors.goldText
        });
        this.rows.add(headingText);
        y += headingHeight;
      }
      if (entry) {
        const selected = entry.presentationKey === this.selectedKey;
        const row = this.scene.add
          .rectangle(listX, y, listWidth, rowHeight, selected ? colors.selected : colors.row)
          .setOrigin(0)
          .setStrokeStyle(1, selected ? colors.gold : colors.border);
        this.rows.add(row);
        if (entry.type === "objective") {
          row.setInteractive({ useHandCursor: true });
          row.on(Phaser.Input.Events.POINTER_OVER, () => row.setStrokeStyle(1, colors.gold));
          row.on(Phaser.Input.Events.POINTER_OUT, () => row.setStrokeStyle(1, selected ? colors.gold : colors.border));
          row.on(Phaser.Input.Events.POINTER_UP, () => {
            this.selectedKey = entry.presentationKey;
            this.detailPage = 0;
            this.render();
          });
          this.rows.add(
            this.scene.add.text(label.x, y + 8 + label.height, status, {
              ...textStyle,
              fontSize: "16px",
              color: colors.muted
            })
          );
        }
      }
      this.rows.add(label.setY(y + 8));
      y += rowHeight + 6;
      previousHeading = heading;
      index++;
    }
    this.listEnd = index;
    this.listPrevious.setVisible(this.listStart > 0);
    this.listNext.setVisible(this.listEnd < items.length);
  }

  private renderDetail(): void {
    const selected = this.sections
      .flatMap((section) => section.entries)
      .find(
        (entry): entry is CampaignQuestLogObjectiveEntry =>
          entry.type === "objective" && entry.presentationKey === this.selectedKey
      );
    const objective = selected?.objective;
    this.detailTitle.setText(objective?.title ?? "Quest details");
    this.detailStatus.setText(objective?.statusText ?? "").setY(this.detailTitle.y + this.detailTitle.height + 8);
    this.detailBody.setY(this.detailStatus.y + this.detailStatus.height + 19);
    const body = objective ? formatDetail(objective) : "Select a discovered quest to view its details.";
    const lines = this.detailBody.getWrappedText(body);
    this.detailBody.setText("M");
    const lineHeight = this.detailBody.height + this.detailBody.lineSpacing;
    const linesPerPage = Math.max(1, Math.floor((pagedContentBottom - this.detailBody.y) / lineHeight));
    const pageCount = Math.max(1, Math.ceil(lines.length / linesPerPage));
    this.detailPage = Phaser.Math.Clamp(this.detailPage, 0, pageCount - 1);
    const start = this.detailPage * linesPerPage;
    this.detailBody.setText(lines.slice(start, start + linesPerPage));
    this.detailPrevious.setVisible(this.detailPage > 0);
    this.detailNext.setVisible(this.detailPage + 1 < pageCount);
  }

  private addRectangle(
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    alpha = 1
  ): Phaser.GameObjects.Rectangle {
    const rectangle = this.scene.add.rectangle(x, y, width, height, color, alpha);
    this.add(rectangle);
    return rectangle;
  }

  private addText(x: number, y: number, text: string, fontSize: number, color = colors.paper): Phaser.GameObjects.Text {
    const label = this.scene.add.text(x, y, text, { ...textStyle, color, fontSize: `${fontSize}px` });
    this.add(label);
    return label;
  }

  private addPageButton(x: number, y: number, text: string, action: () => void): Phaser.GameObjects.Text {
    return this.addText(x, y, text, 17, colors.goldText)
      .setPadding(6, 4)
      .setBackgroundColor("#252f43")
      .setInteractive({ useHandCursor: true })
      .on(Phaser.Input.Events.POINTER_UP, action);
  }
}

function formatDetail(objective: CampaignObjectiveProjectionItem): string {
  const lines = objective.description ? [objective.description, ""] : [];
  for (const item of objective.checklist) {
    lines.push(
      `${item.status === "completed" ? "✓" : "○"} ${item.text}${item.progressText ? ` (${item.progressText})` : ""}`
    );
    if (item.inputPrompt) lines.push(`  ${item.inputPrompt.text}`);
  }
  return lines.join("\n");
}

/** Retains a valid local row selection, preferring active quests when the prior row disappears. */
export function selectQuestLogEntry(
  entries: CampaignQuestLogSection["entries"],
  selected?: CampaignQuestLogPresentationKey
): CampaignQuestLogPresentationKey | undefined {
  const objectives = entries.filter((entry): entry is CampaignQuestLogObjectiveEntry => entry.type === "objective");
  if (selected && objectives.some((entry) => entry.presentationKey === selected)) return selected;
  return (
    objectives.find((entry) => entry.objective.status === "active")?.presentationKey ?? objectives[0]?.presentationKey
  );
}
