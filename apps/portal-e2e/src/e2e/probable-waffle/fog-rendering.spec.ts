import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Display, Tilemaps } from "phaser";
import ts from "typescript";

const fogSource = resolve(__dirname, "../../../../../libs/games/probable-waffle/phaser/src/lib/world/tilemap");

function browserModule(file: string): string {
  return ts.transpileModule(readFileSync(resolve(fogSource, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true }
  }).outputText;
}

test("keeps a visible building clear at the terrain fog boundary", async ({ page }) => {
  await page.setContent("<style>body{margin:0}canvas{display:block}</style>");
  await page.addScriptTag({ path: require.resolve("phaser") });
  const result = await page.evaluate(
    async ({ graphicsSource, visibilitySource }) => {
      // The browser script above supplies Phaser without loading the game in the Node test runner.
      const phaser = globalThis["Phaser"];
      function load<T>(code: string): T {
        const exports = {};
        new Function("exports", "require", code)(exports, () => phaser);
        return exports as T;
      }

      const { FogOfWarGraphics } =
        load<
          typeof import("../../../../../libs/games/probable-waffle/phaser/src/lib/world/tilemap/fog-of-war/fog-of-war-graphics")
        >(graphicsSource);
      const { isAnyActorBaseTileVisible } =
        load<
          typeof import("../../../../../libs/games/probable-waffle/phaser/src/lib/world/tilemap/fog-of-war-visibility")
        >(visibilitySource);

      return new Promise<Record<string, number>>((resolve) => {
        const game = new phaser.Game({
          type: phaser.WEBGL,
          width: 240,
          height: 160,
          audio: { noAudio: true },
          scene: {
            async create() {
              const ground = this.add.rectangle(0, 0, 240, 160, 0x78b65a).setOrigin(0);
              const building = this.add.rectangle(94, 40, 56, 70, 0xdfa33c).setOrigin(0).setDepth(110);
              const cliff = this.add.rectangle(134, 74, 22, 38, 0x5c6380).setOrigin(0).setDepth(112);
              const tilemap = { layers: [{ tilemapLayer: ground }] } as unknown as Tilemaps.Tilemap;
              const fog = this.add.existing(new FogOfWarGraphics(this, tilemap, () => undefined));
              const footprint = [
                { x: 2, y: 1 },
                { x: 3, y: 1 }
              ];
              const toKey = (x: number, y: number) => y * 10 + x;
              const visible = new Set([12]);
              const updateBuilding = () => building.setVisible(isAnyActorBaseTileVisible(footprint, visible, toKey));
              const pixel = (x: number, y: number) =>
                new Promise<number>((resolve) => {
                  game.renderer.snapshotPixel(x, y, (color) => resolve((color as Display.Color).color));
                });
              const drawFogTile = (x: number, y: number) =>
                fog.fillPoints(
                  [
                    new phaser.Math.Vector2(x, y - 32),
                    new phaser.Math.Vector2(x + 64, y),
                    new phaser.Math.Vector2(x, y + 32),
                    new phaser.Math.Vector2(x - 64, y)
                  ],
                  true
                );

              fog.fillStyle(0x333333, 0.7);
              drawFogTile(66, 62);
              updateBuilding();
              const roof = await pixel(104, 60);
              const foggedGround = await pixel(50, 62);
              const visibleGround = await pixel(204, 94);
              const foreground = await pixel(141, 88);

              visible.clear();
              updateBuilding();
              drawFogTile(130, 94);
              const lostSight = await pixel(104, 94);

              building.setVisible(true); // The temporary reveal changes only actor visibility.
              const temporaryReveal = await pixel(104, 94);
              const groundDuringReveal = await pixel(50, 62);
              cliff.destroy();
              game.destroy(true);
              resolve({
                roof,
                foggedGround,
                visibleGround,
                foreground,
                lostSight,
                temporaryReveal,
                groundDuringReveal
              });
            }
          }
        });
      });
    },
    {
      graphicsSource: browserModule("fog-of-war/fog-of-war-graphics.ts"),
      visibilitySource: browserModule("fog-of-war-visibility.ts")
    }
  );

  expect(result.roof).toBe(0xdfa33c);
  expect(result.visibleGround).toBe(0x78b65a);
  expect(result.foggedGround).not.toBe(result.visibleGround);
  expect(result.foreground).toBe(0x5c6380);
  expect(result.lostSight).toBe(result.foggedGround);
  expect(result.temporaryReveal).toBe(0xdfa33c);
  expect(result.groundDuringReveal).toBe(result.foggedGround);
});
