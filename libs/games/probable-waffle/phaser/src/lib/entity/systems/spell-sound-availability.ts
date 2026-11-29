import type Phaser from "phaser";
import type { SoundDefinition } from "@fuzzy-waddle/probable-waffle-protocol";

/** Saved or newly configured feedback may refer to assets unavailable in this scene. */
export function isSpellSoundAvailable(
  scene: Phaser.Scene,
  sound: SoundDefinition | undefined
): sound is SoundDefinition {
  if (!sound || typeof sound.key !== "string" || typeof sound.spriteName !== "string") return false;
  if (!scene.cache.audio.exists(sound.key)) return false;
  const data: unknown = scene.cache.json.get(sound.key);
  if (!data || typeof data !== "object" || !("spritemap" in data)) return false;
  const sprites: unknown = data.spritemap;
  return !!sprites && typeof sprites === "object" && Object.prototype.hasOwnProperty.call(sprites, sound.spriteName);
}
