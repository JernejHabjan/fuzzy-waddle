import { ViewportGestureController } from "./viewport-gestures";

function pointerEvent(overrides: Partial<PointerEvent> = {}): PointerEvent {
  return {
    pointerId: 1,
    pointerType: "touch",
    button: 0,
    clientX: 100,
    clientY: 100,
    currentTarget: null,
    ...overrides
  } as PointerEvent;
}

describe("ViewportGestureController", () => {
  it("fires tap when a single pointer releases within the drag threshold", () => {
    const onTap = jest.fn();
    const onPan = jest.fn();
    const onZoom = jest.fn();
    const controller = new ViewportGestureController({ onTap, onPan, onZoom });

    controller.onPointerDown(pointerEvent({ clientX: 100, clientY: 100 }));
    controller.onPointerMove(pointerEvent({ clientX: 103, clientY: 104 }));
    const up = pointerEvent({ clientX: 103, clientY: 104 });
    controller.onPointerUp(up);

    expect(onTap).toHaveBeenCalledWith(up);
    expect(onPan).not.toHaveBeenCalled();
    expect(onZoom).not.toHaveBeenCalled();
  });

  it("pans camera on drag and suppresses tile tap on release", () => {
    const onTap = jest.fn();
    const onPan = jest.fn();
    const onZoom = jest.fn();
    const controller = new ViewportGestureController({ onTap, onPan, onZoom });

    controller.onPointerDown(pointerEvent({ clientX: 100, clientY: 100 }));
    controller.onPointerMove(pointerEvent({ clientX: 120, clientY: 115 }));
    controller.onPointerMove(pointerEvent({ clientX: 130, clientY: 125 }));
    controller.onPointerUp(pointerEvent({ clientX: 130, clientY: 125 }));

    expect(onTap).not.toHaveBeenCalled();
    expect(onPan).toHaveBeenNthCalledWith(1, 20, 15);
    expect(onPan).toHaveBeenNthCalledWith(2, 10, 10);
    expect(onZoom).not.toHaveBeenCalled();
  });

  it("zooms in when pinching fingers apart and never triggers a tap on release", () => {
    const onTap = jest.fn();
    const onPan = jest.fn();
    const onZoom = jest.fn();
    const controller = new ViewportGestureController({ onTap, onPan, onZoom });

    controller.onPointerDown(pointerEvent({ pointerId: 1, clientX: 100, clientY: 100 }));
    controller.onPointerDown(pointerEvent({ pointerId: 2, clientX: 200, clientY: 100 }));
    controller.onPointerMove(pointerEvent({ pointerId: 2, clientX: 260, clientY: 100 }));
    controller.onPointerUp(pointerEvent({ pointerId: 2, clientX: 260, clientY: 100 }));
    controller.onPointerUp(pointerEvent({ pointerId: 1, clientX: 100, clientY: 100 }));

    expect(onZoom).toHaveBeenCalledWith(expect.any(Number));
    expect(onZoom.mock.calls[0]?.[0]).toBeLessThan(0);
    expect(onTap).not.toHaveBeenCalled();
  });

  it("zooms out when pinching fingers together", () => {
    const onZoom = jest.fn();
    const controller = new ViewportGestureController({ onTap: jest.fn(), onPan: jest.fn(), onZoom });

    controller.onPointerDown(pointerEvent({ pointerId: 1, clientX: 100, clientY: 100 }));
    controller.onPointerDown(pointerEvent({ pointerId: 2, clientX: 260, clientY: 100 }));
    controller.onPointerMove(pointerEvent({ pointerId: 2, clientX: 200, clientY: 100 }));

    expect(onZoom.mock.calls[0]?.[0]).toBeGreaterThan(0);
  });

  it("ignores non-primary mouse buttons", () => {
    const onTap = jest.fn();
    const controller = new ViewportGestureController({ onTap, onPan: jest.fn(), onZoom: jest.fn() });

    controller.onPointerDown(pointerEvent({ pointerType: "mouse", button: 2 }));
    controller.onPointerUp(pointerEvent({ pointerType: "mouse", button: 2 }));

    expect(onTap).not.toHaveBeenCalled();
  });
});
