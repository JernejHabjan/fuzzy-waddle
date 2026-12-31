import type { ActorActionSetup } from "../actor-action-setup";
import { createActionSetupCollector, paginateActorActions } from "../actor-action-pagination";

function makeAction(title: string): ActorActionSetup {
  return {
    visible: true,
    tooltipInfo: {
      title,
      description: title,
      iconKey: "gui",
      iconFrame: "action_icons/hand.png",
      iconOrigin: { x: 0.5, y: 0.5 }
    }
  };
}

describe("actor action pagination", () => {
  it("keeps every action reachable in a 4×3 grid with a fixed Delete slot", () => {
    const actions = Array.from({ length: 14 }, (_, index) => makeAction(`Action ${index + 1}`));
    const onSelectPage = jest.fn();
    const first = paginateActorActions(actions, 0, 11, onSelectPage);
    const second = paginateActorActions(actions, 1, 11, onSelectPage);
    expect(first.slots).toHaveLength(11);
    expect(second.slots).toHaveLength(11);
    expect(first.slots[10]?.tooltipInfo?.title).toBe("More Actions");
    expect(second.slots[10]?.tooltipInfo?.title).toBe("Back");
    expect([...first.slots.slice(0, 10), ...second.slots.slice(0, 10)].filter(Boolean)).toEqual(actions);
  });
  it("returns all actions directly without a page button when they fit in the non-delete slots", () => {
    const actions = Array.from({ length: 8 }, (_, index) => makeAction(`Action ${index + 1}`));
    const onSelectPage = jest.fn();

    const result = paginateActorActions(actions, 0, 8, onSelectPage);

    expect(result.page).toBe(0);
    expect(result.slots).toHaveLength(8);
    expect(result.slots.map((slot) => slot?.tooltipInfo?.title)).toEqual(
      actions.map((action) => action.tooltipInfo?.title)
    );
  });

  it("paginates 9 non-delete actions across two pages without overflowing into the Delete slot", () => {
    const actions = [
      makeAction("Attack"),
      makeAction("Move"),
      makeAction("Stop"),
      makeAction("Patrol"),
      makeAction("Hold Position"),
      makeAction("Heal"),
      makeAction("Surströmming"),
      makeAction("Gather"),
      makeAction("Build")
    ];
    const onSelectPage = jest.fn();

    const page0 = paginateActorActions(actions, 0, 8, onSelectPage);
    expect(page0.page).toBe(0);
    expect(page0.slots).toHaveLength(8);
    expect(page0.slots.slice(0, 7).map((slot) => slot?.tooltipInfo?.title)).toEqual([
      "Attack",
      "Move",
      "Stop",
      "Patrol",
      "Hold Position",
      "Heal",
      "Surströmming"
    ]);
    expect(page0.slots[7]?.tooltipInfo?.title).toBe("More Actions");
    page0.slots[7]?.action?.();
    expect(onSelectPage).toHaveBeenCalledWith(1);

    const page1 = paginateActorActions(actions, 1, 8, onSelectPage);
    expect(page1.page).toBe(1);
    expect(page1.slots).toHaveLength(8);
    expect(page1.slots[0]?.tooltipInfo?.title).toBe("Gather");
    expect(page1.slots[1]?.tooltipInfo?.title).toBe("Build");
    expect(page1.slots[2]).toBeUndefined();
    expect(page1.slots[7]?.tooltipInfo?.title).toBe("Back");
    page1.slots[7]?.action?.();
    expect(onSelectPage).toHaveBeenCalledWith(0);
  });

  it("clamps out-of-range page numbers and collects action setups cleanly", () => {
    const collected: ActorActionSetup[] = [];
    const collector = createActionSetupCollector(collected, 9);
    for (let i = 0; i < 10; i++) {
      collector[i]!.setup(makeAction(`A${i}`));
    }

    const result = paginateActorActions(collected, 99, 8, jest.fn());
    expect(result.page).toBe(1);
    expect(result.slots[7]?.tooltipInfo?.title).toBe("Back");
  });
});
