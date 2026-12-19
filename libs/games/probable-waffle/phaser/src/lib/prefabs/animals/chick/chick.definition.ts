import { ANIM_CHICK_DEFINITION } from "./anims-chick";
import type { PrefabDefinition } from "../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { chickSelectionSounds } from "../../../sfx/actor-animals-sfx";

export const chickDefinition = {
  components: {
    representable: {
      width: 16,
      height: 16,
      origin: { x: 0.5, y: 0.773612963520417 }
    },
    objectDescriptor: {
      color: 0x222e37
    },
    translatable: {
      tileMoveDuration: 400
    },
    audio: { sounds: { [SoundType.Select]: chickSelectionSounds } },
    animatable: { animations: ANIM_CHICK_DEFINITION }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
