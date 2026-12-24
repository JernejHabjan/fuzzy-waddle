import Phaser from "phaser";
import { getLoadingScreenLayout } from "./loading-screen-layout";
import { LoadingMapPreview } from "./loading-map-preview";
import type { LoadingScreenModel } from "./loading-screen-model";

/**
 * Renders the campaign loading screen with mission title, chapter metadata,
 * map preview, briefing text, objective summaries, and a Space-to-continue prompt.
 */
export class CampaignLoadingView {
  private readonly backgroundImage?: Phaser.GameObjects.Image;
  private readonly backdrop: Phaser.GameObjects.Graphics;
  private readonly panelGraphics: Phaser.GameObjects.Graphics;
  private readonly mapPreview: LoadingMapPreview;
  private readonly badgeText: Phaser.GameObjects.Text;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly subtitleText: Phaser.GameObjects.Text;
  private readonly mapCaptionText: Phaser.GameObjects.Text;
  private readonly briefingHeaderText: Phaser.GameObjects.Text;
  private readonly briefingBodyText: Phaser.GameObjects.Text;
  private readonly objectivesHeaderText?: Phaser.GameObjects.Text;
  private readonly objectiveTexts: Phaser.GameObjects.Text[] = [];
  private continueContainer?: Phaser.GameObjects.Container;
  private continueBg?: Phaser.GameObjects.Graphics;
  private continueText?: Phaser.GameObjects.Text;
  private continueHitZone?: Phaser.GameObjects.Zone;
  private continuePulseTween?: Phaser.Tweens.Tween;
  private lastWidth = 0;
  private lastHeight = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly model: LoadingScreenModel
  ) {
    const campaign = model.campaign;

    if (model.backgroundTextureKey && scene.textures.exists(model.backgroundTextureKey)) {
      this.backgroundImage = scene.add.image(0, 0, model.backgroundTextureKey).setOrigin(0.5, 0.5);
    }
    this.backdrop = scene.add.graphics();
    this.panelGraphics = scene.add.graphics();
    this.mapPreview = new LoadingMapPreview(scene, model, false);

    this.badgeText = scene.add.text(0, 0, model.modeBadge, {
      fontFamily: "sans-serif",
      fontSize: "13px",
      fontStyle: "bold",
      color: "#fbbf24"
    });

    this.titleText = scene.add.text(0, 0, campaign?.missionTitle ?? model.mapName, {
      fontFamily: "disposabledroid, sans-serif",
      fontSize: "40px",
      color: "#f8fafc"
    });

    const subtitleParts = [campaign?.chapterTitle, campaign?.environment, campaign?.factionLabel].filter(Boolean);
    this.subtitleText = scene.add.text(0, 0, subtitleParts.join("  •  ") || model.mapName, {
      fontFamily: "sans-serif",
      fontSize: "16px",
      color: "#94a3b8"
    });

    this.mapCaptionText = scene.add.text(0, 0, model.mapName, {
      fontFamily: "sans-serif",
      fontSize: "14px",
      color: "#cbd5e1"
    });

    this.briefingHeaderText = scene.add.text(0, 0, "MISSION BRIEFING", {
      fontFamily: "sans-serif",
      fontSize: "14px",
      fontStyle: "bold",
      color: "#fbbf24"
    });

    this.briefingBodyText = scene.add.text(0, 0, campaign?.briefing || model.mapDescription || "Prepare for battle.", {
      fontFamily: "sans-serif",
      fontSize: "18px",
      color: "#e2e8f0",
      lineSpacing: 6
    });

    const objectives = campaign?.objectiveSummaries ?? [];
    if (objectives.length > 0) {
      this.objectivesHeaderText = scene.add.text(0, 0, "OBJECTIVES", {
        fontFamily: "sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#38bdf8"
      });
      for (const objective of objectives) {
        const text = scene.add.text(0, 0, `•  ${objective}`, {
          fontFamily: "sans-serif",
          fontSize: "15px",
          color: "#cbd5e1",
          lineSpacing: 4
        });
        this.objectiveTexts.push(text);
      }
    }
  }

  /** Shows the interactive "Press Space to Continue" prompt once mission assets finish loading. */
  showContinuePrompt(onContinue: () => void): void {
    if (this.continueContainer) {
      return;
    }

    const container = this.scene.add.container(0, 0);
    const bg = this.scene.add.graphics();
    const label = this.scene.add
      .text(0, 0, "PRESS SPACE TO CONTINUE", {
        fontFamily: "disposabledroid, sans-serif",
        fontSize: "24px",
        color: "#fef3c7"
      })
      .setOrigin(0.5, 0.5);
    const hitZone = this.scene.add.zone(0, 0, 360, 50).setInteractive({ useHandCursor: true });
    hitZone.once(Phaser.Input.Events.POINTER_DOWN, onContinue);

    container.add([bg, label, hitZone]);
    this.continueContainer = container;
    this.continueBg = bg;
    this.continueText = label;
    this.continueHitZone = hitZone;

    this.continuePulseTween = this.scene.tweens.add({
      targets: label,
      alpha: { from: 1, to: 0.55 },
      duration: 850,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut"
    });

    if (this.lastWidth > 0 && this.lastHeight > 0) {
      this.layoutContinuePrompt(this.lastWidth, this.lastHeight);
    }
  }

  /** Updates positions and wrapping for the current viewport size. */
  layout(width: number, height: number): void {
    this.lastWidth = width;
    this.lastHeight = height;

    this.backdrop.clear();
    if (this.backgroundImage) {
      const scale = Math.max(
        width / Math.max(1, this.backgroundImage.width),
        height / Math.max(1, this.backgroundImage.height)
      );
      this.backgroundImage.setPosition(width / 2, height / 2).setScale(scale);
      this.backdrop.fillGradientStyle(0x090d16, 0x090d16, 0x0b1220, 0x0b1220, 0.58, 0.58, 0.76, 0.76);
    } else {
      this.backdrop.fillGradientStyle(0x090d16, 0x090d16, 0x131c2e, 0x131c2e, 1);
    }
    this.backdrop.fillRect(0, 0, width, height);

    const header = getLoadingScreenLayout(width, height, 0, 0.42);
    const headerY = header.compact ? 12 : Math.max(24, Math.round(height * 0.06));

    this.badgeText.setPosition(header.mapX, headerY);
    this.titleText
      .setFontSize(header.compact ? 28 : 40)
      .setWordWrapWidth(Math.max(1, header.contentWidth - (header.compact ? 0 : 132)), true)
      .setPosition(header.mapX, headerY + 20);
    this.subtitleText
      .setFontSize(header.compact ? 13 : 16)
      .setWordWrapWidth(header.contentWidth, true)
      .setPosition(header.mapX, this.titleText.y + this.titleText.height + 6);

    const bodyTop = this.subtitleText.y + this.subtitleText.height + (header.compact ? 10 : 16);
    const layout = getLoadingScreenLayout(width, height, bodyTop, 0.42);
    const { panelX, panelWidth } = layout;
    // On short portrait screens, preserve room for the briefing and continue button.
    const showMap = !layout.stacked || layout.panelHeight >= 130;
    const panelY = showMap ? layout.panelY : bodyTop;
    const panelHeight = layout.panelHeight + (layout.panelY - panelY);

    this.panelGraphics.clear();
    // Briefing panel background
    this.panelGraphics.fillStyle(0x111827, 0.88);
    this.panelGraphics.fillRoundedRect(panelX, panelY, panelWidth, panelHeight, 10);
    this.panelGraphics.lineStyle(1.5, 0x334155, 0.9);
    this.panelGraphics.strokeRoundedRect(panelX, panelY, panelWidth, panelHeight, 10);
    // Gold accent top border on briefing panel
    this.panelGraphics.fillStyle(0xfbbf24, 0.85);
    this.panelGraphics.fillRect(panelX + 16, panelY, 96, 3);

    const mapHeight = layout.compact ? layout.mapHeight : Math.max(0, panelHeight - 24);
    this.mapPreview.setVisible(showMap);
    if (showMap) this.mapPreview.layout(layout.mapX, bodyTop, layout.mapWidth, mapHeight);
    this.mapCaptionText.setVisible(!layout.compact);
    this.mapCaptionText.setPosition(layout.mapX + 4, bodyTop + mapHeight + 8);

    const pad = layout.compact ? 10 : 22;
    const textWrapWidth = Math.max(1, panelWidth - pad * 2);
    this.briefingHeaderText.setPosition(panelX + pad, panelY + pad);
    const briefingTop = panelY + pad + (layout.compact ? 20 : 26);
    const panelBottom = panelY + panelHeight - pad;
    const briefingFontSize = layout.compact ? 14 : 18;
    this.briefingBodyText
      .setFontSize(briefingFontSize)
      .setMaxLines(0)
      .setWordWrapWidth(textWrapWidth, true)
      .setPosition(panelX + pad, briefingTop);
    if (this.briefingBodyText.height > panelBottom - briefingTop) {
      this.briefingBodyText.setMaxLines(Math.max(1, Math.floor((panelBottom - briefingTop) / (briefingFontSize + 6))));
    }
    this.briefingBodyText.setVisible(briefingTop + this.briefingBodyText.height <= panelBottom);

    let cursorY = briefingTop + this.briefingBodyText.height + (layout.compact ? 8 : 24);
    if (this.objectivesHeaderText) {
      const showObjectives = cursorY + 20 <= panelBottom;
      this.objectivesHeaderText.setVisible(showObjectives);
      if (showObjectives) {
        this.objectivesHeaderText.setPosition(panelX + pad, cursorY);
        cursorY += 24;
      }
      for (const objectiveText of this.objectiveTexts) {
        objectiveText.setWordWrapWidth(textWrapWidth, true);
        if (showObjectives && cursorY + objectiveText.height <= panelBottom) {
          objectiveText.setVisible(true);
          objectiveText.setPosition(panelX + pad, cursorY);
          cursorY += objectiveText.height + 8;
        } else {
          objectiveText.setVisible(false);
        }
      }
    }

    this.layoutContinuePrompt(width, height);
  }

  private layoutContinuePrompt(width: number, height: number): void {
    if (!this.continueContainer || !this.continueBg || !this.continueHitZone) {
      return;
    }

    const buttonWidth = Math.max(1, Math.min(380, width - 24));
    const compact = width < 760 || height < 460;
    const buttonHeight = 48;
    const centerX = Math.round(width / 2);
    const centerY = Math.round(height - 54);

    this.continueContainer.setPosition(centerX, centerY);
    this.continueText?.setText(compact ? "CONTINUE" : "PRESS SPACE TO CONTINUE");
    this.continueBg.clear();
    this.continueBg.fillStyle(0x1e293b, 0.95);
    this.continueBg.fillRoundedRect(-buttonWidth / 2, -buttonHeight / 2, buttonWidth, buttonHeight, 8);
    this.continueBg.lineStyle(2, 0xfbbf24, 0.95);
    this.continueBg.strokeRoundedRect(-buttonWidth / 2, -buttonHeight / 2, buttonWidth, buttonHeight, 8);
    this.continueHitZone.setSize(buttonWidth, buttonHeight);
    const hitArea = this.continueHitZone.input?.hitArea;
    if (hitArea instanceof Phaser.Geom.Rectangle) {
      hitArea.setSize(buttonWidth, buttonHeight);
    }
  }

  /** Disposes all display objects and tweens owned by this view. */
  destroy(): void {
    this.continuePulseTween?.stop();
    this.continuePulseTween = undefined;
    this.continueContainer?.destroy(true);
    this.mapPreview.destroy();
    this.backgroundImage?.destroy();
    this.backdrop.destroy();
    this.panelGraphics.destroy();
    this.badgeText.destroy();
    this.titleText.destroy();
    this.subtitleText.destroy();
    this.mapCaptionText.destroy();
    this.briefingHeaderText.destroy();
    this.briefingBodyText.destroy();
    this.objectivesHeaderText?.destroy();
    this.objectiveTexts.forEach((text) => text.destroy());
  }
}
