import type { PrefabDefinition } from "../../definitions/prefab-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { weaponDefinitions } from "../../../entity/components/combat/weapon-definitions";
import { AiType } from "../../ai-agents/controller/ai-type";
import { waterSlimeAudio } from "../../../sfx/actor-mobs-sfx";

export const flySwarmDefinition = {
  components: {
    representable: {
      width: 32,
      height: 32,
      origin: { x: 0.5, y: 0.5 }
    },
    objectDescriptor: {
      color: 0x3b4d2b
    },
    owner: {
      color: []
    },
    vision: {
      range: 8
    },
    info: {
      name: "Fly Swarm",
      description: "A buzzing cloud of biting flies summoned to chase and attack nearby enemies",
      tooltipDescription: ["Flying summoned swarm", "Automatically pursues nearby enemies", "Expires after 15 seconds"],
      smallImage: {
        key: "factions",
        frame: "spell_icons/firestorm.png", // TODO(#951) Replace placeholder fly swarm icon
        origin: { x: 0.5, y: 0.5 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Biological,
      maxHealth: 35
    },
    attack: {
      attacks: [weaponDefinitions.FlySwarmBite]
    },
    selectable: {},
    audio: waterSlimeAudio,
    translatable: {
      tileMoveDuration: 340
    },
    flying: {
      height: 24
    },
    aiControlled: {
      type: AiType.Character
    }
  },
  systems: {
    movement: { enabled: true },
    action: { enabled: true }
  }
} satisfies PrefabDefinition;
