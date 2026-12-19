import { AudioSprites } from "./audio-sprites";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { SharedActorActionsFurballHitSounds } from "./shared-actor-actions-sfx";

import type { AudioDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/audio-definition";
import type { SoundDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-definition";

function mobSounds(...markers: string[]): SoundDefinition[] {
  return markers.map((spriteName) => ({ key: AudioSprites.ACTORS_MOBS, spriteName }));
}

// TODO(#951): Replace synthesized placeholder mob/unit SFX with final human-authored audio.
export const waterSlimeAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("slime-select"),
    [SoundType.Move]: mobSounds("slime-move"),
    [SoundType.Attack]: SharedActorActionsFurballHitSounds,
    [SoundType.Damage]: mobSounds("slime-damage"),
    [SoundType.Death]: mobSounds("slime-death")
  }
};

export const fireSlimeAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("fire-slime-select"),
    [SoundType.Move]: mobSounds("slime-move"),
    [SoundType.Attack]: SharedActorActionsFurballHitSounds,
    [SoundType.Damage]: mobSounds("slime-damage"),
    [SoundType.Death]: mobSounds("slime-death")
  }
};

export const stoneGolemAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("golem-stone-select"),
    [SoundType.Move]: mobSounds("golem-move"),
    [SoundType.Damage]: mobSounds("golem-damage"),
    [SoundType.Death]: mobSounds("golem-death")
  }
};

export const metalGolemAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("golem-metal-select"),
    [SoundType.Move]: mobSounds("golem-move"),
    [SoundType.Damage]: mobSounds("golem-damage"),
    [SoundType.Death]: mobSounds("golem-death")
  }
};

export const skeletonAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("skeleton-select"),
    [SoundType.Damage]: mobSounds("skeleton-damage"),
    [SoundType.Death]: mobSounds("skeleton-death")
  }
};

export const zombieAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("zombie-select"),
    [SoundType.Damage]: mobSounds("zombie-damage"),
    [SoundType.Death]: mobSounds("zombie-death")
  }
};

export const spiritAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("spirit-select"),
    [SoundType.Damage]: mobSounds("spirit-damage"),
    [SoundType.Death]: mobSounds("spirit-death")
  }
};

export const demonAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("demon-select"),
    [SoundType.Damage]: mobSounds("demon-damage"),
    [SoundType.Death]: mobSounds("demon-death")
  }
};

export const batAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("bat-select"),
    [SoundType.Death]: mobSounds("bat-death")
  }
};

export const wendigoAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("wendigo-select"),
    [SoundType.Damage]: mobSounds("wendigo-damage"),
    [SoundType.Death]: mobSounds("wendigo-death")
  }
};

export const plantMobAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("plant-select"),
    [SoundType.Damage]: mobSounds("plant-damage"),
    [SoundType.Death]: mobSounds("plant-death")
  }
};

export const sandWormAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("worm-select"),
    [SoundType.Damage]: mobSounds("worm-damage"),
    [SoundType.Death]: mobSounds("worm-death")
  }
};

export const bruteMobAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("brute-select"),
    [SoundType.Attack]: mobSounds("brute-attack"),
    [SoundType.Damage]: mobSounds("brute-damage"),
    [SoundType.Death]: mobSounds("brute-death")
  }
};

export const corpyAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("corpy-select"),
    [SoundType.Damage]: mobSounds("corpy-damage"),
    [SoundType.Death]: mobSounds("corpy-death")
  }
};

export const warriorUnitAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("warrior-select"),
    [SoundType.Move]: mobSounds("warrior-move"),
    [SoundType.Attack]: mobSounds("warrior-attack"),
    [SoundType.Damage]: mobSounds("warrior-damage"),
    [SoundType.Death]: mobSounds("warrior-death")
  }
};

export const alchemistUnitAudio: AudioDefinition = {
  sounds: {
    [SoundType.Select]: mobSounds("alchemist-select"),
    [SoundType.Move]: mobSounds("alchemist-move"),
    [SoundType.Attack]: mobSounds("alchemist-attack"),
    [SoundType.Damage]: mobSounds("alchemist-damage"),
    [SoundType.Death]: mobSounds("alchemist-death")
  }
};
