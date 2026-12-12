import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import { catapultDefinition } from "../Catapult/catapult.definition";
import { remosCatapultAnimations } from "./remos-catapult-anims";
import { remosCatapultWeapon } from "../../../../entity/components/combat/weapon-definitions";

export const remosCatapultDefinition = {
  components: {
    ...catapultDefinition.components,
    representable: { ...catapultDefinition.components.representable, origin: { x: 0.5, y: 0.75 } },
    info: {
      ...catapultDefinition.components.info,
      name: "Remos Catapult",
      smallImage: {
        key: "siege_weapons_remos_catapult",
        frame: "move/s/catapult_move_00000.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    attack: { attacks: [remosCatapultWeapon] },
    level: { level: 1, maxLevel: 1 },
    animatable: { animations: remosCatapultAnimations }
  },
  systems: catapultDefinition.systems
} satisfies PrefabDefinition;
