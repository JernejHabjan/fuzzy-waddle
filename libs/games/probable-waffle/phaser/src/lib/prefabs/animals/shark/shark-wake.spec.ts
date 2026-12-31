import Phaser from "phaser";
import { SharkWake, type WaterWakeOptions } from "./shark-wake";

function makeMockSprite() {
  return {
    x: 0,
    y: 0,
    frame: "",
    angle: 0,
    alpha: 1,
    scale: 1,
    visible: false,
    setOrigin: jest.fn().mockReturnThis(),
    setScale: jest.fn(function (this: { scale: number }, scale: number) {
      this.scale = scale;
      return this;
    }),
    setDepth: jest.fn().mockReturnThis(),
    setPosition: jest.fn(function (this: { x: number; y: number }, x: number, y: number) {
      this.x = x;
      this.y = y;
      return this;
    }),
    setFrame: jest.fn(function (this: { frame: string }, frame: string) {
      this.frame = frame;
      return this;
    }),
    setAngle: jest.fn(function (this: { angle: number }, angle: number) {
      this.angle = angle;
      return this;
    }),
    setAlpha: jest.fn(function (this: { alpha: number }, alpha: number) {
      this.alpha = alpha;
      return this;
    }),
    setVisible: jest.fn(function (this: { visible: boolean }, visible: boolean) {
      this.visible = visible;
      return this;
    }),
    destroy: jest.fn()
  };
}

function fixture(options?: WaterWakeOptions) {
  const events = new Phaser.Events.EventEmitter();
  const sprites: Array<ReturnType<typeof makeMockSprite>> = [];
  const scene = {
    events,
    add: {
      sprite: jest.fn(() => {
        const sprite = makeMockSprite();
        sprites.push(sprite);
        return sprite;
      })
    }
  };
  const shark = Object.assign(new Phaser.Events.EventEmitter(), { scene, x: 100, y: 120, active: true, visible: true });
  const tile = { x: 3, y: 4 };
  const getWaterTile = jest.fn(() => tile);
  const isRevealed = jest.fn(() => true);
  new SharkWake(shark as unknown as Phaser.GameObjects.Sprite, getWaterTile, isRevealed, options);

  return { events, sprites, shark, isRevealed, update: (time: number) => events.emit(Phaser.Scenes.Events.POST_UPDATE, time) };
}

it("leaves an animated fading foam wake anchored at the rear of the actor and hides it at rest", () => {
  const { sprites, shark, update } = fixture();
  update(0);
  expect(sprites).toHaveLength(0);

  shark.x += 8;
  update(40);
  expect(sprites).toHaveLength(1);
  expect(sprites[0].visible).toBe(true);
  expect(sprites[0].frame).toBe("Shark/foam/foam1.png");
  expect(sprites[0].angle).toBe(180);
  // Anchored behind current position (108 - 5 = 103), not behind previous (100).
  expect(sprites[0].x).toBe(103);
  expect(sprites[0].y).toBe(118);
  expect(sprites[0].alpha).toBeCloseTo(0.52);
  const initialAlpha = sprites[0].alpha;

  update(300);
  expect(sprites[0].frame).toBe("Shark/foam/foam2.png");
  expect(sprites[0].alpha).toBeLessThan(initialAlpha);

  update(600);
  expect(sprites[0].frame).toBe("Shark/foam/foam3.png");

  update(700);
  expect(sprites[0].visible).toBe(false);
});

it("supports scaled boat wake options and diagonal foam frames", () => {
  const { sprites, shark, update } = fixture({ spacing: 14, scale: 2, backOffset: 22, waterlineOffsetY: 8 });
  update(0);
  shark.x += 10;
  shark.y += 10;
  update(40);
  expect(sprites[0].frame).toBe("Shark/foam/foam_diagonal1.png");
  expect(sprites[0].angle).toBe(180);
  expect(sprites[0].scale).toBe(2);
  expect(sprites[0].x).toBeCloseTo(110 - Math.SQRT1_2 * 22);
  expect(sprites[0].y).toBeCloseTo(138 - Math.SQRT1_2 * 22);
});

it("clears the wake in fog and never connects a teleport or leaks updates after destruction", () => {
  const { events, sprites, shark, isRevealed, update } = fixture();
  update(0);
  shark.y += 8;
  update(40);
  expect(sprites[0].visible).toBe(true);
  expect(sprites[0].frame).toBe("Shark/foam/foam1.png");
  expect(sprites[0].angle).toBe(-90);

  isRevealed.mockReturnValue(false);
  shark.y += 8;
  update(60);
  expect(sprites[0].visible).toBe(false);

  isRevealed.mockReturnValue(true);
  update(80);
  shark.x += 160;
  update(100);
  expect(sprites[0].visible).toBe(false);

  shark.emit(Phaser.GameObjects.Events.DESTROY);
  expect(events.listenerCount(Phaser.Scenes.Events.POST_UPDATE)).toBe(0);
  events.emit(Phaser.Scenes.Events.SHUTDOWN);
  expect(sprites[0].destroy).toHaveBeenCalledTimes(1);
});
