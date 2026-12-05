import type { SoundDefinition } from "./sound-definition";

/** Optional cosmetic audio-sprite references; absent roles remain silent. */
export interface SpellSounds {
  cast?: SoundDefinition;
  impact?: SoundDefinition;
  loop?: SoundDefinition;
}
