import { MarketInput } from "./market-input";

describe("Market touch controls", () => {
  it("repeats a held swing, keeps movement through a drag release, and clears both on pause", () => {
    const time = jest.spyOn(performance, "now").mockReturnValue(0);
    const stick = document.createElement("div");
    const actions = document.createElement("div");
    const swing = document.createElement("button");
    swing.dataset["action"] = "attack";
    actions.append(swing);
    swing.setPointerCapture = stick.setPointerCapture = jest.fn();
    const input = new MarketInput(
      document.createElement("canvas"),
      stick,
      document.createElement("span"),
      document.createElement("span"),
      actions,
      jest.fn(),
      jest.fn()
    );
    const send = (target: HTMLElement, type: string, id: number, x: number) => {
      const event = new MouseEvent(type, { bubbles: true, clientX: x });
      target.dispatchEvent(Object.assign(event, { pointerId: id }));
    };
    const read = () => input.read((point) => point);
    try {
      input.setEnabled(true);
      send(stick, "pointerdown", 1, 0);
      send(stick, "pointermove", 1, 50);
      send(swing, "pointerdown", 2, 60);
      expect(read()).toMatchObject({ moveX: 1, attack: false });
      time.mockReturnValue(200);
      expect(read().attack).toBe(true);
      send(swing, "pointermove", 2, 20);
      expect(read().attack).toBe(false);
      send(swing, "pointerup", 2, 20);
      expect(read()).toMatchObject({ moveX: 1, attack: true, aimX: -40 });
      expect(read()).toMatchObject({ moveX: 1, attack: false, aimX: 0 });
      input.setEnabled(false);
      expect(read()).toMatchObject({ moveX: 0, attack: false });
    } finally {
      input.destroy();
      time.mockRestore();
    }
  });
});
