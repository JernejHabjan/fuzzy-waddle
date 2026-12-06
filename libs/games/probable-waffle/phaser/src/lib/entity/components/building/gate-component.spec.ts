import { Subject } from "rxjs";
import { ProbableWaffleGameCommandTypes, type GameCommand } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { GateComponent } from "./gate-component";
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
});
