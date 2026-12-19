import { ANIM_DEER_DEFINITION } from "./anims-deer";
import type { PrefabDefinition } from "../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { deerSelectionSounds } from "../../../sfx/actor-animals-sfx";

export const deerDefinition = {
  components: {
    representable: {
      width: 32,
      height: 32,
      origin: { x: 0.5, y: 0.773612963520417 }
    },
    objectDescriptor: {
      color: 0x222e37
    },
    translatable: {
      tileMoveDuration: 400
    },
    audio: { sounds: { [SoundType.Select]: deerSelectionSounds } },
    animatable: { animations: ANIM_DEER_DEFINITION }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
