import { ANIM_SMALL_WATER_SLIME_DEFINITION } from "./anims-small_water_slime";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { waterSlimeAudio } from "../../../../sfx/actor-mobs-sfx";

export const smallWaterSlimeDefinition = {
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
    audio: waterSlimeAudio,
    animatable: { animations: ANIM_SMALL_WATER_SLIME_DEFINITION }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
