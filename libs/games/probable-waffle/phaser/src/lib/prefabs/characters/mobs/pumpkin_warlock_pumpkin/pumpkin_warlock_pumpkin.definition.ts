import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ANIM_PUMPKIN_WARLOCK_PUMPKIN_DEFINITION } from "./anims-pumpkin-warlock-pumpkin";
import { demonAudio } from "../../../../sfx/actor-mobs-sfx";

export const pumpkinWarlockPumpkinDefinition = {
  components: {
    representable: {
      width: 20,
      height: 20,
      origin: { x: 0.5, y: 0.773612963520417 }
    },
    objectDescriptor: {
      color: 0x222e37
    },
    translatable: {
      tileMoveDuration: 400
    },
    audio: demonAudio,
    animatable: { animations: ANIM_PUMPKIN_WARLOCK_PUMPKIN_DEFINITION }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
