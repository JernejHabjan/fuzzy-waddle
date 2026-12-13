import Phaser from "phaser";
import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../entity/components/construction/construction-game-object-interface-component";
import { getCostForObjectName } from "../../../entity/components/production/cost-utils";
import { BuildingCursor } from "../building-cursor";

jest.mock("../../../entity/components/production/cost-utils", () => ({ getCostForObjectName: jest.fn() }));

function createPreview() {
  const tintAndAlphaCursor = jest.fn();
  return {
    name: ObjectNames.Wall,
    destroy: jest.fn(),
    getData: () => ({ components: new Map([[ConstructionGameObjectInterfaceComponent, { tintAndAlphaCursor }]]) }),
    tintAndAlphaCursor
  };
}

function createDrag() {
  const building = createPreview();
  const previews = [createPreview(), createPreview(), createPreview(), createPreview()];
  const cursor: BuildingCursor = Object.create(BuildingCursor.prototype);
  const playAudioSprite = jest.fn();
  const spawnConstructionSite = jest.fn((preview: ReturnType<typeof createPreview>) => preview.destroy());
  const moveActorsOutOfTheWay = jest.fn().mockResolvedValue(undefined);
  Object.assign(cursor, {
    building,
    spawnedCursorGameObjects: previews,
    pointerLocation: { x: 30, y: 30 },
    downPointerLocation: { x: 10, y: 10 },
    isDragging: true,
    canBeDragPlaced: true,
    actorsToMove: new Set(),
    audioService: { playAudioSprite },
    placingStateChanged: { emit: jest.fn() },
    notifyStructureTopologyChangedForPreview: jest.fn(),
    spawnConstructionSite,
    moveActorsOutOfTheWay
  });
  const validate = jest.spyOn(cursor, "getCanConstructBuildingAt");
  return { cursor, building, previews, playAudioSprite, spawnConstructionSite, moveActorsOutOfTheWay, validate };
}

const pointer = { rightButtonReleased: () => false } as Phaser.Input.Pointer;

describe("BuildingCursor drag placement", () => {
  beforeEach(() => {
    jest.mocked(getCostForObjectName).mockReturnValue({ [ResourceType.Wood]: 10 });
  });

  it("places affordable segments on both sides of a blockage and discards skipped previews", async () => {
    const { cursor, building, previews, playAudioSprite, spawnConstructionSite, moveActorsOutOfTheWay, validate } =
      createDrag();
    const [first, blocked, next, overBudget] = previews;
    validate.mockImplementation(
      (preview, _ignored, cost) => preview !== blocked && (cost?.[ResourceType.Wood] ?? 0) + 10 <= 20
    );

    cursor["onPointerUp"](pointer);
    await Promise.resolve();

    expect(first.tintAndAlphaCursor).toHaveBeenCalledWith(undefined, 0.7);
    expect(blocked.tintAndAlphaCursor).toHaveBeenCalledWith(0xff0000, 0.7);
    expect(next.tintAndAlphaCursor).toHaveBeenCalledWith(undefined, 0.7);
    expect(overBudget.tintAndAlphaCursor).toHaveBeenCalledWith(0xff0000, 0.7);
    expect(validate.mock.calls.filter(([, , , trackActors]) => trackActors).map(([preview]) => preview)).toEqual([
      first,
      next
    ]);
    expect(moveActorsOutOfTheWay).toHaveBeenCalledWith([first, next], new Set());
    expect(spawnConstructionSite.mock.calls).toEqual([[first], [next]]);
    for (const preview of [building, ...previews]) {
      expect(preview.destroy).toHaveBeenCalledTimes(1);
    }
    expect(playAudioSprite).not.toHaveBeenCalled();
  });

  it("denies placement when every segment is blocked at release", async () => {
    const { cursor, building, previews, playAudioSprite, spawnConstructionSite, moveActorsOutOfTheWay, validate } =
      createDrag();
    validate.mockReturnValue(true);
    cursor["updateObjectVisuals"]();
    validate.mockReturnValue(false);

    cursor["onPointerUp"](pointer);
    await Promise.resolve();

    expect(playAudioSprite).toHaveBeenCalledTimes(1);
    expect(moveActorsOutOfTheWay).not.toHaveBeenCalled();
    expect(spawnConstructionSite).not.toHaveBeenCalled();
    for (const preview of [building, ...previews]) {
      expect(preview.destroy).toHaveBeenCalledTimes(1);
    }
  });

  it("places one building when the pointer moves within its starting tile", async () => {
    const { cursor, building, spawnConstructionSite, validate } = createDrag();
    const position = new Phaser.Math.Vector2(10, 10);
    Object.assign(cursor, {
      scene: { cameras: { main: { getWorldPoint: () => position } } },
      pointerLocation: position,
      spawnedCursorGameObjects: [],
      isDragging: false,
      snapToGrid: () => position
    });
    validate.mockReturnValue(true);

    cursor["handlePointerMove"](pointer);
    cursor["onPointerUp"](pointer);
    await Promise.resolve();

    expect(spawnConstructionSite.mock.calls).toEqual([[building]]);
  });
});
