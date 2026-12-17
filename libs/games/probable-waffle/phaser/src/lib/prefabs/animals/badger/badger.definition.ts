import { ANIM_BADGER_DEFINITION } from "./anims-badger";
import type { PrefabDefinition } from "../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { badgerSelectionSounds } from "../../../sfx/actor-animals-sfx";

export const badgerDefinition = {
  components: {
    representable: {
      width: 48,
      height: 48,
      origin: { x: 0.5, y: 0.5801426545255413 }
    },
    objectDescriptor: {
      color: 0x222e37
    },
    translatable: {
      tileMoveDuration: 800
    },
    audio: { sounds: { [SoundType.Select]: badgerSelectionSounds } },
    animatable: { animations: ANIM_BADGER_DEFINITION }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
