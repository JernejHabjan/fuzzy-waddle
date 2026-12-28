import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { getMauraiLook, MAURAI_DEFAULT_LOOK, MAURAI_TEXTURE } from "./maurai-looks";
import { AiType } from "../../../ai-agents/controller/ai-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { TivaraMacemanSfxSelectionSounds } from "../../tivara/tivara-maceman-male/TivaraMacemanSfx";

const combatLook = getMauraiLook(MAURAI_DEFAULT_LOOK);

export const mauraiDefinition = {
  components: {
    representable: { width: 32, height: 48, origin: { x: 0.5, y: 0.9 } },
    objectDescriptor: { color: 0xc2a080 },
    owner: { color: [] },
    vision: { range: 10 },
    info: {
      name: "Maurai",
      description: "A Tivara warrior who can put away his weapon during dialogue.",
      smallImage: { key: MAURAI_TEXTURE, frame: combatLook.frame, origin: { x: 0.5, y: 0.6 } }
    },
    health: { physicalState: ActorPhysicalType.Biological, maxHealth: 150 },
    attack: { attacks: combatLook.attacks },
    selectable: {},
    translatable: { tileMoveDuration: 500 },
    aiControlled: { type: AiType.Character },
    audio: { sounds: { [SoundType.Select]: TivaraMacemanSfxSelectionSounds } },
    animatable: { animations: combatLook.animations }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
