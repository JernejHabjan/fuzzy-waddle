import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { getSkardinLook, SKARDIN_DEFAULT_LOOK, SKARDIN_TEXTURE } from "./skardin-looks";
import { AiType } from "../../../ai-agents/controller/ai-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { SkaduweeWarriorSfxSelectionSounds } from "../../skaduwee/skaduwee-warrior-male/SkaduweeWarriorSfx";

const combatLook = getSkardinLook(SKARDIN_DEFAULT_LOOK);

export const skardinDefinition = {
  components: {
    representable: { width: 32, height: 48, origin: { x: 0.5, y: 0.9 } },
    objectDescriptor: { color: 0xc2a080 },
    owner: { color: [] },
    vision: { range: 10 },
    info: {
      name: "Skardin",
      description: "A campaign character with selectable appearances.",
      smallImage: { key: SKARDIN_TEXTURE, frame: combatLook.frame, origin: { x: 0.5, y: 0.6 } }
    },
    health: { physicalState: ActorPhysicalType.Biological, maxHealth: 150 },
    attack: { attacks: combatLook.attacks },
    selectable: {},
    translatable: { tileMoveDuration: 500 },
    aiControlled: { type: AiType.Character },
    audio: { sounds: { [SoundType.Select]: SkaduweeWarriorSfxSelectionSounds } },
    animatable: { animations: combatLook.animations }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
