import type Phaser from "phaser";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { ActorData, ActorDataKey } from "../../../data/actor-data";
import { ColliderComponent } from "../../../entity/components/movement/collider-component";
import { ActorTranslateComponent } from "../../../entity/components/movement/actor-translate-component";
import { FlyingComponent } from "../../../entity/components/movement/flying-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { NavigableComponent } from "../../../entity/components/movement/navigable-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { ConstructionSiteComponent } from "../../../entity/components/construction/construction-site-component";
import { ConstructionGameObjectInterfaceComponent } from "../../../entity/components/construction/construction-game-object-interface-component";
import { ResourceSourceComponent } from "../../../entity/components/resource/resource-source-component";
import { GateComponent } from "../../../entity/components/building/gate-component";
import { RepresentableComponent } from "../../../entity/components/representable-component";
import type { PrefabDefinition } from "../../../prefabs/definitions/prefab-definition";
import { resolveActorFlatViewSpec, shouldFlattenActorElevation } from "./flat-view-policy";

function makeActor(options: {
  active?: boolean;
  components?: Array<[new (...args: never[]) => unknown, unknown]>;
}): Phaser.GameObjects.GameObject {
  const actorData = new ActorData(
    new Map(options.components ?? []) as ConstructorParameters<typeof ActorData>[0],
    new Map()
  );
  return {
    active: options.active ?? true,
    name: "",
    getData: (key: string) => (key === ActorDataKey ? actorData : undefined)
  } as unknown as Phaser.GameObjects.GameObject;
}

describe("resolveActorFlatViewSpec filtering", () => {
  it("skips inactive, killed, movable ground, and flying actors", () => {
    const collider = { colliderDefinition: { enabled: true } };

    expect(
      resolveActorFlatViewSpec(makeActor({ active: false, components: [[ColliderComponent, collider]] }))
    ).toBeNull();
    expect(
      resolveActorFlatViewSpec(
        makeActor({
          components: [
            [ColliderComponent, collider],
            [HealthComponent, { killed: true }]
          ]
        })
      )
    ).toBeNull();
    expect(
      resolveActorFlatViewSpec(
        makeActor({
          components: [
            [ColliderComponent, collider],
            [ActorTranslateComponent, {}]
          ]
        })
      )
    ).toBeNull();
    expect(
      resolveActorFlatViewSpec(
        makeActor({
          components: [
            [ColliderComponent, collider],
            [FlyingComponent, {}]
          ]
        })
      )
    ).toBeNull();
  });

  it("skips BuildingCursor placement preview ghosts lacking IdComponent", () => {
    const constructableDef = {
      components: {
        constructable: {},
        health: { physicalState: ActorPhysicalType.Structural },
        representable: { width: 128, height: 128, origin: { x: 0.5, y: 0.7 } }
      }
    } as unknown as PrefabDefinition;
    const previewGhost = makeActor({
      components: [
        [ColliderComponent, { colliderDefinition: { enabled: true } }],
        [ConstructionGameObjectInterfaceComponent, {}]
      ]
    });

    expect(resolveActorFlatViewSpec(previewGhost, constructableDef)).toBeNull();
  });

  it("skips non-collidable actors like fields and crops", () => {
    const field = makeActor({
      components: [[ColliderComponent, { colliderDefinition: { enabled: false } }]]
    });

    expect(resolveActorFlatViewSpec(field)).toBeNull();
  });

  it("maps wood resource trees to wood_2 without an icon", () => {
    const tree = makeActor({
      components: [
        [ColliderComponent, { colliderDefinition: { enabled: true } }],
        [ResourceSourceComponent, { resourceSourceDefinition: { resourceType: ResourceType.Wood } }]
      ]
    });

    expect(resolveActorFlatViewSpec(tree)).toEqual({
      tile: "wood_2",
      showIcon: false,
      isElevatedStructure: false,
      isGate: false
    });
  });
});

describe("resolveActorFlatViewSpec structures and overrides", () => {
  it("classifies wooden and stone buildings with centered icons", () => {
    const woodBarracksDef = {
      components: {
        constructable: {},
        health: { physicalState: ActorPhysicalType.Structural },
        productionCost: { resources: { [ResourceType.Wood]: 120, [ResourceType.Stone]: 40 } },
        info: { smallImage: { key: "icons", frame: "barracks.png" } },
        representable: { width: 192, height: 128, origin: { x: 0.5, y: 0.7 } }
      }
    } as unknown as PrefabDefinition;

    const stoneKeepDef = {
      components: {
        constructable: {},
        health: { physicalState: ActorPhysicalType.Structural },
        productionCost: { resources: { [ResourceType.Wood]: 40, [ResourceType.Stone]: 200 } },
        info: { smallImage: { key: "icons", frame: "keep.png" } },
        representable: { width: 192, height: 192, origin: { x: 0.5, y: 0.7 } }
      }
    } as unknown as PrefabDefinition;

    const building = makeActor({
      components: [
        [IdComponent, { id: "building-1" }],
        [ColliderComponent, { colliderDefinition: { enabled: true } }],
        [ConstructionSiteComponent, {}]
      ]
    });

    expect(resolveActorFlatViewSpec(building, woodBarracksDef)).toEqual({
      tile: "wood",
      showIcon: true,
      isElevatedStructure: false,
      isGate: false
    });
    expect(resolveActorFlatViewSpec(building, stoneKeepDef)).toEqual({
      tile: "stone",
      showIcon: true,
      isElevatedStructure: false,
      isGate: false
    });
  });

  it("omits icons on 1-tile elevated walls/stairs but shows icons on wide towers and gates", () => {
    const wall = makeActor({
      components: [
        [ColliderComponent, { colliderDefinition: { enabled: true } }],
        [NavigableComponent, { getDestinationHeight: () => 42 }]
      ]
    });
    const wallDef = {
      components: {
        health: { physicalState: ActorPhysicalType.Structural },
        productionCost: { resources: { [ResourceType.Stone]: 20 } },
        info: { smallImage: { key: "icons", frame: "wall.png" } },
        representable: { width: 64, height: 96, origin: { x: 0.5, y: 0.8 } }
      }
    } as unknown as PrefabDefinition;

    const towerDef = {
      components: {
        health: { physicalState: ActorPhysicalType.Structural },
        productionCost: { resources: { [ResourceType.Stone]: 100 } },
        info: { smallImage: { key: "icons", frame: "tower.png" } },
        representable: { width: 128, height: 160, origin: { x: 0.5, y: 0.8 } }
      }
    } as unknown as PrefabDefinition;

    const gate = makeActor({
      components: [
        [ColliderComponent, { colliderDefinition: { enabled: true } }],
        [NavigableComponent, { getDestinationHeight: () => 42 }],
        [GateComponent, {}]
      ]
    });

    expect(resolveActorFlatViewSpec(wall, wallDef)).toEqual({
      tile: "stone",
      showIcon: false,
      isElevatedStructure: true,
      isGate: false
    });
    expect(resolveActorFlatViewSpec(wall, towerDef)).toEqual({
      tile: "stone",
      showIcon: true,
      isElevatedStructure: true,
      isGate: false
    });
    expect(resolveActorFlatViewSpec(gate, wallDef)).toEqual({
      tile: "stone",
      showIcon: true,
      isElevatedStructure: true,
      isGate: true
    });
  });

  it("skips low ground resource piles (<= 40px) while collapsing tall cliff blocks", () => {
    const lowStonePile = makeActor({
      components: [
        [ColliderComponent, { colliderDefinition: { enabled: true } }],
        [RepresentableComponent, { representableDefinition: { height: 32 } }]
      ]
    });
    const cliffBlock = makeActor({
      components: [
        [ColliderComponent, { colliderDefinition: { enabled: true } }],
        [RepresentableComponent, { representableDefinition: { height: 64 } }]
      ]
    });

    expect(resolveActorFlatViewSpec(lowStonePile)).toBeNull();
    expect(resolveActorFlatViewSpec(cliffBlock)).toEqual({
      tile: "stone",
      showIcon: false,
      isElevatedStructure: false,
      isGate: false
    });
  });

  it("respects explicit representable.flatView overrides including opt-out", () => {
    const actor = makeActor({
      components: [[ColliderComponent, { colliderDefinition: { enabled: true } }]]
    });

    expect(
      resolveActorFlatViewSpec(actor, {
        components: { representable: { width: 64, height: 96, origin: { x: 0.5, y: 0.5 }, flatView: { tile: "none" } } }
      } as unknown as PrefabDefinition)
    ).toBeNull();

    expect(
      resolveActorFlatViewSpec(actor, {
        components: {
          representable: {
            width: 64,
            height: 96,
            origin: { x: 0.5, y: 0.5 },
            flatView: { tile: "wood", showIcon: false }
          }
        }
      } as unknown as PrefabDefinition)
    ).toEqual({
      tile: "wood",
      showIcon: false,
      isElevatedStructure: false,
      isGate: false
    });
  });
});

describe("shouldFlattenActorElevation", () => {
  it("returns true for elevated ground actors and false for ground-level or flying actors", () => {
    const archerOnWall = makeActor({
      components: [[RepresentableComponent, { logicalWorldTransform: { x: 10, y: 20, z: 42 } }]]
    });
    const groundUnit = makeActor({
      components: [[RepresentableComponent, { logicalWorldTransform: { x: 10, y: 20, z: 0 } }]]
    });
    const flyingUnit = makeActor({
      components: [
        [RepresentableComponent, { logicalWorldTransform: { x: 10, y: 20, z: 42 } }],
        [FlyingComponent, {}]
      ]
    });

    expect(shouldFlattenActorElevation(archerOnWall)).toBe(true);
    expect(shouldFlattenActorElevation(groundUnit)).toBe(false);
    expect(shouldFlattenActorElevation(flyingUnit)).toBe(false);
  });
});
