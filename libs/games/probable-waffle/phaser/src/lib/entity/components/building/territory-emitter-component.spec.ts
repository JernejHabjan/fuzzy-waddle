import { EventEmitter } from "node:events";
import Phaser from "phaser";
import { BehaviorSubject, Subject } from "rxjs";
import { ConstructionStateEnum } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { ActorDataKey } from "../../../data/actor-data";
import { NavigationService } from "../../../world/services/navigation.service";
import { TerritoryService } from "../../../world/services/territory/territory.service";
import { HealthComponent } from "../combat/components/health-component";
import { ConstructionSiteComponent } from "../construction/construction-site-component";
import { OwnerComponent } from "../owner-component";
import { TerritoryEmitterComponent } from "./territory-emitter-component";

describe("TerritoryEmitterComponent post-init construction lifecycle", () => {
  it("waits for ADDED_TO_SCENE after startup, seeds on Constructing, expands on Finished, and recedes on Killed", () => {
    const registerEmitter = jest.fn();
    const setEmitterTargetRadius = jest.fn();
    const startReceding = jest.fn();
    const territoryService = Object.assign(Object.create(TerritoryService.prototype), {
      registerEmitter,
      setEmitterTargetRadius,
      startReceding
    });
    const navigationService = Object.assign(Object.create(NavigationService.prototype), {
      getCenterTileCoordUnderObject: () => ({ x: 8, y: 9 })
    });

    const displayListActors = new Set<unknown>();
    const sceneInitialized = new BehaviorSubject(true);
    const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
      sys: { displayList: { exists: (obj: unknown) => displayListActors.has(obj) } },
      getSceneGameData: () => ({
        services: [territoryService, navigationService],
        components: [],
        systems: [],
        initializers: { sceneInitialized }
      })
    });

    const components = new Map<unknown, unknown>();
    const actor = Object.assign(new EventEmitter(), {
      name: "Olival",
      active: true,
      scene,
      getData: (key: string) => (key === ActorDataKey ? { components } : undefined)
    });

    // Step 1: Constructed during gatherConstructingActorData BEFORE sibling components are attached.
    new TerritoryEmitterComponent(actor as unknown as Phaser.GameObjects.GameObject, {
      biome: "sand",
      radius: 5,
      constructionSeedRadius: 1.0
    });
    expect(registerEmitter).not.toHaveBeenCalled();

    // Step 2: Sibling components attach and hydrate before scene.add.existing(actor).
    const constructionStateChanged = new Subject<ConstructionStateEnum>();
    let constructionState = ConstructionStateEnum.NotStarted;
    const construction = Object.assign(Object.create(ConstructionSiteComponent.prototype), {
      constructionStateChanged,
      getData: () => ({ state: constructionState })
    });
    const owner = Object.assign(Object.create(OwnerComponent.prototype), { getOwner: () => 1 });
    const id = Object.assign(Object.create(IdComponent.prototype), { id: "olival-42" });
    components.set(ConstructionSiteComponent, construction);
    components.set(OwnerComponent, owner);
    components.set(IdComponent, id);

    // Step 3: scene.add.existing(actor) adds to displayList and fires ADDED_TO_SCENE.
    displayListActors.add(actor);
    actor.emit(Phaser.GameObjects.Events.ADDED_TO_SCENE);
    // NotStarted site must NOT paint territory yet in case placement validation rejects it.
    expect(registerEmitter).not.toHaveBeenCalled();

    // Step 4: Construction starts -> seeds small footprint radius.
    constructionState = ConstructionStateEnum.Constructing;
    constructionStateChanged.next(ConstructionStateEnum.Constructing);
    expect(registerEmitter).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "olival-42",
        ownerPlayerNumber: 1,
        biome: "sand",
        centerX: 8.5,
        centerY: 9.5,
        maxRadius: 5,
        targetRadius: 1.0
      })
    );

    // Step 5: Construction finishes -> expands outward to full radius 5.
    constructionState = ConstructionStateEnum.Finished;
    constructionStateChanged.next(ConstructionStateEnum.Finished);
    expect(setEmitterTargetRadius).toHaveBeenCalledWith("olival-42", 5);

    // Step 6: Emitter killed -> begins receding territory.
    actor.emit(HealthComponent.KilledEvent);
    expect(startReceding).toHaveBeenCalledWith("olival-42");
  });
});
