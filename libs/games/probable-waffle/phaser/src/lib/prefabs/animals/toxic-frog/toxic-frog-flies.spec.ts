import { EventEmitter } from "node:events";
import Phaser from "phaser";
import {
  AMBIENT_FLY_ANIM_KEY,
  isFlyWithinTongueReach,
  ToxicFrogFliesController,
  type ToxicFrogFliesHost
} from "./toxic-frog-flies";

interface MockFlySprite {
  x: number;
  y: number;
  depth: number;
  visible: boolean;
  scale: number;
  destroyed: boolean;
  setPosition: jest.Mock;
  setScale: jest.Mock;
  setDepth: jest.Mock;
  setVisible: jest.Mock;
  play: jest.Mock;
  destroy: jest.Mock;
}

function createFrogFliesFixture(overrides?: Partial<{ idle: boolean; visible: boolean }>) {
  const events = new EventEmitter();
  const sprites: MockFlySprite[] = [];
  const scene = {
    events,
    anims: {
      exists: jest.fn((key: string) => key === AMBIENT_FLY_ANIM_KEY)
    },
    add: {
      sprite: jest.fn((x: number, y: number) => {
        const sprite: MockFlySprite = {
          x,
          y,
          depth: 0,
          visible: true,
          scale: 1,
          destroyed: false,
          setPosition: jest.fn(function (this: MockFlySprite, nx: number, ny: number) {
            this.x = nx;
            this.y = ny;
            return this;
          }),
          setScale: jest.fn(function (this: MockFlySprite, value: number) {
            this.scale = value;
            return this;
          }),
          setDepth: jest.fn(function (this: MockFlySprite, value: number) {
            this.depth = value;
            return this;
          }),
          setVisible: jest.fn(function (this: MockFlySprite, value: boolean) {
            this.visible = value;
            return this;
          }),
          play: jest.fn().mockReturnThis(),
          destroy: jest.fn(function (this: MockFlySprite) {
            this.destroyed = true;
          })
        };
        sprites.push(sprite);
        return sprite;
      })
    }
  };

  let idle = overrides?.idle ?? true;
  let visible = overrides?.visible ?? true;
  let lastStrike: (() => void) | undefined;
  let lastComplete: (() => void) | undefined;

  const host: ToxicFrogFliesHost = {
    scene: scene as unknown as Phaser.Scene,
    getPosition: () => ({ x: 100, y: 200 }),
    getDepth: () => 50,
    isVisible: () => visible,
    isActive: () => true,
    setFlipX: jest.fn(),
    isIdle: () => idle,
    triggerTongueCatch: jest.fn((onStrike: () => void, onComplete: () => void) => {
      idle = false;
      lastStrike = onStrike;
      lastComplete = () => {
        idle = true;
        onComplete();
      };
    })
  };

  const controller = new ToxicFrogFliesController(host, {
    minFlies: 2,
    maxFlies: 2,
    random: () => 0.25
  });

  return {
    controller,
    host,
    scene,
    events,
    sprites,
    setVisible: (v: boolean) => {
      visible = v;
    },
    fireStrike: () => lastStrike?.(),
    fireComplete: () => lastComplete?.()
  };
}

describe("ToxicFrogFliesController", () => {
  it("evaluates tongue reach relative to the frog mouth", () => {
    expect(isFlyWithinTongueReach(100, 200, 120, 192)).toBe(true);
    expect(isFlyWithinTongueReach(100, 200, 82, 194)).toBe(true);
    expect(isFlyWithinTongueReach(100, 200, 102, 192)).toBe(false);
    expect(isFlyWithinTongueReach(100, 200, 145, 192)).toBe(false);
    expect(isFlyWithinTongueReach(100, 200, 120, 160)).toBe(false);
  });

  it("spawns animated flies, triggers frog tongue catch on reach, consumes and respawns the fly", () => {
    const f = createFrogFliesFixture();
    expect(f.controller.getTotalFlyCount()).toBe(2);
    expect(f.controller.getActiveFlyCount()).toBe(2);
    expect(f.sprites[0]!.play).toHaveBeenCalledWith(AMBIENT_FLY_ANIM_KEY);

    // Step until cooldown elapses and a fly orbits within tongue reach.
    for (let i = 0; i < 60 && (f.host.triggerTongueCatch as jest.Mock).mock.calls.length === 0; i++) {
      f.controller.step(150);
    }

    expect(f.host.triggerTongueCatch).toHaveBeenCalledTimes(1);
    expect(f.host.setFlipX).toHaveBeenCalled();

    // Frog tongue strike consumes the fly.
    f.fireStrike();
    expect(f.controller.getActiveFlyCount()).toBe(1);

    // Animation finishes and after respawn delay the fly returns.
    f.fireComplete();
    f.controller.step(9000);
    expect(f.controller.getActiveFlyCount()).toBe(2);
  });

  it("hides flies when frog is hidden by fog and destroys all sprites on cleanup", () => {
    const f = createFrogFliesFixture({ visible: false });
    f.controller.step(100);
    expect(f.sprites.every((sprite) => !sprite.visible)).toBe(true);

    f.controller.destroy();
    expect(f.sprites.every((sprite) => sprite.destroyed)).toBe(true);
    expect(f.controller.getTotalFlyCount()).toBe(0);
  });
});
