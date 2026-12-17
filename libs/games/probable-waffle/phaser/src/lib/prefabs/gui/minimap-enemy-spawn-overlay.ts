import type Phaser from "phaser";
import type { PlayerNumber, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { GameSetupHelpers, getMapMaxPlayers } from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { getPlayerRelation } from "../../data/player-relation";
import { getCurrentPlayerNumber } from "../../data/scene-data";
import type HudProbableWaffle from "../../world/scenes/hud-scenes/HudProbableWaffle";
import type { MinimapLayout } from "./minimap-layout";

/** Duration in milliseconds that populated enemy spawn areas remain circled on the minimap at match start. */
export const ENEMY_SPAWN_REVEAL_DURATION_MS = 30_000;

export interface EnemySpawnMinimapMarker {
  readonly playerNumber: PlayerNumber;
  readonly tile: Vector2Simple;
  readonly color: number;
}

function hslToHexColor(hueDegrees: number, saturationPercent: number, lightnessPercent: number): number {
  const h = (((hueDegrees % 360) + 360) % 360) / 360;
  const s = Math.max(0, Math.min(1, saturationPercent / 100));
  const l = Math.max(0, Math.min(1, lightnessPercent / 100));
  if (s === 0) {
    const v = Math.round(l * 255);
    return (v << 16) | (v << 8) | v;
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    const wrapped = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (wrapped < 1 / 6) return p + (q - p) * 6 * wrapped;
    if (wrapped < 1 / 2) return q;
    if (wrapped < 2 / 3) return p + (q - p) * (2 / 3 - wrapped) * 6;
    return p;
  };
  const r = Math.round(hue2rgb(h + 1 / 3) * 255);
  const g = Math.round(hue2rgb(h) * 255);
  const b = Math.round(hue2rgb(h - 1 / 3) * 255);
  return (r << 16) | (g << 8) | b;
}

function worldToTileXY(worldX: number, worldY: number, tileWidth: number, tileHeight: number): Vector2Simple {
  const halfW = tileWidth / 2;
  const halfH = tileHeight / 2;
  const adjustedX = worldX - halfW;
  return {
    x: (adjustedX / halfW + worldY / halfH) / 2,
    y: (worldY / halfH - adjustedX / halfW) / 2
  };
}

/**
 * Resolves minimap markers for all populated enemy (non-self, non-ally) spawn areas.
 * Prefers the runtime world spawn position recorded by `SceneActorCreator`, falling back
 * to the map's generated `startPositionsOnTile` entry for that player's slot.
 */
export function resolveEnemySpawnMarkers(
  probableWaffleScene: ProbableWaffleScene,
  tilemap?: Pick<Phaser.Tilemaps.Tilemap, "tileWidth" | "tileHeight">
): EnemySpawnMinimapMarker[] {
  const currentPlayerNumber = getCurrentPlayerNumber(probableWaffleScene);
  if (currentPlayerNumber === undefined) return [];

  const gameInstance = probableWaffleScene.baseGameData?.gameInstance;
  const players = gameInstance?.players ?? [];
  if (players.length === 0) return [];

  const mapInfo = probableWaffleScene.mapInfo?.mapInfo;
  const startPositions = mapInfo?.startPositionsOnTile ?? [];
  const maxPlayers = mapInfo ? getMapMaxPlayers(mapInfo) : Math.max(1, players.length);
  const gameInstanceId = gameInstance?.gameInstanceMetadata?.data?.gameInstanceId;

  const markers: EnemySpawnMinimapMarker[] = [];
  for (const player of players) {
    const playerNumber = player.playerNumber;
    if (playerNumber === undefined) continue;
    if (getPlayerRelation(probableWaffleScene, currentPlayerNumber, playerNumber) !== "enemy") {
      continue;
    }

    const definition = player.playerController.data.playerDefinition;
    const worldSpawn = definition?.initialWorldLogicalSpawnPosition;
    let tile: Vector2Simple | undefined;
    if (worldSpawn && tilemap && tilemap.tileWidth > 0 && tilemap.tileHeight > 0) {
      tile = worldToTileXY(worldSpawn.x, worldSpawn.y, tilemap.tileWidth, tilemap.tileHeight);
    } else {
      const slotIndex = definition?.player.playerPosition ?? playerNumber - 1;
      const startPos = startPositions[slotIndex];
      if (startPos) {
        tile = { x: startPos.x, y: startPos.y };
      }
    }

    if (!tile) continue;

    const { hue, saturation, lightness } = GameSetupHelpers.getHslColorForPlayer(
      playerNumber,
      maxPlayers,
      gameInstanceId
    );
    const color = hslToHexColor(hue, saturation, lightness);
    markers.push({ playerNumber, tile, color });
  }

  return markers;
}

/**
 * Renders temporary spawn-area circles on the HUD minimap for populated enemy players
 * during the opening window of a match and disposes them cleanly once elapsed.
 */
export class MinimapEnemySpawnOverlay {
  private static readonly GRAPHICS_DEPTH = 5_000;
  private probableWaffleScene?: ProbableWaffleScene;
  private hudScene?: HudProbableWaffle;
  private graphics?: Phaser.GameObjects.Graphics;
  private expirationTimer?: Phaser.Time.TimerEvent;
  private expired = false;

  constructor(private readonly durationMs = ENEMY_SPAWN_REVEAL_DURATION_MS) {}

  initialize(probableWaffleScene: ProbableWaffleScene, hudScene: HudProbableWaffle): void {
    this.destroy();
    this.probableWaffleScene = probableWaffleScene;
    this.hudScene = hudScene;

    const elapsedMs = Math.max(0, probableWaffleScene.time?.now ?? 0);
    if (elapsedMs >= this.durationMs) {
      this.expired = true;
      return;
    }

    this.expired = false;
  }

  syncLayout(
    layout: MinimapLayout | undefined,
    tilemap?: Pick<Phaser.Tilemaps.Tilemap, "tileWidth" | "tileHeight">
  ): void {
    if (this.expired || !layout || !this.probableWaffleScene || !this.hudScene) {
      this.clearGraphics();
      return;
    }

    const elapsedMs = Math.max(0, this.probableWaffleScene.time?.now ?? 0);
    const remainingMs = this.durationMs - elapsedMs;
    if (remainingMs <= 0) {
      this.expire();
      return;
    }

    const markers = resolveEnemySpawnMarkers(this.probableWaffleScene, tilemap);
    if (markers.length === 0) {
      this.clearGraphics();
      return;
    }

    if (!this.expirationTimer) {
      const clock = this.probableWaffleScene.time ?? this.hudScene.time;
      if (clock?.delayedCall) {
        this.expirationTimer = clock.delayedCall(remainingMs, () => this.expire());
      }
    }

    if (!this.graphics) {
      if (!this.hudScene.add?.graphics) return;
      this.graphics = this.hudScene.add.graphics().setDepth(MinimapEnemySpawnOverlay.GRAPHICS_DEPTH);
    }

    this.graphics.clear();
    const radius = Math.max(8, layout.widthInPixels * 0.045);
    for (const marker of markers) {
      const screenX =
        layout.x + layout.offsetX + (marker.tile.x - marker.tile.y) * (layout.pixelWidth / 2) + layout.pixelWidth / 2;
      const screenY = layout.y + (marker.tile.x + marker.tile.y) * (layout.pixelHeight / 2) + layout.pixelHeight / 2;
      this.graphics.fillStyle(marker.color, 0.2);
      this.graphics.fillCircle(screenX, screenY, radius);
      this.graphics.lineStyle(2, marker.color, 0.95);
      this.graphics.strokeCircle(screenX, screenY, radius);
    }
  }

  setVisible(visible: boolean): void {
    if (!visible) {
      this.clearGraphics();
    }
  }

  expire(): void {
    this.expired = true;
    this.cancelTimer();
    this.destroyGraphics();
  }

  destroy(): void {
    this.cancelTimer();
    this.destroyGraphics();
    this.probableWaffleScene = undefined;
    this.hudScene = undefined;
    this.expired = false;
  }

  private cancelTimer(): void {
    this.expirationTimer?.remove(false);
    this.expirationTimer = undefined;
  }

  private clearGraphics(): void {
    this.graphics?.clear();
  }

  private destroyGraphics(): void {
    this.graphics?.destroy();
    this.graphics = undefined;
  }
}
