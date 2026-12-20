import { AudioSprites } from "./audio-sprites";

import type { SoundDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-definition";

function buildingSounds(...markers: string[]): SoundDefinition[] {
  return markers.map((spriteName) => ({ key: AudioSprites.ACTORS_BUILDINGS, spriteName }));
}

// TODO(#951): Replace synthesized placeholder building selection SFX with final human-authored audio.
export const buildingSelectCitadelSounds = buildingSounds("building-select-citadel");
export const buildingSelectForgeSounds = buildingSounds("building-select-forge");
export const buildingSelectBarracksSounds = buildingSounds("building-select-barracks");
export const buildingSelectOwlerySounds = buildingSounds("building-select-owlery");
export const buildingSelectTempleSounds = buildingSounds("building-select-temple");
export const buildingSelectMillSounds = buildingSounds("building-select-mill");
export const buildingSelectMiningSounds = buildingSounds("building-select-mining");
export const buildingSelectGranarySounds = buildingSounds("building-select-granary");
export const buildingSelectDockSounds = buildingSounds("building-select-dock");
export const buildingSelectSiegeWorkshopSounds = buildingSounds("building-select-siege-workshop");
export const buildingSelectTowerSounds = buildingSounds("building-select-tower");
export const buildingSelectWallWoodSounds = buildingSounds("building-select-wall-wood");
export const buildingSelectWallStoneSounds = buildingSounds("building-select-wall-stone");
export const buildingSelectTrapSounds = buildingSounds("building-select-trap");
export const buildingSelectTunnelSounds = buildingSounds("building-select-tunnel");
export const siegeSelectSounds = buildingSounds("siege-select");
