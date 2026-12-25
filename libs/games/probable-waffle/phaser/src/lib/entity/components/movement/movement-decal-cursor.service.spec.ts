import Phaser from "phaser";
import { Subject } from "rxjs";
import { MovementDecalCursorService } from "./movement-decal-cursor.service";
import { OrderType } from "../../../ai/order-type";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { getActorComponent } from "../../../data/actor-component";
import { canActorTraverseTile, onObjectReady } from "../../../data/game-object-helper";
import { getCurrentPlayerNumber } from "../../../data/scene-data";
import { SelectableComponent } from "../selectable-component";
import { PawnAiController } from "../../../prefabs/ai-agents/controller/pawn-ai-controller";
import { OwnerComponent } from "../owner-component";

jest.mock("../../../world/services/scene-component-helpers", () => ({
  getSceneService: jest.fn()
}));

jest.mock("../../../data/actor-component", () => ({
  getActorComponent: jest.fn()
}));

jest.mock("../../../data/game-object-helper", () => ({
  canActorTraverseTile: jest.fn(),
  onObjectReady: jest.fn((_obj: unknown, cb: () => void, scope: unknown) => {
    cb.call(scope);
  })
}));

jest.mock("../../../data/scene-data", () => ({
  getCurrentPlayerNumber: jest.fn()
}));

function createHarness(options: {
  owner?: number;
  localPlayerNumber?: number;
  accessible?: boolean;
  selected?: boolean;
}) {
  const selectionChanged = new Subject<void>();
  const currentOrderChanged = new Subject<void>();
  let currentOrder: {
    orderType: OrderType;
    data: { targetTileLocation?: { x: number; y: number; z: number } };
  } | null = null;

  const createdImages: Array<{
    key: string;
    frame: string;
    setDepth: jest.Mock;
    setOrigin: jest.Mock;
    setPosition: jest.Mock;
    setVisible: jest.Mock;
    destroy: jest.Mock;
  }> = [];

  const scene = {
    add: {
      image: jest.fn((_x: number, _y: number, key: string, frame: string) => {
        const img = {
          key,
          frame,
          setDepth: jest.fn().mockReturnThis(),
          setOrigin: jest.fn().mockReturnThis(),
          setPosition: jest.fn().mockReturnThis(),
          setVisible: jest.fn().mockReturnThis(),
          destroy: jest.fn()
        };
        createdImages.push(img);
        return img;
      })
    },
    time: {
      delayedCall: jest.fn(() => ({ remove: jest.fn() }))
    },
    events: {
      once: jest.fn()
    }
  };

  const gameObject = { scene } as unknown as Phaser.GameObjects.GameObject;
  const navigationService = {
    getTileWorldCenter: jest.fn(() => ({ x: 100, y: 200 }))
  };

  (getSceneService as jest.Mock).mockReturnValue(navigationService);
  (canActorTraverseTile as jest.Mock).mockReturnValue(options.accessible ?? true);
  (getCurrentPlayerNumber as jest.Mock).mockReturnValue(options.localPlayerNumber);

  const selectable = {
    selectionChanged,
    getSelected: jest.fn(() => options.selected ?? true)
  };
  const pawnAiController = {
    blackboard: {
      currentOrderChanged,
      getCurrentOrder: jest.fn(() => currentOrder)
    }
  };
  const ownerComponent = options.owner !== undefined ? { getOwner: jest.fn(() => options.owner) } : undefined;

  (getActorComponent as jest.Mock).mockImplementation((_obj: unknown, token: unknown) => {
    if (token === SelectableComponent) return selectable;
    if (token === PawnAiController) return pawnAiController;
    if (token === OwnerComponent) return ownerComponent;
    return undefined;
  });

  const service = new MovementDecalCursorService(gameObject);

  const emitMoveOrder = () => {
    currentOrder = { orderType: OrderType.Move, data: { targetTileLocation: { x: 4, y: 5, z: 0 } } };
    currentOrderChanged.next();
  };

  return { service, scene, createdImages, selectionChanged, emitMoveOrder };
}

describe("MovementDecalCursorService (#1015)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (onObjectReady as jest.Mock).mockImplementation((_obj: unknown, cb: () => void, scope: unknown) => {
      cb.call(scope);
    });
  });

  it("shows move-to decal for the local player's own unit", () => {
    const h = createHarness({ owner: 1, localPlayerNumber: 1, accessible: true });
    h.emitMoveOrder();

    expect(h.scene.add.image).toHaveBeenCalledWith(100, 200, "gui", "decals/move-marker.png");
    expect(h.createdImages).toHaveLength(1);
  });

  it("does not show move-to or inaccessible decals for another player's unit", () => {
    const h = createHarness({ owner: 2, localPlayerNumber: 1, accessible: true, selected: true });
    h.emitMoveOrder();
    h.selectionChanged.next();

    expect(h.scene.add.image).not.toHaveBeenCalled();

    const hInaccessible = createHarness({ owner: 2, localPlayerNumber: 1, accessible: false, selected: true });
    hInaccessible.emitMoveOrder();
    expect(hInaccessible.scene.add.image).not.toHaveBeenCalled();
  });

  it("does not show move-to decals in spectator mode (local player undefined)", () => {
    const h = createHarness({ owner: 1, localPlayerNumber: undefined, accessible: true, selected: true });
    h.emitMoveOrder();
    h.selectionChanged.next();

    expect(h.scene.add.image).not.toHaveBeenCalled();
  });
});
