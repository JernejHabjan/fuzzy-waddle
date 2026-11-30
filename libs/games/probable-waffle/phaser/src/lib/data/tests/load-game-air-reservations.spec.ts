import Phaser from "phaser";
import type GameProbableWaffleScene from "../../world/scenes/GameProbableWaffleScene";
import { SceneActorCreator } from "../../world/services/scene-actor-creator";
import { MovementOccupancyService } from "../../world/services/movement-occupancy.service";
import { getSceneComponent, getSceneService, getSceneSystem } from "../../world/services/scene-component-helpers";
import { LoadGame } from "../load-game";

jest.mock("../actor-manager", () => ({ ActorManager: { actorMap: {} } }));
jest.mock("../../world/services/scene-component-helpers", () => ({
  getSceneComponent: jest.fn(),
  getSceneService: jest.fn(),
  getSceneSystem: jest.fn()
}));

describe("LoadGame air destinations", () => {
  afterEach(() => jest.restoreAllMocks());

  it("restores a saved in-flight reservation before another unit can claim the slot", () => {
    const destination = { x: 8, y: 6, z: 0 };
    const state = { actors: [{ id: { id: "flyer-a" }, airDestination: destination }], aoeZones: [] };
    const scene = {
      events: { once: jest.fn() },
      children: { each: jest.fn() },
      baseGameData: {
        gameInstance: { gameInstanceMetadata: { isStartupLoad: () => true }, gameState: { data: state } }
      },
      isHost: false
    } as unknown as GameProbableWaffleScene;
    const occupancy = new MovementOccupancyService(scene as unknown as Phaser.Scene);
    const createActorFromDefinition = jest.fn(() => {
      // Registration may rewrite the live state while the load is still materializing actors.
      state.actors = [];
    });
    jest.mocked(getSceneService).mockImplementation((_scene, service) => {
      if (service === SceneActorCreator) return { createActorFromDefinition } as never;
      if (service === MovementOccupancyService) return occupancy as never;
      return undefined;
    });
    jest.mocked(getSceneComponent).mockReturnValue(undefined);
    jest.mocked(getSceneSystem).mockReturnValue(undefined);

    new LoadGame(scene).load();

    expect(createActorFromDefinition).toHaveBeenCalledTimes(1);
    expect(occupancy.getAirDestination("flyer-a")).toEqual(destination);
    expect(occupancy.reserveAirDestination("flyer-b", destination, destination.z)).toBeUndefined();
  });
});
