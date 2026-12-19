import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { catapultDefinition } from "../Catapult/catapult.definition";
import { heavyCatapultAnimations } from "./heavy-catapult-anims";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";

export const heavyCatapultDefinition = {
  components: {
    ...catapultDefinition.components,
    representable: { ...catapultDefinition.components.representable, origin: { x: 0.5, y: 0.75 } },
    info: {
      name: "Heavy Catapult",
      description: "Heavy siege artillery built to bombard distant fortifications.",
      tooltipDescription: ["Extended attack range", "Heavy boulder damage", "Slow reload", "Has minimum attack range"],
      smallImage: {
        key: "siege_weapons_heavy_catapult",
        frame: "move/s/catapult_move_00000.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    health: { ...catapultDefinition.components.health, maxHealth: 310, maxArmour: 30 },
    attack: { attacks: [weaponDefinitions.HeavyCatapultRock] },
    productionCost: {
      ...catapultDefinition.components.productionCost,
      resources: { [ResourceType.Wood]: 220, [ResourceType.Stone]: 175 },
      productionTime: 32000
    },
    housingCost: { housingNeeded: 4 },
    translatable: { tileMoveDuration: 850 },
    level: { level: 1, maxLevel: 1 },
    animatable: { animations: heavyCatapultAnimations }
  },
  systems: catapultDefinition.systems
} satisfies PrefabDefinition;
