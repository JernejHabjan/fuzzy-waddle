import { ANIM_STAG_DEFINITION } from "./anims-stag";

import type { PrefabDefinition } from "../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { stagSelectionSounds } from "../../../sfx/actor-animals-sfx";

export const stagDefinition = {
  components: {
    representable: {
      width: 48,
      height: 48,
      origin: { x: 0.5, y: 0.8122607482100719 }
    },
    objectDescriptor: {
      color: 0xc75841
    },
    translatable: {
      tileMoveDuration: 800
    },
    audio: { sounds: { [SoundType.Select]: stagSelectionSounds } },
    collider: {
      enabled: false,
      colliderFactorReduction: 0.5
    },
    animatable: { animations: ANIM_STAG_DEFINITION }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
