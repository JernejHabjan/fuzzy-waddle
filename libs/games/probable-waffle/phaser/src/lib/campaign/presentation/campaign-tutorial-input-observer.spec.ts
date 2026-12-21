import { BehaviorSubject, Subject } from "rxjs";
import type { CampaignMissionRuntimeState, GameCommand } from "@fuzzy-waddle/probable-waffle-protocol";
import { OrderType } from "../../ai/order-type";
import type { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import type { CampaignCinematicViewState } from "./campaign-cinematic-presentation.service";
import {
  CampaignTutorialInputObserver,
  classifyTutorialCommandAction
} from "./campaign-tutorial-input-observer";

jest.mock("../../data/scene-data", () => ({
  getCurrentPlayerNumber: jest.fn(),
  getSelectedActors: jest.fn(),
  listenToSelectionEvents: jest.fn()
}));

jest.mock("../../world/services/scene-component-helpers", () => ({
  getSceneComponent: jest.fn(),
  getSceneService: jest.fn()
}));

describe("CampaignTutorialInputObserver", () => {
  const { getCurrentPlayerNumber, getSelectedActors, listenToSelectionEvents } = require("../../data/scene-data");
  const { getSceneComponent, getSceneService } = require("../../world/services/scene-component-helpers");

  let command$: Subject<GameCommand>;
  let selection$: Subject<unknown>;
  let subgroupActivated$: Subject<{ index: number; source: "tab" | "portrait" }>;
  let groupedActors$: BehaviorSubject<unknown[][]>;
  let view$: BehaviorSubject<CampaignCinematicViewState>;
  let seen: Set<string>;
  let markPromptSeen: jest.Mock;
  let presentLocalTutorialHint: jest.Mock;
  let clearLocalTutorialHint: jest.Mock;
  let observer: CampaignTutorialInputObserver;
  const dummyState = {} as CampaignMissionRuntimeState;

  beforeEach(() => {
    command$ = new Subject<GameCommand>();
    selection$ = new Subject<unknown>();
    subgroupActivated$ = new Subject<{ index: number; source: "tab" | "portrait" }>();
    groupedActors$ = new BehaviorSubject<unknown[][]>([]);
    view$ = new BehaviorSubject<CampaignCinematicViewState>({
      active: false,
      canAcknowledge: false,
      letterbox: false,
      uiSuppressed: false,
      skipMode: "hold",
      skipProgress: 0,
      dialogueLog: []
    });
    seen = new Set<string>();

    (getCurrentPlayerNumber as jest.Mock).mockReturnValue(1);
    (getSelectedActors as jest.Mock).mockReturnValue([]);
    (listenToSelectionEvents as jest.Mock).mockReturnValue(selection$.asObservable());
    (getSceneService as jest.Mock).mockImplementation((_scene: unknown, service: { name?: string }) =>
      service?.name === "CommandBusService" ? { command$: command$.asObservable() } : undefined
    );
    (getSceneComponent as jest.Mock).mockReturnValue({
      subgroupActivated$: subgroupActivated$.asObservable(),
      groupedActors$: groupedActors$.asObservable(),
      get hasMultipleGroups() {
        return groupedActors$.value.length > 1;
      }
    });

    markPromptSeen = jest.fn((action: string) => {
      seen.add(action);
    });
    presentLocalTutorialHint = jest.fn().mockReturnValue(true);
    clearLocalTutorialHint = jest.fn();

    observer = new CampaignTutorialInputObserver(
      {} as ProbableWaffleScene,
      {
        markPromptSeen,
        hasSeenPrompt: (action) => seen.has(action),
        resolvePrompt: (action) => ({
          action,
          mode: "keyboard-mouse",
          text: "Press Tab or left-click an unhighlighted portrait to switch subgroups",
          collapsed: false
        })
      },
      {
        presentLocalTutorialHint,
        clearLocalTutorialHint,
        view$: view$.asObservable()
      },
      () => dummyState,
      true
    );
    observer.start();
  });

  afterEach(() => {
    observer.destroy();
  });

  it("classifies move, attack-move, and direct-attack commands distinctly", () => {
    expect(
      classifyTutorialCommandAction({
        type: "MOVE",
        playerNumber: 1,
        actorIds: ["a1"],
        tileVec3: { x: 1, y: 1, z: 0 },
        worldVec3: { x: 10, y: 10, z: 0 },
        tick: 1
      } as GameCommand)
    ).toBe("command.move");

    expect(
      classifyTutorialCommandAction({
        type: "ACTOR_ACTION",
        playerNumber: 1,
        actorIds: ["a1"],
        orderType: OrderType.Attack,
        tileVec3: { x: 2, y: 2, z: 0 },
        tick: 2
      } as GameCommand)
    ).toBe("command.attackMove");

    expect(
      classifyTutorialCommandAction(
        {
          type: "ACTOR_ACTION",
          playerNumber: 1,
          actorIds: ["a1"],
          targetObjectIds: ["enemy-1"],
          tick: 3
        } as GameCommand,
        (id) => id === "enemy-1"
      )
    ).toBe("command.attackDirect");

    // Right-clicking a friendly unit or resource is not a direct attack
    expect(
      classifyTutorialCommandAction(
        {
          type: "ACTOR_ACTION",
          playerNumber: 1,
          actorIds: ["a1"],
          targetObjectIds: ["friendly-1"],
          tick: 4
        } as GameCommand,
        () => false
      )
    ).toBeUndefined();
  });

  it("marks local player commands seen and ignores other players' commands", () => {
    command$.next({
      type: "MOVE",
      playerNumber: 2,
      actorIds: ["ai-1"],
      tileVec3: { x: 1, y: 1, z: 0 },
      worldVec3: { x: 10, y: 10, z: 0 },
      tick: 1
    } as GameCommand);
    expect(markPromptSeen).not.toHaveBeenCalled();

    command$.next({
      type: "MOVE",
      playerNumber: 1,
      actorIds: ["p1"],
      tileVec3: { x: 1, y: 1, z: 0 },
      worldVec3: { x: 10, y: 10, z: 0 },
      tick: 2
    } as GameCommand);
    expect(markPromptSeen).toHaveBeenCalledWith("command.move", dummyState);
  });

  it("shows the subgroup hint only for mixed selections and retries once active dialogue clears", () => {
    presentLocalTutorialHint.mockReturnValueOnce(false).mockReturnValueOnce(true);

    groupedActors$.next([[{ name: "Worker" }]]);
    expect(presentLocalTutorialHint).not.toHaveBeenCalled();

    // Mixed selection while authored narrator line is still visible -> deferred
    groupedActors$.next([[{ name: "Magician" }], [{ name: "Worker" }]]);
    expect(presentLocalTutorialHint).toHaveBeenCalledTimes(1);

    // Once active dialogue clears, hint displays cleanly
    view$.next({ ...view$.value, active: false, subtitle: undefined });
    expect(presentLocalTutorialHint).toHaveBeenCalledTimes(2);
    expect(presentLocalTutorialHint).toHaveBeenLastCalledWith(
      "local-subgroup-hint",
      "Press Tab or left-click an unhighlighted portrait to switch subgroups"
    );

    subgroupActivated$.next({ index: 1, source: "portrait" });
    expect(markPromptSeen).toHaveBeenCalledWith("selection.subgroup", dummyState);
    expect(clearLocalTutorialHint).toHaveBeenCalledWith("local-subgroup-hint");

    // Once seen, re-selecting a mixed group does not show the hint again
    groupedActors$.next([[{ name: "Magician" }], [{ name: "Worker" }]]);
    expect(presentLocalTutorialHint).toHaveBeenCalledTimes(2);
  });

  it("unsubscribes and clears hints on destroy", () => {
    observer.destroy();
    clearLocalTutorialHint.mockClear();
    markPromptSeen.mockClear();

    command$.next({
      type: "MOVE",
      playerNumber: 1,
      actorIds: ["p1"],
      tileVec3: { x: 1, y: 1, z: 0 },
      worldVec3: { x: 10, y: 10, z: 0 },
      tick: 5
    } as GameCommand);
    expect(markPromptSeen).not.toHaveBeenCalled();
  });
});
