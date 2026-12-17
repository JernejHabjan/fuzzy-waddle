import { AudioSprites } from "./audio-sprites";

import type { SoundDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-definition";

function animalSounds(...markers: string[]): SoundDefinition[] {
  return markers.map((spriteName) => ({ key: AudioSprites.ACTORS_ANIMALS, spriteName }));
}

// TODO(#951): Replace synthesized placeholder animal SFX with final human-authored/recorded clips.
export const badgerSelectionSounds = animalSounds("badger-selection-1", "badger-selection-2");
export const blackGrouseSelectionSounds = animalSounds("black-grouse-selection-1", "black-grouse-selection-2");
export const boarSelectionSounds = animalSounds("boar-selection-1", "boar-selection-2");
export const bullSelectionSounds = animalSounds("bull-selection-1", "bull-selection-2");
export const calfSelectionSounds = animalSounds("calf-selection-1", "calf-selection-2");
export const chickSelectionSounds = animalSounds("chick-selection-1", "chick-selection-2");
export const deerSelectionSounds = animalSounds("deer-selection-1", "deer-selection-2");
export const foxSelectionSounds = animalSounds("fox-selection-1", "fox-selection-2");
export const hareSelectionSounds = animalSounds("hare-selection-1", "hare-selection-2");
export const pigletSelectionSounds = animalSounds("piglet-selection-1", "piglet-selection-2");
export const roosterSelectionSounds = animalSounds("rooster-selection-1", "rooster-selection-2");
export const sharkSelectionSounds = animalSounds("shark-selection-1", "shark-selection-2");
export const stagSelectionSounds = animalSounds("stag-selection-1", "stag-selection-2");
export const turkeySelectionSounds = animalSounds("turkey-selection-1", "turkey-selection-2");
export const wolfSelectionSounds = animalSounds("wolf-selection-1", "wolf-selection-2");
