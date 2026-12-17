import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { buildingSelectTunnelSounds } from "../../../../sfx/actor-buildings-sfx";

export const badgerTunnelHoleDefinition = {
  components: {
    representable: {
      width: 56,
      height: 36,
      origin: { x: 0.5, y: 0.5 }
    },
    objectDescriptor: {
      color: 0x6b4f35
    },
    owner: {
      color: [
        {
          originalColor: 0x000000,
          epsilon: 0
        }
      ]
    },
    vision: {
      range: 6
    },
    info: {
      name: "Badger Tunnel",
      description:
        "An interchangeable entrance and exit to the allied underground tunnel network. " +
        "Units inside can travel to any land-connected allied tunnel hole.",
      tooltipDescription: [
        "Shared allied tunnel entrance / exit",
        "Right-click another tunnel hole to move garrisoned units underground",
        "Press U or right-click surface to unload garrisoned units",
        "Units survive underground while at least 1 connected hole remains"
      ],
      smallImage: {
        key: "animals_2",
        frame: "badger/burrow/se/19.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    health: {
      physicalState: ActorPhysicalType.Structural,
      maxHealth: 180,
      maxArmour: 5
    },
    container: {
      capacity: 8
    },
    tunnelHole: {
      transitTileDurationMs: 1040
    },
    selectable: {},
    audio: { sounds: { [SoundType.Select]: buildingSelectTunnelSounds } }
  }
} satisfies PrefabDefinition;
