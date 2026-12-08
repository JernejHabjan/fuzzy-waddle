import { RestartGame } from "../restart-game";

it("does not restart a match for an observer", () => {
  const restart = jest.fn();
  const stop = jest.fn();
  const owner = Object.create(RestartGame.prototype) as RestartGame;
  Reflect.set(owner, "scene", { isSpectator: true, baseGameData: {}, scene: { restart } });
  Reflect.set(owner, "hud", { scene: { stop } });
  Reflect.get(owner, "onRestartGame").call(owner);
  expect(restart).not.toHaveBeenCalled();
  expect(stop).not.toHaveBeenCalled();
});
