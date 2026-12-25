import { generalWorkerDefinitions } from "../../shared/worker/worker-shared.definition";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import type { PrefabDefinition } from "../../../definitions/prefab-definition";
import {
  ConstructableCategory,
  ConstructableDefinition
} from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/construction/constructable-category";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";

export const skaduweeWorkerDefinition: PrefabDefinition = {
  ...generalWorkerDefinitions,
  components: {
    ...generalWorkerDefinitions.components,
    info: {
      name: "Umbral Worker",
      description: "Shaping the realm of shadows with silent devotion",
      tooltipDescription: ["Gathers resources", "Constructs buildings", "Weak in combat"],
      smallImage: {
        key: "factions",
        frame: "character_icons/skaduwee/worker.png",
        origin: { x: 0.5, y: 0.5 }
      }
    },
    representable: {
      width: 32,
      height: 48,
      origin: { x: 0.5, y: 0.5 }
    },
    objectDescriptor: {
      color: 0xf2f7fa
    },
    owner: {
      color: [
        {
          originalColor: 0x7995bf,
          epsilon: 0.15
        }
      ]
    },
    requirements: {
      actors: [ObjectNames.FrostForge]
    },
    spell: {
      availableSpells: [SpellType.Surstromming]
    },
    builder: {
      constructionSiteOffset: 2,
      enterConstructionSite: false,
      constructableBuildings: new ConstructableDefinition(
        [
          // keep this in sync with actor-manager
          ObjectNames.FrostForge,
          ObjectNames.InfantryInn,
          ObjectNames.Owlery,
          ObjectNames.Emberstone,
          ObjectNames.SkaduweeDock,
          ObjectNames.SkaduweeSiegeWorkshop
        ],
        [
          new ConstructableCategory("gui", "action_icons/category_resource_gathering.png", "Resource Gathering", [
            new ConstructableDefinition([
              ObjectNames.WorkMill,
              ObjectNames.MiningCamp,
              ObjectNames.SkaduweeGranary,
              ObjectNames.Field
            ])
          ]),
          new ConstructableCategory("gui", "action_icons/category_defensive_buildings.png", "Defensive Structures", [
            new ConstructableDefinition(
              [ObjectNames.Moat, ObjectNames.SpikeTrap, ObjectNames.ThinIcePiranhasTrap],
              [
                new ConstructableCategory(
                  "factions",
                  "buildings/shared/wooden_wall/wall_top_right_bottom_left.png",
                  "Wooden Defenses",
                  [
                    new ConstructableDefinition([
                      ObjectNames.WoodenTower,
                      ObjectNames.TallWoodenTower,
                      ObjectNames.WoodenWall,
                      ObjectNames.WoodenStairs,
                      ObjectNames.WoodenGate
                    ])
                  ]
                ),
                new ConstructableCategory(
                  "factions",
                  "buildings/tivara/wall/wall_top_right_bottom_left.png",
                  "Stone Defenses",
                  [
                    new ConstructableDefinition([
                      ObjectNames.WatchTower,
                      ObjectNames.TallStoneTower,
                      ObjectNames.Wall,
                      ObjectNames.Stairs,
                      ObjectNames.StoneGate,
                      ObjectNames.Drawbridge
                    ])
                  ]
                )
              ]
            )
          ])
        ]
      )
    }
  },
  systems: {
    ...generalWorkerDefinitions.systems,
    spellCasting: { enabled: true }
  },
  meta: {
    randomOfType: [ObjectNames.SkaduweeWorkerFemale, ObjectNames.SkaduweeWorkerMale]
  }
} satisfies PrefabDefinition;
