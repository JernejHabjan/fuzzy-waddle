import { LittleMuncherHills } from "@fuzzy-waddle/little-muncher-protocol";
import Phaser from "phaser";
import { Subject } from "rxjs";
import { LittleMuncherScene, ObjectName } from "./little-muncher-scene";

jest.mock("@fuzzy-waddle/platform-game-host/phaser/components/fireworks", () => ({
  Fireworks: jest.fn().mockImplementation(() => ({ destroy: jest.fn() }))
}));

function createSceneHarness() {
  const scene = new LittleMuncherScene();
  const soundtrack = {
    play: jest.fn(),
    stop: jest.fn(),
    destroy: jest.fn(),
    setRate: jest.fn()
  };
  const soundAdd = jest.fn().mockReturnValue(soundtrack);
  const resetSubject = new Subject<void>();

  const mockTileSprite = {
    setScrollFactor: jest.fn(),
    setOrigin: jest.fn(),
    setSize: jest.fn(),
    setDepth: jest.fn(),
    tilePositionY: 0
  };
  const mockCharacter = {
    anims: { play: jest.fn() },
    setSize: jest.fn(),
    setCollideWorldBounds: jest.fn(),
    setPosition: jest.fn(),
    setScale: jest.fn(),
    clearTint: jest.fn(),
    destroy: jest.fn(),
    x: 300,
    y: 500
  };
  const mockGameOverText = {
    setPosition: jest.fn(),
    setOrigin: jest.fn(),
    destroy: jest.fn()
  };

  Object.assign(scene as unknown as Record<string, unknown>, {
    scale: {
      width: 800,
      height: 600,
      removeAllListeners: jest.fn(),
      off: jest.fn()
    },
    cameras: {
      main: {
        width: 600,
        height: 600,
        zoom: 1,
        setViewport: jest.fn()
      }
    },
    physics: {
      world: { setBounds: jest.fn() },
      add: { sprite: jest.fn().mockReturnValue(mockCharacter) },
      overlap: jest.fn()
    },
    add: {
      tileSprite: jest.fn().mockReturnValue(mockTileSprite),
      text: jest.fn().mockReturnValue(mockGameOverText)
    },
    anims: {
      generateFrameNames: jest.fn().mockReturnValue([]),
      create: jest.fn()
    },
    time: {
      addEvent: jest.fn().mockImplementation(() => ({ paused: false }))
    },
    scene: {
      run: jest.fn(),
      pause: jest.fn(),
      resume: jest.fn()
    },
    input: {
      keyboard: {
        isActive: jest.fn().mockReturnValue(true),
        once: jest.fn()
      },
      once: jest.fn()
    },
    events: {
      off: jest.fn()
    },
    game: {
      device: { os: { desktop: true } }
    },
    sound: {
      add: soundAdd,
      play: jest.fn(),
      playAudioSprite: jest.fn()
    },
    baseGameData: {
      gameInstance: {
        gameMode: { data: { hill: Object.keys(LittleMuncherHills)[0] } },
        gameState: { data: { climbedHeight: 0, score: 0, pause: false } },
        players: []
      }
    },
    communicator: {
      timeClimbing: {
        onWithInitialStateChange: jest.fn(),
        send: jest.fn()
      },
      score: {
        send: jest.fn(),
        sendLocally: jest.fn()
      },
      reset: {
        on: resetSubject.asObservable(),
        send: jest.fn()
      }
    },
    playerInputController: {
      init: jest.fn(),
      setWorldWidth: jest.fn(),
      handleCharacterMovement: jest.fn()
    }
  });

  const internalScene = scene as unknown as {
    objectCollisionHandler: (character: unknown, object: unknown) => void;
    gameOver: (success: boolean) => void;
    shutDown: () => void;
  };

  return {
    scene,
    soundtrack,
    soundAdd,
    resetSubject,
    triggerPowerUpCollision: () => {
      internalScene.objectCollisionHandler(mockCharacter, {
        name: ObjectName.powerUp,
        destroy: jest.fn()
      });
    },
    triggerGameOver: (success: boolean) => {
      internalScene.gameOver(success);
    },
    triggerShutDown: () => {
      internalScene.shutDown();
    }
  };
}

describe("LittleMuncherScene soundtrack speed", () => {
  beforeAll(() => {
    const sceneProto = Phaser.Scene.prototype as unknown as { update?: () => void };
    if (typeof sceneProto.update !== "function") {
      sceneProto.update = () => undefined;
    }
    const scaleNamespace = Phaser.Scale as unknown as { Events?: { RESIZE: string } };
    if (!scaleNamespace.Events) {
      scaleNamespace.Events = { RESIZE: "resize" };
    }
  });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("starts the looping soundtrack at normal speed on create", () => {
    const { scene, soundtrack, soundAdd } = createSceneHarness();

    scene.create();

    expect(soundAdd).toHaveBeenCalledWith("ost-little-muncher-its-an-adventure", {
      loop: true,
      rate: 1
    });
    expect(soundtrack.play).toHaveBeenCalledTimes(1);
  });

  it("plays the soundtrack at double speed during powerup and restores normal speed after expiration", () => {
    const { scene, soundtrack, triggerPowerUpCollision } = createSceneHarness();
    scene.create();

    triggerPowerUpCollision();
    expect(soundtrack.setRate).toHaveBeenLastCalledWith(2);

    // Picking up another powerup while powered up keeps rate at 2x (does not compound).
    jest.advanceTimersByTime(1000);
    triggerPowerUpCollision();
    expect(soundtrack.setRate).toHaveBeenLastCalledWith(2);

    // Still powered up within 2000ms of the second pickup.
    jest.advanceTimersByTime(1500);
    scene.update(0, 16);
    expect(soundtrack.setRate).toHaveBeenLastCalledWith(2);

    // Expired after >2000ms from the second pickup.
    jest.advanceTimersByTime(600);
    scene.update(0, 16);
    expect(soundtrack.setRate).toHaveBeenLastCalledWith(1);
  });

  it("restores normal soundtrack speed on victory or game over while powered up", () => {
    const { scene, soundtrack, triggerPowerUpCollision, triggerGameOver } = createSceneHarness();
    scene.create();

    triggerPowerUpCollision();
    expect(soundtrack.setRate).toHaveBeenLastCalledWith(2);

    triggerGameOver(true);
    expect(soundtrack.setRate).toHaveBeenLastCalledWith(1);
  });

  it("restores normal soundtrack speed on reset while powered up", () => {
    const { scene, soundtrack, resetSubject, triggerPowerUpCollision } = createSceneHarness();
    scene.create();

    triggerPowerUpCollision();
    expect(soundtrack.setRate).toHaveBeenLastCalledWith(2);

    resetSubject.next();
    expect(soundtrack.setRate).toHaveBeenLastCalledWith(1);
  });

  it("stops and destroys the soundtrack once on shutdown and destroy", () => {
    const { scene, soundtrack, triggerShutDown } = createSceneHarness();
    scene.create();

    triggerShutDown();
    scene.destroy();

    expect(soundtrack.stop).toHaveBeenCalledTimes(1);
    expect(soundtrack.destroy).toHaveBeenCalledTimes(1);
  });
});
