import Phaser from "phaser";
import { SharkWake } from "./shark-wake";

function fixture() {
  const events = new Phaser.Events.EventEmitter();
  const graphics = {
    setDepth: jest.fn().mockReturnThis(),
    clear: jest.fn().mockReturnThis(),
    lineStyle: jest.fn().mockReturnThis(),
    beginPath: jest.fn().mockReturnThis(),
    moveTo: jest.fn().mockReturnThis(),
    lineTo: jest.fn().mockReturnThis(),
    strokePath: jest.fn().mockReturnThis(),
    destroy: jest.fn()
  };
  const scene = { events, add: { graphics: () => graphics } };
  const shark = Object.assign(new Phaser.Events.EventEmitter(), { scene, x: 100, y: 120, active: true, visible: true });
  const tile = { x: 3, y: 4 };
  const getWaterTile = jest.fn(() => tile);
  const isRevealed = jest.fn(() => true);
  new SharkWake(shark as unknown as Phaser.GameObjects.Sprite, getWaterTile, isRevealed);

  return { events, graphics, shark, isRevealed, update: (time: number) => events.emit(Phaser.Scenes.Events.POST_UPDATE, time) };
}

it("leaves a fading wake in water after movement and stops drawing it at rest", () => {
  const { graphics, shark, update } = fixture();
  update(0);
  expect(graphics.strokePath).not.toHaveBeenCalled();

  shark.x += 8;
  update(40);
  expect(graphics.strokePath).toHaveBeenCalledTimes(1);

  update(160);
  expect(graphics.lineStyle.mock.lastCall?.[2]).toBeLessThan(0.68);
  update(700);
  expect(graphics.strokePath).toHaveBeenCalledTimes(2);
  expect(graphics.clear).toHaveBeenCalledTimes(3);
});

it("clears the wake in fog and never connects a teleport or leaks updates after destruction", () => {
  const { events, graphics, shark, isRevealed, update } = fixture();
  update(0);
  shark.y += 8;
  update(40);
  isRevealed.mockReturnValue(false);
  shark.y += 8;
  update(60);
  expect(graphics.clear).toHaveBeenCalledTimes(2);
  expect(graphics.strokePath).toHaveBeenCalledTimes(1);

  isRevealed.mockReturnValue(true);
  update(80);
  shark.x += 160;
  update(100);
  expect(graphics.strokePath).toHaveBeenCalledTimes(1);

  shark.emit(Phaser.GameObjects.Events.DESTROY);
  expect(events.listenerCount(Phaser.Scenes.Events.POST_UPDATE)).toBe(0);
  events.emit(Phaser.Scenes.Events.SHUTDOWN);
  expect(graphics.destroy).toHaveBeenCalledTimes(1);
});
