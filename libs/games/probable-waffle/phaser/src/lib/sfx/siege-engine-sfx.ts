import type { SoundDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-definition";

function siegeSounds(...markers: string[]): SoundDefinition[] {
  return markers.map((spriteName) => ({ key: "siege-engines", spriteName }));
}

export const ballistaFireSounds = siegeSounds(
  "ballista-fire",
  "ballista-fire-2",
  "ballista-fire-3",
  "ballista-fire-4",
  "ballista-fire-5"
);

export const ballistaLoadSounds = siegeSounds(
  "ballista-load",
  "ballista-load-2",
  "ballista-load-3",
  "ballista-load-4",
  "ballista-load-5"
);

export const cannonFireSounds = siegeSounds(
  "cannon-fire",
  "cannon-fire-2",
  "cannon-fire-3",
  "cannon-fire-4",
  "cannon-fire-5"
);

export const cannonReloadSounds = siegeSounds(
  "cannon-reload",
  "cannon-reload-2",
  "cannon-reload-3",
  "cannon-reload-4",
  "cannon-reload-5"
);

export const catapultFireSounds = siegeSounds(
  "catapult-fire",
  "catapult-fire-2",
  "catapult-fire-3",
  "catapult-fire-4",
  "catapult-fire-5"
);

export const catapultReloadSounds = siegeSounds(
  "catapult-reload",
  "catapult-reload-2",
  "catapult-reload-3",
  "catapult-reload-4",
  "catapult-reload-5"
);

export const impactFleshSounds = siegeSounds(
  "impact-flesh",
  "impact-flesh-2",
  "impact-flesh-3",
  "impact-flesh-4",
  "impact-flesh-5"
);

export const impactMetalSounds = siegeSounds(
  "impact-metal",
  "impact-metal-2",
  "impact-metal-3",
  "impact-metal-4",
  "impact-metal-5"
);

export const impactStoneSounds = siegeSounds(
  "impact-stone",
  "impact-stone-2",
  "impact-stone-3",
  "impact-stone-4",
  "impact-stone-5"
);

export const impactWoodSounds = siegeSounds(
  "impact-wood",
  "impact-wood-2",
  "impact-wood-3",
  "impact-wood-4",
  "impact-wood-5"
);

export const siegeWeaponMoveSounds = siegeSounds("siege-weapon-move", "siege-weapon-move-2");

export const siegeWeaponDestroyedSounds = siegeSounds(
  "siege-weapon-destroyed",
  "siege-weapon-destroyed-2",
  "siege-weapon-destroyed-3",
  "siege-weapon-destroyed-4",
  "siege-weapon-destroyed-5"
);

export const gateDestroyedSounds = siegeSounds(
  "gate-destroyed",
  "gate-destroyed-2",
  "gate-destroyed-3",
  "gate-destroyed-4",
  "gate-destroyed-5"
);

export const gateSplinterSounds = siegeSounds(
  "gate-splinter",
  "gate-splinter-2",
  "gate-splinter-3",
  "gate-splinter-4",
  "gate-splinter-5"
);

export const wallDestroyedSounds = siegeSounds(
  "wall-destroyed",
  "wall-destroyed-2",
  "wall-destroyed-3",
  "wall-destroyed-4",
  "wall-destroyed-5"
);
