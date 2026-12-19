import type { PrefabDefinition } from "../../../definitions/prefab-definition";

export const tunnelTransitGroupDefinition = {
  components: {
    representable: {
      width: 34,
      height: 34,
      origin: { x: 0.5, y: 0.5 }
    },
    objectDescriptor: {
      color: 0xd99b43
    },
    owner: {
      color: [
        {
          originalColor: 0x000000,
          epsilon: 0
        }
      ]
    },
    info: {
      name: "Tunneling Group",
      description:
        "Allied units moving underground between tunnel holes. Right-click another hole to redirect, " +
        "or Shift+right-click surface to queue an exit.",
      tooltipDescription: [
        "Underground traveling group (visible to allies only)",
        "Right-click another tunnel hole to redirect mid-transit",
        "Shift+right-click surface to unload and move on arrival"
      ],
      smallImage: {
        key: "animals_2",
        frame: "badger/tunnel/se/00.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    translatable: {
      tileMoveDuration: 1040
    },
    tunnelTransitGroup: {
      tileMoveDurationMs: 1040
    },
    selectable: {}
  }
} satisfies PrefabDefinition;
