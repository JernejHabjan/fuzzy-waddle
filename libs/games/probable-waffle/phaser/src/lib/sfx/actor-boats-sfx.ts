import { AudioSprites } from "./audio-sprites";

import type { SoundDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-definition";

function boatSounds(...markers: string[]): SoundDefinition[] {
  return markers.map((spriteName) => ({ key: AudioSprites.ACTORS_BOATS, spriteName }));
}

// TODO(#951): Replace synthesized placeholder boat SFX with final human-authored audio.
export const boatSelectSounds = boatSounds("boat-select-1", "boat-select-2");
export const vikingBoatSelectSounds = boatSounds("viking-horn-select", "boat-select-1");
export const boatMoveSounds = boatSounds("boat-move-1", "boat-move-2");
export const boatDamageSounds = boatSounds("boat-damage-1", "boat-damage-2");
export const boatDeathSounds = boatSounds("boat-death-1", "boat-death-2");
