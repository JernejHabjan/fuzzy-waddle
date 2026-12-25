import Phaser from "phaser";
import { computeMapPreviewLayout, projectStartPositionsToPreview } from "@fuzzy-waddle/probable-waffle-protocol";
import type { LoadingPlayerCard, LoadingScreenModel } from "./loading-screen-model";

interface StartMarkerLabel {
  readonly positionIndex: number;
  readonly text: Phaser.GameObjects.Text;
}

/**
 * Renders a framed map thumbnail with projected isometric player start-position markers.
 * Coordinates match the Angular lobby preview via {@link projectStartPositionsToPreview}.
 */
export class LoadingMapPreview {
  private readonly container: Phaser.GameObjects.Container;
  private readonly frameGraphics: Phaser.GameObjects.Graphics;
  private readonly markersGraphics: Phaser.GameObjects.Graphics;
  private readonly mapImage?: Phaser.GameObjects.Image;
  private readonly fallbackText?: Phaser.GameObjects.Text;
  private readonly markerLabels: StartMarkerLabel[] = [];
  private readonly playersByPosition = new Map<number, LoadingPlayerCard>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly model: LoadingScreenModel,
    private readonly showStartMarkers: boolean
  ) {
    this.container = scene.add.container(0, 0);
    this.frameGraphics = scene.add.graphics();
    this.container.add(this.frameGraphics);

    if (scene.textures.exists(model.mapThumbnailTextureKey)) {
      this.mapImage = scene.add.image(0, 0, model.mapThumbnailTextureKey).setOrigin(0, 0);
      this.container.add(this.mapImage);
    } else {
      this.fallbackText = scene.add
        .text(0, 0, model.mapName, {
          fontFamily: "disposabledroid, sans-serif",
          fontSize: "20px",
          color: "#94a3b8",
          align: "center"
        })
        .setOrigin(0.5, 0.5);
      this.container.add(this.fallbackText);
    }

    this.markersGraphics = scene.add.graphics();
    this.container.add(this.markersGraphics);

    if (showStartMarkers) {
      for (const player of model.players) {
        if (player.playerPosition !== undefined) {
          this.playersByPosition.set(player.playerPosition, player);
        }
      }

      model.mapInfo.startPositionsOnTile.forEach((_, index) => {
        const player = this.playersByPosition.get(index);
        const label = scene.add
          .text(0, 0, player ? `${player.playerNumber}` : "", {
            fontFamily: "sans-serif",
            fontSize: "12px",
            fontStyle: "bold",
            color: "#ffffff",
            stroke: "#0f172a",
            strokeThickness: 3
          })
          .setOrigin(0.5, 0.5);
        label.setVisible(Boolean(player));
        this.container.add(label);
        this.markerLabels.push({ positionIndex: index, text: label });
      });
    }
  }

  setVisible(visible: boolean): void {
    this.container.setVisible(visible);
  }

  /** Positions and scales the map frame and start markers within the given screen rect. */
  layout(x: number, y: number, width: number, height: number): void {
    const padding = 10;
    const innerWidth = Math.max(1, width - padding * 2);
    const innerHeight = Math.max(1, height - padding * 2);

    this.container.setPosition(x, y);

    this.frameGraphics.clear();
    this.frameGraphics.fillStyle(0x0b1220, 0.92);
    this.frameGraphics.fillRoundedRect(0, 0, width, height, 8);
    this.frameGraphics.lineStyle(1.5, 0x334155, 0.95);
    this.frameGraphics.strokeRoundedRect(0, 0, width, height, 8);

    this.markersGraphics.clear();

    if (!this.mapImage) {
      this.fallbackText?.setWordWrapWidth(innerWidth, true).setPosition(width / 2, height / 2);
      this.markerLabels.forEach((entry) => entry.text.setVisible(false));
      return;
    }

    const sourceWidth = this.mapImage.width;
    const sourceHeight = this.mapImage.height;
    const previewLayout = computeMapPreviewLayout(innerWidth, innerHeight, sourceWidth, sourceHeight);
    if (!previewLayout) {
      this.markerLabels.forEach((entry) => entry.text.setVisible(false));
      return;
    }

    this.mapImage.setPosition(padding + previewLayout.x, padding + previewLayout.y);
    this.mapImage.setDisplaySize(previewLayout.drawWidth, previewLayout.drawHeight);

    if (!this.showStartMarkers) {
      return;
    }

    const points = projectStartPositionsToPreview(this.model.mapInfo, previewLayout);
    const markerRadius = Math.max(8, Math.min(13, Math.round(Math.min(innerWidth, innerHeight) * 0.045)));

    points.forEach((point, index) => {
      const mx = padding + point.x;
      const my = padding + point.y;
      const player = this.playersByPosition.get(index);
      const labelEntry = this.markerLabels[index];

      if (player) {
        this.markersGraphics.fillStyle(0x020617, 0.55);
        this.markersGraphics.fillCircle(mx, my + 2, markerRadius + 2);
        this.markersGraphics.fillStyle(player.colorHex, 1);
        this.markersGraphics.fillCircle(mx, my, markerRadius);
        this.markersGraphics.lineStyle(2, 0xf8fafc, 0.95);
        this.markersGraphics.strokeCircle(mx, my, markerRadius);
        labelEntry?.text.setPosition(mx, my);
        labelEntry?.text.setVisible(true);
      } else {
        this.markersGraphics.fillStyle(0x0f172a, 0.55);
        this.markersGraphics.fillCircle(mx, my, markerRadius * 0.65);
        this.markersGraphics.lineStyle(1.5, 0x94a3b8, 0.75);
        this.markersGraphics.strokeCircle(mx, my, markerRadius * 0.65);
        labelEntry?.text.setVisible(false);
      }
    });
  }

  /** Destroys all Phaser display objects owned by this preview. */
  destroy(): void {
    this.container.destroy(true);
  }
}
