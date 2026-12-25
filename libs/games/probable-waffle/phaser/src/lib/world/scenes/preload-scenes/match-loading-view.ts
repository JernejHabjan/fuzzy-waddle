import Phaser from "phaser";
import { FactionType } from "@fuzzy-waddle/probable-waffle-protocol";
import { getLoadingScreenLayout } from "./loading-screen-layout";
import { LoadingMapPreview } from "./loading-map-preview";
import type { LoadingPlayerCard, LoadingScreenModel } from "./loading-screen-model";

interface PlayerRowRenderNodes {
  readonly card: LoadingPlayerCard;
  readonly container: Phaser.GameObjects.Container;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly avatarImage?: Phaser.GameObjects.Image;
  readonly avatarInitials?: Phaser.GameObjects.Text;
  readonly nameText: Phaser.GameObjects.Text;
  readonly metaText: Phaser.GameObjects.Text;
  readonly factionText: Phaser.GameObjects.Text;
  readonly statusText?: Phaser.GameObjects.Text;
}

/**
 * Renders the skirmish, multiplayer, and replay loading screen with map info,
 * projected player start positions, and player cards (name, avatar, faction, color, ready state).
 */
export class MatchLoadingView {
  private readonly inputBlocker: Phaser.GameObjects.Zone;
  private readonly backgroundImage?: Phaser.GameObjects.Image;
  private readonly backdrop: Phaser.GameObjects.Graphics;
  private readonly panelGraphics: Phaser.GameObjects.Graphics;
  private readonly mapPreview: LoadingMapPreview;
  private readonly badgeText: Phaser.GameObjects.Text;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly dimensionsText: Phaser.GameObjects.Text;
  private readonly mapDescText: Phaser.GameObjects.Text;
  private readonly playersHeaderText: Phaser.GameObjects.Text;
  private readonly spectatorsText: Phaser.GameObjects.Text;
  private readonly overflowText: Phaser.GameObjects.Text;
  private readonly playerRows: PlayerRowRenderNodes[] = [];
  private readonly readyKeys = new Set<string>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly model: LoadingScreenModel
  ) {
    this.inputBlocker = scene.add.zone(0, 0, 1, 1).setOrigin(0, 0).setInteractive();
    if (model.backgroundTextureKey && scene.textures.exists(model.backgroundTextureKey)) {
      this.backgroundImage = scene.add.image(0, 0, model.backgroundTextureKey).setOrigin(0.5, 0.5);
    }
    this.backdrop = scene.add.graphics();
    this.panelGraphics = scene.add.graphics();
    this.mapPreview = new LoadingMapPreview(scene, model, true);

    this.badgeText = scene.add.text(0, 0, model.modeBadge, {
      fontFamily: "sans-serif",
      fontSize: "13px",
      fontStyle: "bold",
      color: model.isNetworkedMultiplayer ? "#38bdf8" : "#fbbf24"
    });

    this.titleText = scene.add.text(0, 0, model.mapName, {
      fontFamily: "disposabledroid, sans-serif",
      fontSize: "38px",
      color: "#f8fafc"
    });

    this.dimensionsText = scene.add.text(0, 0, model.mapDimensionsLabel, {
      fontFamily: "sans-serif",
      fontSize: "15px",
      color: "#94a3b8"
    });

    this.mapDescText = scene.add.text(0, 0, model.mapDescription, {
      fontFamily: "sans-serif",
      fontSize: "15px",
      color: "#cbd5e1",
      lineSpacing: 4
    });

    this.playersHeaderText = scene.add.text(0, 0, `PLAYERS (${model.players.length})`, {
      fontFamily: "sans-serif",
      fontSize: "13px",
      fontStyle: "bold",
      color: "#94a3b8"
    });

    const spectatorsLabel =
      model.spectators.length > 0 ? `SPECTATORS (${model.spectators.length}): ${model.spectators.join(", ")}` : "";
    this.spectatorsText = scene.add
      .text(0, 0, spectatorsLabel, {
        fontFamily: "sans-serif",
        fontSize: "12px",
        color: "#94a3b8"
      })
      .setVisible(model.spectators.length > 0);

    this.overflowText = scene.add
      .text(0, 0, "", {
        fontFamily: "sans-serif",
        fontSize: "12px",
        color: "#94a3b8"
      })
      .setVisible(false);

    for (const card of model.players) {
      this.playerRows.push(this.createPlayerRow(card));
    }
  }

  /** Marks a multiplayer participant as loaded and updates their card badge. */
  setPlayerReady(readyKey: string): void {
    this.readyKeys.add(readyKey);
    for (const row of this.playerRows) {
      if (row.card.readyKey === readyKey && row.statusText) {
        row.statusText.setText("READY");
        row.statusText.setColor("#4ade80");
      }
    }
  }

  /** Returns the number of human players marked ready so far. */
  get readyHumanCount(): number {
    return this.playerRows.filter((row) => row.card.isHuman && this.readyKeys.has(row.card.readyKey)).length;
  }

  /** Returns total expected human players in this match. */
  get totalHumanCount(): number {
    return this.playerRows.filter((row) => row.card.isHuman).length;
  }

  /** Positions panels, map preview, and player roster for the current viewport size. */
  layout(width: number, height: number): void {
    this.inputBlocker.setPosition(0, 0);
    this.inputBlocker.setSize(width, height);
    const hitArea = this.inputBlocker.input?.hitArea;
    if (hitArea instanceof Phaser.Geom.Rectangle) {
      hitArea.setSize(width, height);
    }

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

    const header = getLoadingScreenLayout(width, height, 0, 0.45);
    const headerY = header.compact ? 12 : Math.max(22, Math.round(height * 0.05));
    this.badgeText.setPosition(header.mapX, headerY);
    this.titleText.setFontSize(header.compact ? 28 : 38).setPosition(header.mapX, headerY + 18);
    this.fitSingleLineText(this.titleText, this.model.mapName, header.contentWidth - (header.compact ? 0 : 132));
    this.dimensionsText.setPosition(header.mapX, this.titleText.y + this.titleText.height + 4);

    const bodyTop = this.dimensionsText.y + this.dimensionsText.height + (header.compact ? 9 : 18);
    const layout = getLoadingScreenLayout(width, height, bodyTop, 0.45);
    const { panelX, panelY, panelWidth, panelHeight } = layout;
    this.mapPreview.layout(layout.mapX, bodyTop, layout.mapWidth, layout.mapHeight);

    this.mapDescText.setVisible(!layout.compact);
    this.mapDescText.setWordWrapWidth(Math.max(1, layout.mapWidth - 8), true);
    this.mapDescText.setPosition(layout.mapX + 4, bodyTop + layout.mapHeight + 12);

    const rosterPad = layout.compact ? 8 : 16;
    const rosterHeaderHeight = layout.compact ? 19 : 24;
    this.playersHeaderText.setPosition(panelX + rosterPad, panelY + rosterPad);

    const listTop = panelY + rosterPad + rosterHeaderHeight;
    const hasSpectators = this.model.spectators.length > 0;
    const spectatorsFooterHeight = hasSpectators ? 22 : 0;
    const availableListHeight = Math.max(0, panelHeight - rosterPad * 2 - rosterHeaderHeight - spectatorsFooterHeight);
    const rowCount = this.playerRows.length;
    const rowGap = layout.compact || rowCount > 6 ? 4 : 8;
    const fittedHeight = rowCount > 0 ? Math.floor((availableListHeight - rowGap * (rowCount - 1)) / rowCount) : 48;
    const rowHeight = Math.max(32, Math.min(64, fittedHeight));
    const rowWidth = Math.max(1, panelWidth - rosterPad * 2);
    const naturalRowsHeight = rowCount > 0 ? rowCount * rowHeight + (rowCount - 1) * rowGap : 48;
    const hasOverflow = naturalRowsHeight > availableListHeight;
    const overflowFooterHeight = hasOverflow ? 22 : 0;
    const maxListBottom = panelY + panelHeight - rosterPad - overflowFooterHeight - spectatorsFooterHeight;

    let visibleCount = 0;
    let lastVisibleBottom = listTop;
    this.playerRows.forEach((row, index) => {
      const rowY = listTop + index * (rowHeight + rowGap);
      if (rowY + rowHeight <= maxListBottom) {
        row.container.setVisible(true);
        this.layoutPlayerRow(row, panelX + rosterPad, rowY, rowWidth, rowHeight);
        visibleCount++;
        lastVisibleBottom = rowY + rowHeight;
      } else {
        row.container.setVisible(false);
      }
    });

    const hiddenCount = rowCount - visibleCount;
    let footerBottom = lastVisibleBottom;
    if (hiddenCount > 0 && availableListHeight >= overflowFooterHeight) {
      this.overflowText
        .setText(`+${hiddenCount} more player${hiddenCount === 1 ? "" : "s"}`)
        .setPosition(panelX + rosterPad, footerBottom + 6)
        .setVisible(true);
      footerBottom += overflowFooterHeight;
    } else {
      this.overflowText.setVisible(false);
    }

    if (hasSpectators) {
      const spectatorsLabel = `SPECTATORS (${this.model.spectators.length}): ${this.model.spectators.join(", ")}`;
      this.fitSingleLineText(this.spectatorsText, spectatorsLabel, rowWidth);
      this.spectatorsText.setPosition(panelX + rosterPad, footerBottom + 6).setVisible(true);
      footerBottom += spectatorsFooterHeight;
    } else {
      this.spectatorsText.setVisible(false);
    }

    const rosterPanelHeight = Math.min(
      panelHeight,
      Math.max(rosterPad * 2 + rosterHeaderHeight + 48, footerBottom - panelY + rosterPad)
    );

    this.panelGraphics.clear();
    this.panelGraphics.fillStyle(0x111827, 0.86);
    this.panelGraphics.fillRoundedRect(panelX, panelY, panelWidth, rosterPanelHeight, 10);
    this.panelGraphics.lineStyle(1.5, 0x334155, 0.9);
    this.panelGraphics.strokeRoundedRect(panelX, panelY, panelWidth, rosterPanelHeight, 10);
  }

  private createPlayerRow(card: LoadingPlayerCard): PlayerRowRenderNodes {
    const container = this.scene.add.container(0, 0);
    const bg = this.scene.add.graphics();
    container.add(bg);

    let avatarImage: Phaser.GameObjects.Image | undefined;
    let avatarInitials: Phaser.GameObjects.Text | undefined;

    if (this.scene.textures.exists(card.avatarTextureKey)) {
      avatarImage = this.scene.add.image(0, 0, card.avatarTextureKey).setOrigin(0.5, 0.5);
      container.add(avatarImage);
    } else {
      const initials = card.isAi ? "AI" : card.displayName.slice(0, 2).toUpperCase();
      avatarInitials = this.scene.add
        .text(0, 0, initials, {
          fontFamily: "sans-serif",
          fontSize: "14px",
          fontStyle: "bold",
          color: "#f8fafc"
        })
        .setOrigin(0.5, 0.5);
      container.add(avatarInitials);
    }

    const nameText = this.scene.add.text(0, 0, card.displayName, {
      fontFamily: "sans-serif",
      fontSize: "16px",
      fontStyle: "bold",
      color: "#f8fafc"
    });

    const metaParts: string[] = [];
    if (card.team !== undefined) {
      metaParts.push(`Team ${card.team}`);
    }
    if (card.playerPosition !== undefined) {
      metaParts.push(`Start #${card.playerNumber}`);
    }
    if (card.isAi) {
      metaParts.push("Bot");
    }
    const metaText = this.scene.add.text(0, 0, metaParts.join("  •  "), {
      fontFamily: "sans-serif",
      fontSize: "12px",
      color: "#94a3b8"
    });

    const factionColor = this.resolveFactionAccentCss(card.factionType);
    const factionText = this.scene.add
      .text(0, 0, card.factionName.toUpperCase(), {
        fontFamily: "sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: factionColor
      })
      .setOrigin(1, 0.5);

    container.add([nameText, metaText, factionText]);

    let statusText: Phaser.GameObjects.Text | undefined;
    if (this.model.isNetworkedMultiplayer && card.isHuman) {
      const isReady = this.readyKeys.has(card.readyKey);
      statusText = this.scene.add
        .text(0, 0, isReady ? "READY" : "LOADING", {
          fontFamily: "sans-serif",
          fontSize: "11px",
          fontStyle: "bold",
          color: isReady ? "#4ade80" : "#94a3b8"
        })
        .setOrigin(1, 0.5);
      container.add(statusText);
    }

    return {
      card,
      container,
      bg,
      avatarImage,
      avatarInitials,
      nameText,
      metaText,
      factionText,
      statusText
    };
  }

  private layoutPlayerRow(row: PlayerRowRenderNodes, x: number, y: number, width: number, height: number): void {
    row.container.setPosition(x, y);
    row.bg.clear();

    // Card background
    row.bg.fillStyle(0x1e293b, 0.9);
    row.bg.fillRoundedRect(0, 0, width, height, 8);
    row.bg.lineStyle(1, 0x334155, 0.85);
    row.bg.strokeRoundedRect(0, 0, width, height, 8);

    // Player color accent bar on the left
    row.bg.fillStyle(row.card.colorHex, 1);
    row.bg.fillRoundedRect(0, 0, 6, height, { tl: 8, bl: 8, tr: 0, br: 0 });

    // Avatar frame
    const avatarSize = Math.max(22, Math.min(38, height - 10));
    const avatarCenterX = 14 + avatarSize / 2;
    const avatarCenterY = height / 2;
    row.bg.fillStyle(0x0f172a, 1);
    row.bg.fillRoundedRect(avatarCenterX - avatarSize / 2, avatarCenterY - avatarSize / 2, avatarSize, avatarSize, 6);
    row.bg.lineStyle(1.5, row.card.colorHex, 0.9);
    row.bg.strokeRoundedRect(avatarCenterX - avatarSize / 2, avatarCenterY - avatarSize / 2, avatarSize, avatarSize, 6);

    if (row.avatarImage) {
      row.avatarImage.setPosition(avatarCenterX, avatarCenterY);
      row.avatarImage.setDisplaySize(avatarSize - 4, avatarSize - 4);
    } else if (row.avatarInitials) {
      row.avatarInitials.setPosition(avatarCenterX, avatarCenterY);
    }

    const compact = height < 44;
    const textX = 14 + avatarSize + 12;
    const rightEdge = width - 14;
    const showFaction = width >= 225;
    row.factionText.setVisible(showFaction);
    const rightColumnWidth = Math.max(showFaction ? row.factionText.width : 0, row.statusText?.width ?? 0);
    const maxTextWidth = Math.max(1, rightEdge - rightColumnWidth - 8 - textX);

    row.nameText.setFontSize(compact ? 13 : 16);
    this.fitSingleLineText(row.nameText, row.card.displayName, maxTextWidth);
    row.nameText.setPosition(textX, compact ? Math.round(height * 0.1) : Math.max(6, Math.round(height * 0.16)));

    row.metaText.setFontSize(compact ? 11 : 12);
    row.metaText.setPosition(textX, compact ? Math.round(height * 0.54) : Math.round(height * 0.56));
    row.metaText.setCrop(0, 0, maxTextWidth, row.metaText.height);

    if (row.statusText) {
      row.factionText.setPosition(rightEdge, Math.round(height * 0.34));
      row.statusText.setPosition(rightEdge, Math.round(height * (showFaction ? 0.7 : 0.5)));
    } else {
      row.factionText.setPosition(rightEdge, Math.round(height * 0.5));
    }
  }

  private fitSingleLineText(textObj: Phaser.GameObjects.Text, fullText: string, maxWidth: number): void {
    textObj.setText(fullText);
    if (textObj.width <= maxWidth) {
      return;
    }
    let truncated = fullText;
    while (truncated.length > 0 && textObj.width > maxWidth) {
      truncated = truncated.slice(0, -1);
      textObj.setText(truncated ? `${truncated}…` : "");
    }
  }

  private resolveFactionAccentCss(factionType: FactionType | undefined): string {
    switch (factionType) {
      case FactionType.Tivara:
        return "#fbbf24";
      case FactionType.Skaduwee:
        return "#38bdf8";
      default:
        return "#cbd5e1";
    }
  }

  /** Destroys all display objects owned by this view. */
  destroy(): void {
    this.mapPreview.destroy();
    this.inputBlocker.destroy();
    this.backgroundImage?.destroy();
    this.backdrop.destroy();
    this.panelGraphics.destroy();
    this.badgeText.destroy();
    this.titleText.destroy();
    this.dimensionsText.destroy();
    this.mapDescText.destroy();
    this.playersHeaderText.destroy();
    this.spectatorsText.destroy();
    this.overflowText.destroy();
    this.playerRows.forEach((row) => row.container.destroy(true));
  }
}
