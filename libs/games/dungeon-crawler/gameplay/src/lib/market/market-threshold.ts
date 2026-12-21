import type Phaser from "phaser";
import { marketArt, marketTexture } from "./market-art";
import type { MarketSave } from "./market-save";
import { marketTileSize, type MarketRoom, type MarketSpot } from "./market-world-types";

/** Place the sill along the room edge while the use prompt stays on the walkable side. */
export function drawMarketThreshold(
  scene: Phaser.Scene,
  room: MarketRoom,
  spot: MarketSpot,
  save: MarketSave
): Phaser.GameObjects.GameObject[] {
  const { x, y } = spot.at;
  const width = room.width * marketTileSize;
  const height = room.height * marketTileSize;
  const locked = Boolean(spot.door?.locked?.(save));
  const stone = scene.add.graphics().setDepth(-2);
  const light = room.kind === "indoors" ? 0xb08064 : 0x8c8392;
  const trim = room.kind === "indoors" ? 0x795742 : 0x565263;
  const shadow = 0x2a2330;

  if (spot.art === "entrance" || spot.art === "entrance2") {
    stone.fillStyle(0x543d34, 0.55).fillRoundedRect(x - 20, y - 4, 40, 20, 4);
    for (let row = 0; row < 3; row++) {
      stone.fillStyle(row === 0 ? 0xa28e76 : 0x86725e);
      stone.fillRect(x - 12 - row * 2, y + row * 4 - 1, 24 + row * 4, 3);
    }
    return [
      stone,
      scene.add
        .image(x, y, marketTexture, marketArt[spot.art])
        .setOrigin(0.5, 1)
        .setDepth(y + 1)
    ];
  }

  const edge = Math.min(x, width - x, y, height - y);
  const againstWall = edge <= marketTileSize * 2.2;
  const side = againstWall && (edge === x || edge === width - x);
  if (spot.art === "door" && (edge === y || !againstWall)) {
    const top = againstWall ? 0 : y - 25;
    stone.fillStyle(trim).fillRect(x - 17, top, 34, y + 3 - top);
    stone.fillStyle(light).fillRect(x - 17, y + 3, 34, 2);
    return [
      stone,
      scene.add
        .image(x, y + 2, marketTexture, locked ? marketArt.door : "door-2")
        .setOrigin(0.5, 1)
        .setDepth(y + 1)
    ];
  }

  // Side and south thresholds are floor projections. They do not face the camera like north-wall doors.
  const a = side ? (x < width / 2 ? 8 : width - 32) : x - 17;
  const b = !againstWall ? y - 12 : side ? y - 17 : y < height / 2 ? 8 : height - 33;
  const span = side ? 24 : 34;
  const rise = side ? 34 : 24;
  stone.fillStyle(shadow).fillRect(a - 1, b - 1, span + 2, rise + 2);
  stone.fillStyle(trim).fillRect(a, b, span, rise);
  stone.fillStyle(shadow).fillRect(a + 3, b + 3, span - 6, rise - 6);
  if (spot.art === "stair") {
    for (let step = 0; step < 4; step++) {
      const shade = step % 2 === 0 ? trim : light;
      const offset = (y < height / 2 ? 3 - step : step) * 4;
      stone.fillStyle(shade).fillRect(a + 5, b + 4 + offset, span - 10, 3);
    }
  } else {
    stone.fillStyle(light);
    if (side) stone.fillRect(a + span / 2 - 1, b + 3, 2, rise - 6);
    else stone.fillRect(a + 3, b + rise / 2 - 1, span - 6, 2);
  }
  if (locked) {
    stone.fillStyle(0xc69457).fillRect(a + span / 2 - 3, b + rise / 2 - 2, 6, 4);
  }
  return [stone];
}
