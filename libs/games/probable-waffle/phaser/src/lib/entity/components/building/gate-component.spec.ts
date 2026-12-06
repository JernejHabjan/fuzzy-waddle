import type Phaser from "phaser";
import { Subject } from "rxjs";
import { ProbableWaffleGameCommandTypes, type GameCommand } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { GateComponent } from "./gate-component";
import { getBlockingTileCoordsUnderObject, getTileCoordsUnderObject } from "../../../library/tile-under-object";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import * as services from "../../../world/services/scene-component-helpers";

describe("gate command integration", () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([true, false])("reports a terminal outcome for a gate with constructed=%s", (constructed) => {
    const commands = new Subject<GameCommand>();
    const bus = { command$: commands, reportOutcome: jest.fn() };
    jest
      .spyOn(services, "getSceneService")
      .mockImplementation((_scene, service) => (service === CommandBusService ? (bus as never) : undefined));
    const components = new Map([[IdComponent, { id: "gate-1" }]]);
    const actor = {
      active: true,
      scene: { scene: { scene: {}, isActive: () => true } },
      getData: () => ({ components }),
      emit: jest.fn()
    };
    const gate = Object.assign(Object.create(GateComponent.prototype), {
      gameObject: actor,
      initialized: false,
      isConstructed: () => constructed,
      getData: () => ({}),
      emitNavigationUpdate: jest.fn(),
      applyCommand: jest.fn()
    });
    gate.init();
    const command: GameCommand = {
      type: ProbableWaffleGameCommandTypes.GateControl,
      tick: 1,
      playerNumber: 1,
      actorIds: ["gate-1"],
      action: "toggle"
    };
    commands.next(command);
    expect(gate.applyCommand).toHaveBeenCalledTimes(constructed ? 1 : 0);
    expect(bus.reportOutcome).toHaveBeenCalledWith(
      command,
      constructed ? "completed" : "rejected",
      constructed ? "applied" : "invalid_target",
      ["gate-1"]
    );
  });

  it("registers dynamic gate footprint offsets so open gates leave only their doorway passable", () => {
    const gateComponent = Object.assign(Object.create(GateComponent.prototype), {
      getFootprintTileOffsets: () => [
        { x: -1, y: 0 },
        { x: 0, y: 0 },
        { x: 1, y: 0 }
      ],
      getBlockingTileOffsets: () => [
        { x: -1, y: 0 },
        { x: 1, y: 0 }
      ]
    });
    const components = new Map([[GateComponent, gateComponent]]);
    const actor = {
      hasTransformComponent: true,
      x: 100,
      y: 200,
      getBounds: () => ({ left: 68, width: 64 }),
      getData: () => ({ components })
    } as unknown as Phaser.GameObjects.GameObject;
    const tilemap = {
      getTileAtWorldXY: () => ({ x: 5, y: 5 })
    } as unknown as Phaser.Tilemaps.Tilemap;

    expect(getTileCoordsUnderObject(tilemap, actor)).toEqual([
      { x: 4, y: 5 },
      { x: 5, y: 5 },
      { x: 6, y: 5 }
    ]);
    expect(getBlockingTileCoordsUnderObject(tilemap, actor)).toEqual([
      { x: 4, y: 5 },
      { x: 6, y: 5 }
    ]);
  });
});
