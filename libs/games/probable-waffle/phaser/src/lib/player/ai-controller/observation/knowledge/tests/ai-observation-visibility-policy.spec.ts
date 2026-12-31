import Phaser from "phaser";
import { ActorData, ActorDataKey } from "../../../../../data/actor-data";
import { ProbableWaffleScene } from "../../../../../core/probable-waffle.scene";
import { OwnerComponent } from "../../../../../entity/components/owner-component";
import { VisionComponent } from "../../../../../entity/components/vision-component";
import { RepresentableComponent } from "../../../../../entity/components/representable-component";
import { TrapComponent } from "../../../../../entity/components/building/trap-component";
import { AiObservationVisibilityPolicy } from "../ai-observation-visibility-policy";
import * as gameObjectHelper from "../../../../../data/game-object-helper";

function actor(owner: number, scene?: Phaser.Scene): Phaser.GameObjects.GameObject {
  const ownerComponent = Object.assign(Object.create(OwnerComponent.prototype), { getOwner: () => owner });
  return {
    active: true,
    scene,
    getData: (key: string) =>
      key === ActorDataKey ? new ActorData(new Map([[OwnerComponent, ownerComponent]]), new Map()) : undefined
  } as unknown as Phaser.GameObjects.GameObject;
}

function scene(policy: "normal" | "revealed" | "omniscient-ai"): Phaser.Scene {
  const baseGameData = {
    gameInstance: {
      players: [
        { playerNumber: 1, playerController: { data: { playerDefinition: { team: 1, campaignFogPolicy: policy } } } },
        { playerNumber: 2, playerController: { data: { playerDefinition: { team: 2 } } } },
        { playerNumber: 3, playerController: { data: { playerDefinition: { team: 1 } } } }
      ]
    }
  };
  return Object.assign(Object.create(ProbableWaffleScene.prototype), {
    baseGameData: {
      ...baseGameData
    },
    getSceneGameData: () => ({ services: [], systems: [], components: [], initializers: {}, baseGameData })
  }) as unknown as Phaser.Scene;
}

describe("observation AI visibility policy", () => {
  it("does not grant normal-skirmish visibility when no owned vision source can prove contact", () => {
    const policy = new AiObservationVisibilityPolicy(scene("normal"), 1);
    expect(policy.informationPolicy).toBe("skirmish");
    expect(policy.mayObserve(actor(2))).toBe(false);
  });

  it("keeps scripted reveal and omniscience explicit instead of inferring them from player inequality", () => {
    expect(new AiObservationVisibilityPolicy(scene("revealed"), 1).mayObserve(actor(2))).toBe(true);
    expect(new AiObservationVisibilityPolicy(scene("omniscient-ai"), 1).mayObserve(actor(2))).toBe(true);
  });

  it("uses the supplied owner scene index when a capture spans an actor with a separate scene context", () => {
    const captureScene = {
      baseGameData: {
        gameInstance: {
          players: [
            { playerNumber: 1, playerController: { data: { playerDefinition: { campaignFogPolicy: "normal" } } } }
          ]
        }
      }
    } as unknown as Phaser.Scene;
    const ownerIndex = { getOwnedActors: () => [] };
    const policy = new AiObservationVisibilityPolicy(captureScene, 1, ownerIndex);
    expect(policy.mayObserve(actor(2))).toBe(false);
  });

  it("uses owner navigation for vision-source tiles without looking up the source actor's scene", () => {
    const captureScene = {
      baseGameData: {
        gameInstance: {
          players: [
            { playerNumber: 1, playerController: { data: { playerDefinition: { campaignFogPolicy: "normal" } } } }
          ]
        }
      }
    } as unknown as Phaser.Scene;
    const source = {
      active: true,
      scene: captureScene,
      getData: (key: string) =>
        key === ActorDataKey ? new ActorData(new Map([[VisionComponent, { range: 5 }]]), new Map()) : undefined
    } as unknown as Phaser.GameObjects.GameObject;
    const navigation = { getCenterTileCoordUnderObject: jest.fn(() => ({ x: 0, y: 0 })) };
    const policy = new AiObservationVisibilityPolicy(captureScene, 1, { getOwnedActors: () => [source] }, navigation);
    expect(policy.mayObserveTile({ x: 0, y: 0 })).toBe(true);
    expect(navigation.getCenterTileCoordUnderObject).toHaveBeenCalledWith(source);
  });

  it("ignores stale owned vision sources from a different scene", () => {
    const captureScene = scene("normal");
    const isActorVisible = jest.fn(() => true);
    const vision = Object.assign(Object.create(VisionComponent.prototype), { isActorVisible });
    const source = {
      active: true,
      scene: {},
      getData: (key: string) =>
        key === ActorDataKey ? new ActorData(new Map([[VisionComponent, vision]]), new Map()) : undefined
    } as unknown as Phaser.GameObjects.GameObject;
    const policy = new AiObservationVisibilityPolicy(captureScene, 1, { getOwnedActors: () => [source] });

    expect(policy.mayObserve(actor(2, captureScene))).toBe(false);
    expect(isActorVisible).not.toHaveBeenCalled();
  });

  it("admit the original contact only after it crosses owned vision range", () => {
    const captureScene = scene("normal");
    const contact = actor(2, captureScene);
    let vision: VisionComponent;
    const source = {
      active: true,
      scene: captureScene,
      getData: (key: string) =>
        key === ActorDataKey ? new ActorData(new Map([[VisionComponent, vision]]), new Map()) : undefined
    } as unknown as Phaser.GameObjects.GameObject;
    vision = new VisionComponent(source, { range: 5 });
    let contactX = 6;
    const tiles = jest
      .spyOn(gameObjectHelper, "getGameObjectCurrentTile")
      .mockImplementation((object) =>
        object === source ? { x: 0, y: 0 } : object === contact ? { x: contactX, y: 0 } : undefined
      );
    try {
      const policy = new AiObservationVisibilityPolicy(captureScene, 1, { getOwnedActors: () => [source] });
      expect(policy.mayObserve(contact)).toBe(false);
      contactX = 5;
      expect(policy.mayObserve(contact)).toBe(true);
    } finally {
      tiles.mockRestore();
    }
  });

  it("requires a ground location to be within the source's full three-dimensional vision range", () => {
    const captureScene = scene("normal");
    const vision = Object.assign(Object.create(VisionComponent.prototype), { visionDefinition: { range: 5 } });
    const representable = { flyingHeightPixels: 320 };
    const source = {
      active: true,
      scene: captureScene,
      getData: (key: string) =>
        key === ActorDataKey
          ? new ActorData(
              new Map<new (...args: any[]) => any, any>([
                [VisionComponent, vision],
                [RepresentableComponent, representable]
              ]),
              new Map()
            )
          : undefined
    } as unknown as Phaser.GameObjects.GameObject;
    const navigation = { getCenterTileCoordUnderObject: () => ({ x: 0, y: 0 }) };
    const policy = new AiObservationVisibilityPolicy(captureScene, 1, { getOwnedActors: () => [source] }, navigation);
    expect(policy.mayObserveGroundTile({ x: 0, y: 0 })).toBe(true);
    expect(policy.mayObserveGroundTile({ x: 4, y: 0 })).toBe(false);
  });

  it("distinguishes allied support from enemy targets", () => {
    const policy = new AiObservationVisibilityPolicy(scene("normal"), 1);
    expect(policy.relationTo(actor(3))).toBe("ally");
    expect(policy.relationTo(actor(2))).toBe("enemy");
  });

  it("reclassifies an ownership change rather than retaining a player-inequality target rule", () => {
    const policy = new AiObservationVisibilityPolicy(scene("normal"), 1);
    expect(policy.relationTo(actor(2))).toBe("enemy");
    expect(policy.relationTo(actor(3))).toBe("ally");
  });

  it("never observes concealed armed enemy traps even under revealed or omniscient policies", () => {
    const revealedScene = scene("revealed");
    const omniscientScene = scene("omniscient-ai");
    const makeTrapActor = (owner: number, targetScene: Phaser.Scene, concealed: boolean) => {
      const ownerComponent = Object.assign(Object.create(OwnerComponent.prototype), { getOwner: () => owner });
      const trapComponent = Object.assign(Object.create(TrapComponent.prototype), {
        isConstructed: () => true,
        isConcealedFromEnemies: () => concealed,
        isRevealedToPlayer: () => false,
        getState: () => (concealed ? "armed" : "triggered")
      });
      return {
        active: true,
        scene: targetScene,
        getData: (key: string) =>
          key === ActorDataKey
            ? new ActorData(
                new Map<new (...args: any[]) => any, any>([
                  [OwnerComponent, ownerComponent],
                  [TrapComponent, trapComponent]
                ]),
                new Map()
              )
            : undefined
      } as unknown as Phaser.GameObjects.GameObject;
    };

    const armedEnemyTrap = makeTrapActor(2, revealedScene, true);
    const armedEnemyTrapOmniscient = makeTrapActor(2, omniscientScene, true);
    const triggeredEnemyTrap = makeTrapActor(2, revealedScene, false);
    const ownArmedTrap = makeTrapActor(1, revealedScene, true);

    expect(new AiObservationVisibilityPolicy(revealedScene, 1).mayObserve(armedEnemyTrap)).toBe(false);
    expect(new AiObservationVisibilityPolicy(omniscientScene, 1).mayObserve(armedEnemyTrapOmniscient)).toBe(false);
    expect(new AiObservationVisibilityPolicy(revealedScene, 1).mayObserve(triggeredEnemyTrap)).toBe(true);
    expect(new AiObservationVisibilityPolicy(revealedScene, 1).mayObserve(ownArmedTrap)).toBe(true);
  });
});
