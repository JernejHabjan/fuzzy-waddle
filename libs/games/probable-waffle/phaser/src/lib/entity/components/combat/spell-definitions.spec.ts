import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { SoundDefinition } from "@fuzzy-waddle/probable-waffle-protocol";
import { spellDefinitions } from "./spell-definitions";

const assets = resolve(process.cwd(), "libs/games/probable-waffle/phaser/src/assets");
const pack = JSON.parse(
  readFileSync(resolve(assets, "probable-waffle/asset-packers/asset-pack-probable-waffle.json"), "utf8")
);
const animations = JSON.parse(readFileSync(resolve(assets, "probable-waffle/atlas/anims/effects.json"), "utf8"));
const effects = new Set<string>(animations.anims.map((animation: { key: string }) => animation.key));
const files: { type: string; key: string; jsonURL?: string }[] = Object.values(pack).flatMap(
  (section) => (section as { files?: typeof files }).files ?? []
);

function registeredSound(sound: SoundDefinition): boolean {
  const entry = files.find((file) => file.type === "audioSprite" && file.key === sound.key);
  if (!entry?.jsonURL) return false;
  const sprite = JSON.parse(readFileSync(resolve(assets, entry.jsonURL.replace(/^assets\//, "")), "utf8"));
  return Object.prototype.hasOwnProperty.call(sprite.spritemap, sound.spriteName);
}

describe("spell feedback asset references", () => {
  it("only refers to registered clips and effects", () => {
    for (const spell of Object.values(spellDefinitions)) {
      for (const sound of Object.values(spell.sounds ?? {})) expect(registeredSound(sound)).toBe(true);
      for (const key of spell.projectile?.impactAnimation?.anims ?? []) expect(effects.has(key)).toBe(true);
      for (const key of spell.impactAnimation?.anims ?? []) expect(effects.has(key)).toBe(true);
    }
  });

  it("rejects missing audio assets, clips and effect keys", () => {
    expect(registeredSound({ key: "missing", spriteName: "missing" })).toBe(false);
    expect(registeredSound({ key: "actors animals", spriteName: "missing" })).toBe(false);
    expect(registeredSound({ key: "actors animals", spriteName: "hedgehog angry" })).toBe(true);
    expect(effects.has("missing_effect")).toBe(false);
  });
});
