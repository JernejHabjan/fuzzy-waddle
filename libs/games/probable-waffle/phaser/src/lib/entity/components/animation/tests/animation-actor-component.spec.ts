import type Phaser from "phaser";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import type { ActorAnimationsDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/actor-animations-definition";
import { Subject } from "rxjs";
import { OrderType } from "../../../../ai/order-type";
import { getActorComponent } from "../../../../data/actor-component";
import { onObjectReady } from "../../../../data/game-object-helper";
import { AttackComponent } from "../../combat/components/attack-component";
import { HealthComponent } from "../../combat/components/health-component";
import { ActorTranslateComponent } from "../../movement/actor-translate-component";
import { GathererComponent } from "../../resource/gatherer-component";
import { AnimationActorComponent } from "../animation-actor-component";

jest.mock("phaser", () => {
  const { EventEmitter } = jest.requireActual<{ default: typeof Phaser }>("phaser").default.Events;

  class MockSprite extends EventEmitter {
    anims = { isPlaying: false };
    flipX = false;
    setFlipX = jest.fn((value: boolean) => {
      this.flipX = value;
      return this;
    });
    play = jest.fn(() => {
      this.anims.isPlaying = true;
      return this;
    });
  }

  class MockContainer extends EventEmitter {
    private readonly children: unknown[] = [];
    getAll = () => this.children;
  }

  const phaser = {
    Events: { EventEmitter },
    GameObjects: {
      Sprite: MockSprite,
      Container: MockContainer,
      Events: { DESTROY: "destroy" }
    }
  };
  return { ...phaser, default: phaser };
});

jest.mock("../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../data/game-object-helper", () => ({ onObjectReady: jest.fn() }));
jest.mock("../../combat/components/health-component", () => ({
  HealthComponent: class {
    static KilledEvent = "killed";
  }
}));
jest.mock("../../combat/components/attack-component", () => ({ AttackComponent: class {} }));
jest.mock("../../movement/actor-translate-component", () => ({ ActorTranslateComponent: class {} }));
jest.mock("../../resource/gatherer-component", () => ({ GathererComponent: class {} }));
jest.mock("../../owner-component", () => ({ OwnerComponent: class {} }));
jest.mock("../../../../world/services/team-color-texture.service", () => ({
  getOrCreateTeamColorAnimationKey: jest.fn((_scene: unknown, key: string) => key)
}));
jest.mock("@fuzzy-waddle/environments/environment", () => ({ environment: { production: true } }));

const animationsDefinition: ActorAnimationsDefinition = {
  defaultDirection: "south",
  animations: {
    [AnimationType.Idle]: { south: { key: "mage_idle_s" }, east: { key: "mage_idle_e" } },
    [AnimationType.Walk]: { south: { key: "mage_walk_s" }, east: { key: "mage_walk_e" } },
    [AnimationType.Cast]: { south: { key: "mage_cast_s" }, east: { key: "mage_cast_e" } },
    [AnimationType.Build]: { south: { key: "mage_build_s" } },
    GazeAttack: { south: { key: "medusa_gaze_s" }, east: { key: "medusa_gaze_e" } }
  }
};

function createFixture(options?: {
  definition?: ActorAnimationsDefinition;
  attackComponent?: {
    currentAttack?: { animationType?: string } | null;
    getAttacks?: () => { animationType?: string }[];
  };
}) {
  const PhaserMock = jest.requireMock<typeof Phaser>("phaser");
  const sprite = new (PhaserMock.GameObjects.Sprite as unknown as new () => {
    anims: { isPlaying: boolean };
    play: jest.Mock;
    setFlipX: jest.Mock;
    once: (event: string, fn: () => void) => void;
    off: (event: string, fn: () => void) => void;
    emit: (event: string) => boolean;
    listenerCount: (event: string) => number;
    scene: object;
    name: string;
  })();
  sprite.scene = {};
  sprite.name = "Mage";

  const onDirectionChanged = new Subject<"south" | "east">();
  jest.mocked(getActorComponent).mockImplementation((_actor, token) => {
    if (token === ActorTranslateComponent) return { onDirectionChanged } as never;
    if (token === HealthComponent) return { killed: false } as never;
    if (token === AttackComponent) return options?.attackComponent as never;
    if (token === GathererComponent) return undefined;
    return undefined;
  });

  const component = new AnimationActorComponent(
    sprite as unknown as Phaser.GameObjects.GameObject,
    options?.definition ?? animationsDefinition
  );
  const ready = jest.mocked(onObjectReady).mock.calls.at(-1);
  if (!ready) throw new Error("missing onObjectReady callback");
  ready[1].call(ready[2]);

  return { sprite, component, onDirectionChanged };
}

beforeEach(() => jest.clearAllMocks());

describe("AnimationActorComponent", () => {
  it("forces repeat: 0 for one-time cast animations and returns to Idle without forwarding cast options", () => {
    const { sprite, component } = createFixture();
    const onComplete = jest.fn();
    sprite.play.mockClear();

    component.playCustomAnimation(AnimationType.Cast, { forceRestart: true, onComplete });

    expect(sprite.play).toHaveBeenCalledWith({ key: "mage_cast_s", repeat: 0 });

    sprite.emit("animationcomplete");

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(sprite.play).toHaveBeenLastCalledWith({ key: "mage_idle_s" });

    sprite.emit("animationcomplete");
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("returns custom spell animations with returnToIdle to Idle even after turning mid-cast", () => {
    const { sprite, component, onDirectionChanged } = createFixture();
    sprite.play.mockClear();

    component.playCustomAnimation("GazeAttack", { forceRestart: true, repeat: 0, returnToIdle: true });
    expect(sprite.play).toHaveBeenLastCalledWith({ key: "medusa_gaze_s", repeat: 0 });

    onDirectionChanged.next("east");
    expect(sprite.play).toHaveBeenLastCalledWith({ key: "medusa_gaze_e", repeat: 0 });
    expect(sprite.listenerCount("animationcomplete")).toBe(1);

    sprite.emit("animationcomplete");
    expect(sprite.play).toHaveBeenLastCalledWith({ key: "mage_idle_e" });
  });

  it("clears prior animationcomplete listeners when an active cast is interrupted by movement", () => {
    const { sprite, component } = createFixture();
    const onComplete = jest.fn();
    sprite.play.mockClear();

    component.playCustomAnimation(AnimationType.Cast, {
      forceRestart: true,
      repeat: 0,
      returnToIdle: true,
      onComplete
    });
    component.playOrderAnimation(OrderType.Move);

    expect(sprite.listenerCount("animationcomplete")).toBe(1);

    sprite.emit("animationcomplete");

    expect(onComplete).not.toHaveBeenCalled();
    expect(sprite.play).toHaveBeenLastCalledWith({ key: "mage_walk_s" });
  });

  it("preserves looping options for continuous order animations like Build", () => {
    const { sprite, component } = createFixture();
    sprite.play.mockClear();

    component.playOrderAnimation(OrderType.Build, { repeat: -1 });

    expect(sprite.play).toHaveBeenCalledWith({ key: "mage_build_s", repeat: -1 });
  });

  it("falls back to the new idle when a look drops the current attack animation", () => {
    const { sprite, component } = createFixture();
    component.playCustomAnimation(AnimationType.Cast);
    component.swapAnimationSet({
      [AnimationType.Idle]: { south: { key: "unarmed_idle_s" } }
    });

    expect(sprite.play).toHaveBeenLastCalledWith({ key: "unarmed_idle_s" });
    expect(sprite.listenerCount("animationcomplete")).toBe(1);
  });

  it("prefers Dig animation in playDigOrAttackAnimation when defined", () => {
    const { sprite, component } = createFixture({
      definition: {
        ...animationsDefinition,
        animations: {
          ...animationsDefinition.animations,
          [AnimationType.Dig]: { south: { key: "worker_dig_s" } },
          [AnimationType.Slash]: { south: { key: "worker_melee_s" } }
        }
      },
      attackComponent: {
        currentAttack: { animationType: AnimationType.Slash }
      }
    });
    sprite.play.mockClear();

    component.playDigOrAttackAnimation({ repeat: -1, returnToIdle: false });

    expect(sprite.play).toHaveBeenCalledWith({ key: "worker_dig_s", repeat: -1 });
  });

  it("falls back to the actor's attack animation in playDigOrAttackAnimation when Dig is unavailable", () => {
    const { sprite, component } = createFixture({
      definition: {
        ...animationsDefinition,
        animations: {
          ...animationsDefinition.animations,
          [AnimationType.Slash]: { south: { key: "knight_melee_s" } }
        }
      },
      attackComponent: {
        currentAttack: { animationType: AnimationType.Slash }
      }
    });
    sprite.play.mockClear();

    component.playDigOrAttackAnimation({ repeat: -1, returnToIdle: false });

    expect(sprite.play).toHaveBeenCalledWith({ key: "knight_melee_s", repeat: -1 });
  });
});
