import type Phaser from "phaser";
import { handleActorPortraitClick } from "./ActorInfoLabels";

describe("handleActorPortraitClick", () => {
  const magician = { name: "SkaduweeMagicianFemale" } as Phaser.GameObjects.GameObject;
  const worker = { name: "SkaduweeWorkerMale" } as Phaser.GameObjects.GameObject;
  const actorsById = new Map<string, Phaser.GameObjects.GameObject>([
    ["magician-1", magician],
    ["worker-1", worker]
  ]);

  it("activates the clicked actor's subgroup when clicking an unhighlighted portrait in a mixed selection", () => {
    const activateGroupForActor = jest.fn().mockReturnValue(true);
    const sendSelection = jest.fn();

    const result = handleActorPortraitClick(
      { definition: { actorObjectId: "worker-1" }, keys: { shift: false, ctrl: false } },
      {
        tabHandler: {
          hasMultipleGroups: true,
          currentTabActors: [magician],
          activateGroupForActor
        },
        resolveActorById: (id) => actorsById.get(id),
        sendSelection
      }
    );

    expect(result).toBe("subgroup");
    expect(activateGroupForActor).toHaveBeenCalledWith(worker, "portrait");
    expect(sendSelection).not.toHaveBeenCalled();
  });

  it("isolates the single actor when clicking an already-highlighted portrait in a mixed selection", () => {
    const activateGroupForActor = jest.fn();
    const sendSelection = jest.fn();

    const result = handleActorPortraitClick(
      { definition: { actorObjectId: "magician-1" }, keys: { shift: false, ctrl: false } },
      {
        tabHandler: {
          hasMultipleGroups: true,
          currentTabActors: [magician],
          activateGroupForActor
        },
        resolveActorById: (id) => actorsById.get(id),
        sendSelection
      }
    );

    expect(result).toBe("select");
    expect(activateGroupForActor).not.toHaveBeenCalled();
    expect(sendSelection).toHaveBeenCalledWith("magician-1", false, false);
  });

  it("preserves Shift and Ctrl modifier editing even on unhighlighted mixed-selection portraits", () => {
    const activateGroupForActor = jest.fn();
    const sendSelection = jest.fn();

    handleActorPortraitClick(
      { definition: { actorObjectId: "worker-1" }, keys: { shift: true, ctrl: false } },
      {
        tabHandler: {
          hasMultipleGroups: true,
          currentTabActors: [magician],
          activateGroupForActor
        },
        resolveActorById: (id) => actorsById.get(id),
        sendSelection
      }
    );
    handleActorPortraitClick(
      { definition: { actorObjectId: "worker-1" }, keys: { shift: false, ctrl: true } },
      {
        tabHandler: {
          hasMultipleGroups: true,
          currentTabActors: [magician],
          activateGroupForActor
        },
        resolveActorById: (id) => actorsById.get(id),
        sendSelection
      }
    );

    expect(activateGroupForActor).not.toHaveBeenCalled();
    expect(sendSelection).toHaveBeenNthCalledWith(1, "worker-1", true, false);
    expect(sendSelection).toHaveBeenNthCalledWith(2, "worker-1", false, true);
  });

  it("preserves single-selection replacement for homogeneous selections", () => {
    const activateGroupForActor = jest.fn();
    const sendSelection = jest.fn();

    const result = handleActorPortraitClick(
      { definition: { actorObjectId: "worker-1" }, keys: { shift: false, ctrl: false } },
      {
        tabHandler: {
          hasMultipleGroups: false,
          currentTabActors: [worker],
          activateGroupForActor
        },
        resolveActorById: (id) => actorsById.get(id),
        sendSelection
      }
    );

    expect(result).toBe("select");
    expect(activateGroupForActor).not.toHaveBeenCalled();
    expect(sendSelection).toHaveBeenCalledWith("worker-1", false, false);
  });
});
