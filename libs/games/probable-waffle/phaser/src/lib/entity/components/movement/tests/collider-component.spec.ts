import Phaser from "phaser";
import { ActorData, ActorDataKey } from "../../../../data/actor-data";
import { getActorComponent } from "../../../../data/actor-component";
import { HealthComponent } from "../../combat/components/health-component";
import { NavigationService } from "../../../../world/services/navigation.service";
import { ColliderComponent } from "../collider-component";

jest.mock("../../../../data/game-object-helper", () => ({
  onObjectReady: jest.fn()
}));

describe("ColliderComponent", () => {
  it("removes itself from ActorData and refreshes navigation when the actor is killed", () => {
    const sceneEvents = new Phaser.Events.EventEmitter();
    const scene = {
      events: sceneEvents,
      sys: { queueDepthSort: jest.fn(), events: sceneEvents }
    } as unknown as Phaser.Scene;
    const actor = new Phaser.GameObjects.GameObject(scene, "building");
    const collider = new ColliderComponent(actor, { enabled: true });
    const actorData = new ActorData(new Map([[ColliderComponent, collider]]), new Map());
    actor.setData(ActorDataKey, actorData);

    const navigationUpdates = jest.fn();
    sceneEvents.on(NavigationService.UpdateNavigationEvent, navigationUpdates);

    actor.emit(HealthComponent.KilledEvent);

    expect(getActorComponent(actor, ColliderComponent)).toBeUndefined();
    expect(navigationUpdates).toHaveBeenCalledTimes(1);
  });
});
