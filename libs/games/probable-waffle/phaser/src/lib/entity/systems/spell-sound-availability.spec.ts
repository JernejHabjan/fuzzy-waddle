import type Phaser from "phaser";
import { isSpellSoundAvailable } from "./spell-sound-availability";

describe("spell audio availability", () => {
  const scene = {
    cache: {
      audio: { exists: (key: string) => key === "loaded" },
      json: { get: () => ({ spritemap: { clip: {} } }) }
    }
  } as unknown as Phaser.Scene;

  it("accepts only loaded sprite and clip pairs", () => {
    expect(isSpellSoundAvailable(scene, undefined)).toBe(false);
    expect(isSpellSoundAvailable(scene, { key: "missing", spriteName: "clip" })).toBe(false);
    expect(isSpellSoundAvailable(scene, { key: "loaded", spriteName: "missing" })).toBe(false);
    expect(isSpellSoundAvailable(scene, { key: "loaded", spriteName: "clip" })).toBe(true);
  });
});
