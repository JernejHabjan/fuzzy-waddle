import type Phaser from "phaser";
import type { MarketPoint } from "./market-combat";
import type { MarketRoom } from "./market-world-types";

/** Fit a whole fight before enlarging the terrain. Outside the dungeon, follow Pip at a readable scale. */
export class MarketCamera {
  constructor(
    private readonly camera: Phaser.Cameras.Scene2D.Camera,
    private readonly canvas: HTMLCanvasElement
  ) {}

  fit(room: MarketRoom, width: number, height: number, controlHeight: number, player: MarketPoint): void {
    const playHeight = Math.max(100, height - controlHeight);
    this.camera.setViewport(0, 0, width, playHeight);
    const roomWidth = room.width * 16;
    const roomHeight = room.height * 16;
    if (room.kind === "outside") {
      this.camera.setZoom(Math.max(1.48, Math.min(3, width / 370, playHeight / 220)));
      this.camera.setBounds(0, 0, roomWidth, roomHeight);
    } else {
      const compact = width > height && height <= 510;
      const topSpace = compact ? 68 : 108;
      const bottomSpace = compact ? 58 : controlHeight ? 18 : 100;
      const zoom = Math.max(
        0.45,
        Math.min(2.85, (width - 16) / roomWidth, (playHeight - topSpace - bottomSpace) / roomHeight)
      );
      this.camera.removeBounds();
      this.camera.setZoom(zoom);
      this.camera.centerOn(roomWidth / 2, roomHeight / 2 - (topSpace - bottomSpace) / (2 * zoom));
    }
    this.track(room, player);
  }

  track(room: MarketRoom, player: MarketPoint): void {
    if (room.kind === "outside") this.camera.centerOn(player.x, player.y);
  }

  aim(mouse: MarketPoint, player: MarketPoint): MarketPoint {
    const rect = this.canvas.getBoundingClientRect();
    const world = this.camera.getWorldPoint(
      ((mouse.x - rect.left) * this.canvas.width) / rect.width,
      ((mouse.y - rect.top) * this.canvas.height) / rect.height
    );
    return { x: world.x - player.x, y: world.y - player.y + 7 };
  }

  edgeArrow(goal: MarketPoint, topInset = 105): { x: number; y: number; angle: number } | undefined {
    const { worldView, width, height, zoom } = this.camera;
    const x = (goal.x - worldView.x) * zoom;
    const y = (goal.y - worldView.y) * zoom;
    const safeTop = Math.min(Math.max(40, topInset), Math.max(40, height - 60));
    const inset = { left: 28, right: width - 28, top: safeTop, bottom: Math.max(safeTop + 12, height - 33) };
    if (x >= inset.left && x <= inset.right && y >= inset.top && y <= inset.bottom) return undefined;
    const dx = x - width / 2;
    const dy = y - height / 2;
    const fraction = Math.min(
      dx > 0 ? (inset.right - width / 2) / dx : dx < 0 ? (inset.left - width / 2) / dx : Infinity,
      dy > 0 ? (inset.bottom - height / 2) / dy : dy < 0 ? (inset.top - height / 2) / dy : Infinity
    );
    return {
      x: Math.max(inset.left, Math.min(inset.right, width / 2 + dx * fraction)),
      y: Math.max(inset.top, Math.min(inset.bottom, height / 2 + dy * fraction)),
      angle: Math.atan2(dy, dx)
    };
  }
}
