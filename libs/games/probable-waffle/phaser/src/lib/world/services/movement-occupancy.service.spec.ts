import Phaser from "phaser";
import { MovementOccupancyService } from "./movement-occupancy.service";

describe("MovementOccupancyService air destinations", () => {
  function createService(): MovementOccupancyService {
    const scene = { events: { once: jest.fn() } } as unknown as Phaser.Scene;
    return new MovementOccupancyService(scene);
  }

  it("keeps air slots distinct only within the same flight layer", () => {
    const service = createService();

    expect(service.reserveAirDestination("flyer-a", { x: 3, y: 4 }, 0)).toBeDefined();
    expect(service.reserveAirDestination("flyer-b", { x: 3, y: 4 }, 0)).toBeUndefined();
    expect(service.reserveAirDestination("flyer-b", { x: 3, y: 4 }, 1)).toBeDefined();
  });

  it("releases slots when an order is replaced or an actor is removed", () => {
    const service = createService();

    service.reserveAirDestination("flyer-a", { x: 3, y: 4 }, 0);
    service.releaseAirDestination("flyer-a");
    expect(service.reserveAirDestination("flyer-b", { x: 3, y: 4 }, 0)).toBeDefined();

    service.releaseAll("flyer-b");
    expect(service.reserveAirDestination("flyer-c", { x: 3, y: 4 }, 0)).toBeDefined();
  });

  it("does not let an older movement release its replacement reservation", () => {
    const service = createService();
    const oldToken = service.reserveAirDestination("flyer-a", { x: 3, y: 4 }, 0)!;
    const replacementToken = service.reserveAirDestination("flyer-a", { x: 4, y: 4 }, 0)!;

    service.releaseAirDestination("flyer-a", oldToken);
    expect(service.reserveAirDestination("flyer-b", { x: 4, y: 4 }, 0)).toBeUndefined();

    service.releaseAirDestination("flyer-a", replacementToken);
    expect(service.reserveAirDestination("flyer-b", { x: 4, y: 4 }, 0)).toBeDefined();
  });
  it("retains an arrived slot and releases it when the actor moves elsewhere", () => {
    const service = createService();
    service.reserveAirDestination("flyer-a", { x: 3, y: 4 }, 0);
    service.releaseAirDestinationUnlessMatching("flyer-a", { x: 3, y: 4 }, 0);
    expect(service.reserveAirDestination("flyer-b", { x: 3, y: 4 }, 0)).toBeUndefined();
    service.releaseAirDestinationUnlessMatching("flyer-a", { x: 5, y: 4 }, 0);
    expect(service.reserveAirDestination("flyer-b", { x: 3, y: 4 }, 0)).toBeDefined();
  });

  it("restores saved in-flight claims before a new flyer can reserve the same destination", () => {
    const beforeSave = createService();
    const destination = { x: 3, y: 4, z: 2 };
    beforeSave.reserveAirDestination("flyer-a", destination, destination.z);
    const snapshot = JSON.parse(
      JSON.stringify([{ id: { id: "flyer-a" }, airDestination: beforeSave.getAirDestination("flyer-a") }])
    );
    const afterLoad = createService();

    afterLoad.restoreAirDestinations(snapshot);
    const restoredToken = afterLoad.getAirDestinationToken("flyer-a");
    expect(restoredToken).toBeDefined();
    expect(afterLoad.reserveAirDestination("flyer-b", destination, destination.z)).toBeUndefined();
    afterLoad.releaseAirDestination("flyer-a", restoredToken);
    expect(afterLoad.reserveAirDestination("flyer-b", destination, destination.z)).toBeDefined();
  });

  it("replaces stale claims as a batch when restoring swapped destinations", () => {
    const service = createService();
    service.reserveAirDestination("flyer-a", { x: 1, y: 1 }, 0);
    service.reserveAirDestination("flyer-b", { x: 2, y: 2 }, 0);
    service.restoreAirDestinations([
      { id: { id: "flyer-a" }, airDestination: { x: 2, y: 2, z: 0 } },
      { id: { id: "flyer-b" }, airDestination: { x: 1, y: 1, z: 0 } }
    ]);
    expect(service.getAirDestination("flyer-a")).toEqual({ x: 2, y: 2, z: 0 });
    expect(service.getAirDestination("flyer-b")).toEqual({ x: 1, y: 1, z: 0 });
  });
});
