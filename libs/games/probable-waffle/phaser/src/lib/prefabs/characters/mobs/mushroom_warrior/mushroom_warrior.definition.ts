import { ANIM_MUSHROOM_WARRIOR_DEFINITION } from "./anims-mushroom_warrior";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { plantMobAudio } from "../../../../sfx/actor-mobs-sfx";

export const mushroomWarriorDefinition = {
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
    audio: plantMobAudio,
    animatable: { animations: ANIM_MUSHROOM_WARRIOR_DEFINITION }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
