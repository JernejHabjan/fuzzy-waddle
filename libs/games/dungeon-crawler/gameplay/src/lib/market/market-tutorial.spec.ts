import { MarketInput } from "./market-input";
import { MarketTutorial } from "./market-tutorial";
import { MarketTutorialView } from "./market-tutorial-view";

const desktopCtx = { touch: false, promptVisible: false, mapUnlocked: false, hasTea: true };
const touchCtx = { touch: true, promptVisible: true, mapUnlocked: true, hasTea: false };

describe("MarketTutorial", () => {
  it("progresses through all controls in order and skips steps already performed", () => {
    const tutorial = new MarketTutorial();
    expect(tutorial.current(desktopCtx)?.id).toBe("move");
    expect(tutorial.current(desktopCtx)?.text).toContain("WASD");
    expect(tutorial.current(touchCtx)?.anchor).toBe("stick");

    expect(tutorial.recordMove(3)).toBe(false);
    expect(tutorial.current(desktopCtx)?.id).toBe("move");

    // Performing swing before move finishes should skip swing later.
    expect(tutorial.complete("swing")).toBe(false);
    expect(tutorial.recordMove(6)).toBe(false);
    expect(tutorial.current(desktopCtx)?.id).toBe("interact");
    expect(tutorial.current(desktopCtx)?.anchor).toBeUndefined();
    expect(tutorial.current(touchCtx)?.anchor).toBe("use");

    expect(tutorial.complete("interact")).toBe(false);
    // Swing was already done while moving, so we jump directly to dodge.
    expect(tutorial.current(desktopCtx)?.id).toBe("dodge");
    expect(tutorial.current(touchCtx)?.anchor).toBe("dodge");

    expect(tutorial.complete("dodge")).toBe(false);
    expect(tutorial.current(desktopCtx)?.id).toBe("tea");
    expect(tutorial.current(touchCtx)?.text).toContain("Refill tea");

    expect(tutorial.advance()).toBe(false);
    expect(tutorial.current(desktopCtx)?.id).toBe("map");
    expect(tutorial.current(desktopCtx)?.text).toContain("unlocks after delivery");
    expect(tutorial.current(touchCtx)?.text).toContain("pin landmarks");

    expect(tutorial.advance()).toBe(false);
    expect(tutorial.current(desktopCtx)?.id).toBe("pause");

    expect(tutorial.advance()).toBe(true);
    expect(tutorial.isDone).toBe(true);
    expect(tutorial.current(desktopCtx)).toBeUndefined();
  });

  it("supports skipping and replaying via reset", () => {
    const tutorial = new MarketTutorial();
    tutorial.skip();
    expect(tutorial.isDone).toBe(true);
    expect(tutorial.current(desktopCtx)).toBeUndefined();

    tutorial.reset(false);
    expect(tutorial.isDone).toBe(false);
    expect(tutorial.current(desktopCtx)?.id).toBe("move");
    expect(tutorial.index()).toBe(1);
  });

  it("keeps Skip pointer press and release over the canvas from firing an attack", () => {
    const host = document.createElement("div");
    const canvas = document.createElement("canvas");
    host.append(canvas);
    const makeAnchor = () => document.createElement("button");
    const skip = jest.fn();
    const view = new MarketTutorialView(
      host,
      {
        stick: makeAnchor(),
        use: makeAnchor(),
        attack: makeAnchor(),
        dodge: makeAnchor(),
        tea: makeAnchor(),
        map: makeAnchor(),
        pause: makeAnchor()
      },
      { skip, advance: jest.fn() }
    );
    const input = new MarketInput(
      canvas,
      document.createElement("div"),
      document.createElement("span"),
      document.createElement("span"),
      document.createElement("div"),
      jest.fn(),
      jest.fn()
    );
    try {
      input.setEnabled(true);
      const tutorial = new MarketTutorial();
      view.render(tutorial.current(desktopCtx), 1, tutorial.total, false, false);
      const skipButton = view.root.querySelector<HTMLButtonElement>(".market-tutorial-skip");
      expect(skipButton).not.toBeNull();

      const down = new MouseEvent("pointerdown", { bubbles: true, button: 0 });
      Object.assign(down, { pointerType: "mouse", pointerId: 1 });
      skipButton!.dispatchEvent(down);

      const up = new MouseEvent("pointerup", { bubbles: true, button: 0 });
      Object.assign(up, { pointerType: "mouse", pointerId: 1 });
      canvas.dispatchEvent(up);

      expect(input.read((point) => point).attack).toBe(false);
      skipButton!.click();
      expect(skip).toHaveBeenCalledTimes(1);
    } finally {
      input.destroy();
      view.destroy();
    }
  });
});
