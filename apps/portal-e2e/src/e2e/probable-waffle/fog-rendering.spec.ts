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
    async ({ graphicsSource, scenerySource, tilemapSource, visibilitySource }) => {
      // The browser script above supplies Phaser without loading the game in the Node test runner.
      const phaser = globalThis["Phaser"];
      function load<T>(code: string, imports: Record<string, unknown> = {}): T {
        const exports = {};
        new Function("exports", "require", code)(exports, (name: string) => {
          if (Object.hasOwn(imports, name)) return imports[name];
          throw new Error(`Unexpected fixture import: ${name}`);
        });
        return exports as T;
      }

      const tilemapModule =
        load<typeof import("../../../../../libs/games/probable-waffle/phaser/src/lib/world/tilemap/tilemap.component")>(
          tilemapSource
        );
      const { FogOfWarGraphics } = load<
        typeof import("../../../../../libs/games/probable-waffle/phaser/src/lib/world/tilemap/fog-of-war/fog-of-war-graphics")
      >(graphicsSource, { phaser, "../tilemap.component": tilemapModule });
      const { FogScenery } = load<
        typeof import("../../../../../libs/games/probable-waffle/phaser/src/lib/world/tilemap/fog-of-war/fog-scenery")
      >(scenerySource, { phaser });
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
              this.add
                .rectangle(0, 0, 240, 160, 0x304658)
                .setOrigin(0)
                .setDepth(tilemapModule.MAP_RENDER_DEPTH.backdrop);
              const ground = this.add.rectangle(0, 0, 230, 160, 0x78b65a).setOrigin(0);
              const building = this.add.rectangle(94, 40, 56, 70, 0xdfa33c).setOrigin(0).setDepth(-18);
              const cliff = this.add.image(134, 74, "__WHITE").setDisplaySize(22, 38).setOrigin(0).setDepth(-16);
              cliff.setTint(0x5c6380);
              const sceneryFog = new FogScenery();
              const tilemap = { layers: [{ tilemapLayer: ground }] } as unknown as Tilemaps.Tilemap;
              new tilemapModule.TilemapComponent(tilemap);
              const fog = this.add.existing(new FogOfWarGraphics(this, () => undefined));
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
              const backdrop = await pixel(235, 94);
              sceneryFog.apply(cliff, { color: 0x333333, alpha: 0.7 });
              const foggedForeground = await pixel(141, 88);
              sceneryFog.apply(cliff, { color: 0x333333, alpha: 1 });
              const unexploredForeground = await pixel(141, 88);
              sceneryFog.apply(cliff, undefined);
              const restoredForeground = await pixel(141, 88);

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
                foggedForeground,
                unexploredForeground,
                restoredForeground,
                backdrop,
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
      scenerySource: browserModule("fog-of-war/fog-scenery.ts"),
      tilemapSource: browserModule("tilemap.component.ts"),
      visibilitySource: browserModule("fog-of-war-visibility.ts")
    }
  );

  expect(result.roof).toBe(0xdfa33c);
  expect(result.visibleGround).toBe(0x78b65a);
  expect(result.foggedGround).not.toBe(result.visibleGround);
  expect(result.foreground).toBe(0x5c6380);
  if (result.foggedForeground === undefined) throw new Error("Missing pixel sample for the fogged foreground");
  for (const shift of [16, 8, 0]) {
    const channel = (color: number) => (color >> shift) & 255;
    expect(Math.abs(channel(result.foggedForeground) - channel(0x282c38))).toBeLessThanOrEqual(1);
  }
  expect(result.unexploredForeground).toBe(0x333333);
  expect(result.restoredForeground).toBe(result.foreground);
  expect(result.backdrop).toBe(0x304658);
  expect(result.lostSight).toBe(result.foggedGround);
  expect(result.temporaryReveal).toBe(0xdfa33c);
  expect(result.groundDuringReveal).toBe(result.foggedGround);
});
