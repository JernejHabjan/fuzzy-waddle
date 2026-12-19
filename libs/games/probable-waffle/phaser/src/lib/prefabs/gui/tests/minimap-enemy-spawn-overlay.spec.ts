import type Phaser from "phaser";
import { BaseScene } from "@fuzzy-waddle/platform-game-host";
import type { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import type HudProbableWaffle from "../../../world/scenes/hud-scenes/HudProbableWaffle";
import {
  ENEMY_SPAWN_REVEAL_DURATION_MS,
  MinimapEnemySpawnOverlay,
  resolveEnemySpawnMarkers
} from "../minimap-enemy-spawn-overlay";
import type { MinimapLayout } from "../minimap-layout";

interface MockPlayerSpec {
  playerNumber: number;
  playerPosition?: number;
  team?: number;
  initialWorldLogicalSpawnPosition?: { x: number; y: number; z: number };
}

function createMockScene(options: {
  currentPlayerNumber?: number;
  now?: number;
  players: MockPlayerSpec[];
  startPositionsOnTile?: { x: number; y: number; z: number }[];
}) {
  let scheduledCallback: (() => void) | undefined;
  let scheduledDelay: number | undefined;
  const timerHandle = { remove: jest.fn() };

  const scene = Object.assign(Object.create(BaseScene.prototype), {
    time: {
      now: options.now ?? 0,
      delayedCall: jest.fn((delay: number, callback: () => void) => {
        scheduledDelay = delay;
        scheduledCallback = callback;
        return timerHandle;
      })
    },
    mapInfo: {
      mapInfo: {
        widthTiles: 50,
        heightTiles: 50,
        startPositionsOnTile: options.startPositionsOnTile ?? [
          { x: 4.25, y: 31.75, z: 0 },
          { x: 33.25, y: 19.75, z: 0 },
          { x: 36.25, y: 42.75, z: 0 }
        ]
      }
    },
    baseGameData: {
      user: { userId: "test-user" },
      currentPlayerNumber: options.currentPlayerNumber,
      gameInstance: {
        isSpectator: () => options.currentPlayerNumber === undefined,
        gameInstanceMetadata: { data: { gameInstanceId: "test-game-id" } },
        players: options.players.map((spec) => ({
          playerNumber: spec.playerNumber,
          playerController: {
            data: {
              playerDefinition: {
                team: spec.team,
                initialWorldLogicalSpawnPosition: spec.initialWorldLogicalSpawnPosition,
                player: {
                  playerNumber: spec.playerNumber,
                  playerPosition: spec.playerPosition ?? spec.playerNumber - 1
                }
              }
            }
          }
        }))
      }
    }
  }) as unknown as ProbableWaffleScene;

  Object.defineProperty(scene, "playerOrNull", {
    value: options.currentPlayerNumber !== undefined ? { playerNumber: options.currentPlayerNumber } : null
  });

  return {
    scene,
    timerHandle,
    getScheduledDelay: () => scheduledDelay,
    fireTimer: () => scheduledCallback?.()
  };
}

function createMockHud() {
  const graphics = {
    setDepth: jest.fn().mockReturnThis(),
    clear: jest.fn().mockReturnThis(),
    fillStyle: jest.fn().mockReturnThis(),
    fillCircle: jest.fn().mockReturnThis(),
    lineStyle: jest.fn().mockReturnThis(),
    strokeCircle: jest.fn().mockReturnThis(),
    destroy: jest.fn()
  };
  const hud = {
    add: {
      graphics: jest.fn(() => graphics)
    }
  } as unknown as HudProbableWaffle;
  return { hud, graphics };
}

const layout: MinimapLayout = {
  widthInPixels: 400,
  widthInTiles: 50,
  x: 20,
  y: 500,
  pixelWidth: 8,
  pixelHeight: 4,
  offsetX: 196
};

describe("MinimapEnemySpawnOverlay", () => {
  it("resolves only populated non-self, non-ally enemy spawn positions", () => {
    const { scene } = createMockScene({
      currentPlayerNumber: 1,
      players: [
        { playerNumber: 1, team: 1, playerPosition: 0 },
        { playerNumber: 2, team: 1, playerPosition: 1 }, // ally
        {
          playerNumber: 3,
          team: 2,
          playerPosition: 2,
          initialWorldLogicalSpawnPosition: { x: -176, y: 1264, z: 0 }
        }
      ]
    });

    const markers = resolveEnemySpawnMarkers(scene, {
      tileWidth: 64,
      tileHeight: 32
    } as Phaser.Tilemaps.Tilemap);

    expect(markers).toHaveLength(1);
    expect(markers[0].playerNumber).toBe(3);
    expect(markers[0].tile).toEqual({ x: 36.25, y: 42.75 });
  });

  it("returns no markers for Sandbox maps without spawn points or for spectators", () => {
    const sandbox = createMockScene({
      currentPlayerNumber: 1,
      startPositionsOnTile: [],
      players: [
        { playerNumber: 1, team: 1 },
        { playerNumber: 2, team: 2 }
      ]
    });
    expect(resolveEnemySpawnMarkers(sandbox.scene)).toEqual([]);

    const spectator = createMockScene({
      currentPlayerNumber: undefined,
      players: [
        { playerNumber: 1, team: 1 },
        { playerNumber: 2, team: 2 }
      ]
    });
    expect(resolveEnemySpawnMarkers(spectator.scene)).toEqual([]);
  });

  it("draws enemy spawn circles for the first 30 seconds and removes them on expiration", () => {
    const { scene, getScheduledDelay, fireTimer } = createMockScene({
      currentPlayerNumber: 1,
      now: 0,
      players: [
        { playerNumber: 1, team: 1, playerPosition: 0 },
        { playerNumber: 2, team: 2, playerPosition: 1 }
      ]
    });
    const { hud, graphics } = createMockHud();

    const overlay = new MinimapEnemySpawnOverlay();
    overlay.initialize(scene, hud);
    overlay.syncLayout(layout, { tileWidth: 64, tileHeight: 32 } as Phaser.Tilemaps.Tilemap);

    expect(getScheduledDelay()).toBe(ENEMY_SPAWN_REVEAL_DURATION_MS);
    expect(graphics.fillCircle).toHaveBeenCalledTimes(1);
    expect(graphics.strokeCircle).toHaveBeenCalledTimes(1);

    fireTimer();
    expect(graphics.destroy).toHaveBeenCalledTimes(1);

    // Subsequent layout redraws after expiration do not recreate graphics.
    overlay.syncLayout(layout, { tileWidth: 64, tileHeight: 32 } as Phaser.Tilemaps.Tilemap);
    expect(hud.add.graphics).toHaveBeenCalledTimes(1);
  });

  it("skips rendering when initialized after the 30-second window has already elapsed", () => {
    const { scene, getScheduledDelay } = createMockScene({
      currentPlayerNumber: 1,
      now: ENEMY_SPAWN_REVEAL_DURATION_MS + 500,
      players: [
        { playerNumber: 1, team: 1, playerPosition: 0 },
        { playerNumber: 2, team: 2, playerPosition: 1 }
      ]
    });
    const { hud } = createMockHud();

    const overlay = new MinimapEnemySpawnOverlay();
    overlay.initialize(scene, hud);
    overlay.syncLayout(layout);

    expect(getScheduledDelay()).toBeUndefined();
    expect(hud.add.graphics).not.toHaveBeenCalled();
  });

  it("cancels timer and destroys graphics on destroy()", () => {
    const { scene, timerHandle } = createMockScene({
      currentPlayerNumber: 1,
      players: [
        { playerNumber: 1, team: 1, playerPosition: 0 },
        { playerNumber: 2, team: 2, playerPosition: 1 }
      ]
    });
    const { hud, graphics } = createMockHud();

    const overlay = new MinimapEnemySpawnOverlay();
    overlay.initialize(scene, hud);
    overlay.syncLayout(layout);
    overlay.destroy();

    expect(timerHandle.remove).toHaveBeenCalledWith(false);
    expect(graphics.destroy).toHaveBeenCalledTimes(1);
  });
});
