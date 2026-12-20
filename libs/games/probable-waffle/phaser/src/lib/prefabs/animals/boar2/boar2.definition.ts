import type { PrefabDefinition } from "../../definitions/prefab-definition";
import { ANIM_BOAR2_DEFINITION } from "./anims-boar2";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { boarSelectionSounds } from "../../../sfx/actor-animals-sfx";

export const boar2Definition = {
  components: {
    representable: {
      width: 48,
      height: 48,
      origin: { x: 0.5, y: 0.773612963520417 }
    },
    objectDescriptor: {
      color: 0x222e37
    },
    translatable: {
      tileMoveDuration: 400
    },
    audio: { sounds: { [SoundType.Select]: boarSelectionSounds } },
    animatable: { animations: ANIM_BOAR2_DEFINITION }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
