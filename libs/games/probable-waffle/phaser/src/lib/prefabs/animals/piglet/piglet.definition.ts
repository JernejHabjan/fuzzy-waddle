import { ANIM_PIGLET_DEFINITION } from "./anims-piglet";
import type { PrefabDefinition } from "../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { pigletSelectionSounds } from "../../../sfx/actor-animals-sfx";

export const pigletDefinition = {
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
    audio: { sounds: { [SoundType.Select]: pigletSelectionSounds } },
    animatable: { animations: ANIM_PIGLET_DEFINITION }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
