import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { getSivraLook, SIVRA_DEFAULT_LOOK, SIVRA_TEXTURE } from "./sivra-looks";
import { AiType } from "../../../ai-agents/controller/ai-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { SkaduweeMagicianSfxSelectionSounds } from "../../skaduwee/skaduwee-magician-female/SkaduweeMagicianSfx";

const combatLook = getSivraLook(SIVRA_DEFAULT_LOOK);

export const sivraDefinition = {
  components: {
    representable: { width: 32, height: 48, origin: { x: 0.5, y: 0.9 } },
    objectDescriptor: { color: 0xc2a080 },
    owner: { color: [] },
    vision: { range: 10 },
    info: {
      name: "Sivra",
      description: "A campaign character with selectable appearances.",
      smallImage: { key: SIVRA_TEXTURE, frame: combatLook.frame, origin: { x: 0.5, y: 0.6 } }
    },
    health: { physicalState: ActorPhysicalType.Biological, maxHealth: 150 },
    attack: { attacks: combatLook.attacks },
    selectable: {},
    translatable: { tileMoveDuration: 500 },
    aiControlled: { type: AiType.Character },
    audio: { sounds: { [SoundType.Select]: SkaduweeMagicianSfxSelectionSounds } },
    animatable: { animations: combatLook.animations }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
