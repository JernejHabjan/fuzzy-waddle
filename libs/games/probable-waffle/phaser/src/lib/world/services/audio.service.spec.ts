import { AudioService } from "./audio.service";
import { getGameObjectRenderedTransform, isGameObjectActiveInActiveScene } from "../../data/game-object-helper";

jest.mock("phaser", () => {
  const phaser = jest.requireActual("phaser");
  const Sound = { Events: { COMPLETE: "complete" } };
  const Scenes = {
    ...phaser.Scenes,
    Events: { ...phaser.Scenes?.Events, POST_UPDATE: "postupdate", SHUTDOWN: "shutdown" }
  };
  return { ...phaser, Sound, Scenes, default: { ...phaser.default, Sound, Scenes } };
});

jest.mock("../../data/game-object-helper", () => ({
  getGameObjectRenderedTransform: jest.fn(),
  isGameObjectActiveInActiveScene: jest.fn(),
  onSceneInitialized: jest.fn()
}));

const createVolumeSettings = (masterVolume = 100, sfxVolume = 100, musicVolume = 100) => ({
  masterVolume,
  sfxVolume,
  musicVolume
});

const createSpatialHarness = (
  cameraOverrides?: Partial<{ x: number; y: number; zoom: number; width: number; height: number }>
) => {
  const camera = {
    midPoint: { x: cameraOverrides?.x ?? 500, y: cameraOverrides?.y ?? 500 },
    zoom: cameraOverrides?.zoom ?? 8,
    width: cameraOverrides?.width ?? 1280,
    height: cameraOverrides?.height ?? 720
  };
  const setListenerPosition = jest.fn();
  const sounds: Array<{
    key: string;
    isPlaying: boolean;
    isPaused?: boolean;
    setVolume: jest.Mock;
    play: jest.Mock;
    once: jest.Mock;
    stop: jest.Mock;
    destroy: jest.Mock;
    spatialNode?: {
      positionX: { value: number };
      positionY: { value: number };
      refDistance: number;
      maxDistance: number;
    };
  }> = [];

  const createSoundStub = (
    key: string,
    config?: { source?: { x?: number; y?: number; refDistance?: number; maxDistance?: number } }
  ) => {
    const completeHandlers: Array<() => void> = [];
    const stub = {
      key,
      isPlaying: true,
      isPaused: false,
      setVolume: jest.fn(),
      play: jest.fn(),
      once: jest.fn((event: string, fn: () => void) => {
        if (event === "complete") completeHandlers.push(fn);
      }),
      stop: jest.fn(() => {
        stub.isPlaying = false;
      }),
      destroy: jest.fn(),
      spatialNode: {
        positionX: { value: config?.source?.x ?? 0 },
        positionY: { value: config?.source?.y ?? 0 },
        refDistance: config?.source?.refDistance ?? 1,
        maxDistance: config?.source?.maxDistance ?? 100
      },
      triggerComplete: () => {
        stub.isPlaying = false;
        completeHandlers.forEach((fn) => fn());
      }
    };
    sounds.push(stub);
    return stub;
  };

  const scene = {
    cameras: { main: camera },
    events: { once: jest.fn(), on: jest.fn(), off: jest.fn() },
    tweens: { add: jest.fn() },
    sound: {
      locked: false,
      gameLostFocus: false,
      sounds,
      setListenerPosition,
      addAudioSprite: jest.fn(
        (key: string, config?: { source?: { x?: number; y?: number; refDistance?: number; maxDistance?: number } }) =>
          createSoundStub(key, config)
      ),
      add: jest.fn(
        (key: string, config?: { source?: { x?: number; y?: number; refDistance?: number; maxDistance?: number } }) =>
          createSoundStub(key, config)
      ),
      play: jest.fn(),
      getAll: jest.fn(() => [])
    }
  };

  const service = new AudioService(scene as never);
  (service as unknown as { volumeSettings: ReturnType<typeof createVolumeSettings> }).volumeSettings =
    createVolumeSettings();
  const gameObject = { scene } as never;

  return { service, scene, camera, setListenerPosition, sounds, gameObject };
};

beforeEach(() => {
  jest.clearAllMocks();
});

it("overrides the sprite marker's default looping for a requested loop", () => {
  const cue = { play: jest.fn(), once: jest.fn() };
  const scene = { events: { once: jest.fn() }, sound: { addAudioSprite: jest.fn(() => cue) } };
  const audio = new AudioService(scene as never);

  audio.playAudioSprite("shared", "fire-loop", { loop: true, volume: 0.4 });
  audio.playAudioSprite("shared", "impact", { volume: 0.4 });

  expect(cue.play).toHaveBeenNthCalledWith(1, "fire-loop", { loop: true });
  expect(cue.play).toHaveBeenNthCalledWith(2, "impact");
});

describe("AudioService spatial scaling and live camera tracking", () => {
  it("uses world coordinates, half-viewport maxDistance, zoom-scaled refDistance, and bounded zoom volume", () => {
    const { service, camera, gameObject } = createSpatialHarness({ x: 500, y: 500, zoom: 6, width: 1280, height: 720 });
    jest.mocked(isGameObjectActiveInActiveScene).mockReturnValue(true);
    jest.mocked(getGameObjectRenderedTransform).mockReturnValue({ x: 520, y: 510 });

    const config = service.getSpatialSfxConfig(gameObject);

    expect(config).toBeDefined();
    expect(config!.volume).toBeLessThanOrEqual(1);
    expect(config!.volume).toBeCloseTo((30 + ((6 - 0.5) / (8 - 0.5)) * 70) / 100, 5);
    expect(config!.source).toMatchObject({ x: 520, y: 510, z: 0, distanceModel: "linear" });
    expect(config!.source!.maxDistance).toBeCloseTo(Math.hypot(1280 / 6 / 2, 720 / 6 / 2) * 1.2, 5);
    expect(config!.source!.refDistance).toBeLessThan(config!.source!.maxDistance!);

    camera.zoom = 8;
    const zoomedInConfig = service.getSpatialSfxConfig(gameObject);
    expect(zoomedInConfig!.source!.maxDistance).toBeLessThan(config!.source!.maxDistance!);
    expect(zoomedInConfig!.source!.refDistance).toBeLessThan(config!.source!.refDistance!);
    expect(zoomedInConfig!.volume).toBeCloseTo(1, 5);
  });

  it("skips playback instead of falling back to non-spatial audio when actor is inactive or out of audible range", () => {
    const { service, scene, gameObject } = createSpatialHarness({ x: 500, y: 500, zoom: 8, width: 1280, height: 720 });

    jest.mocked(isGameObjectActiveInActiveScene).mockReturnValue(false);
    jest.mocked(getGameObjectRenderedTransform).mockReturnValue({ x: 500, y: 500 });
    expect(service.playSpatialAudioSprite(gameObject, "actors", "hit")).toBeNull();
    expect(service.playSpatialAudio(gameObject, "ambient")).toBeNull();
    expect(scene.sound.addAudioSprite).not.toHaveBeenCalled();
    expect(scene.sound.add).not.toHaveBeenCalled();

    jest.mocked(isGameObjectActiveInActiveScene).mockReturnValue(true);
    jest.mocked(getGameObjectRenderedTransform).mockReturnValue({ x: 2500, y: 2500 });
    expect(service.playSpatialAudioSprite(gameObject, "actors", "hit")).toBeNull();
    expect(service.playSpatialAudio(gameObject, "ambient")).toBeNull();
    expect(scene.sound.addAudioSprite).not.toHaveBeenCalled();
    expect(scene.sound.add).not.toHaveBeenCalled();
  });

  it("keeps looping spatial sounds alive when started off-screen and updates listener, position, and zoom live", () => {
    const { service, scene, camera, setListenerPosition, gameObject } = createSpatialHarness({
      x: 500,
      y: 500,
      zoom: 8,
      width: 1280,
      height: 720
    });
    const position = { x: 2500, y: 2500 };
    jest.mocked(isGameObjectActiveInActiveScene).mockReturnValue(true);
    jest.mocked(getGameObjectRenderedTransform).mockImplementation(() => position);

    const sound = service.playSpatialAudioSprite(gameObject, "shared", "fire-loop", { loop: true, volume: 50 });
    expect(sound).not.toBeNull();
    expect(scene.sound.addAudioSprite).toHaveBeenCalledTimes(1);
    expect(setListenerPosition).toHaveBeenCalledWith(500, 500);

    camera.midPoint = { x: 2500, y: 2500 };
    camera.zoom = 2;
    position.x = 2550;
    position.y = 2520;
    (service as unknown as { updateSpatialAudio: () => void }).updateSpatialAudio();

    const tracked = sound as unknown as {
      spatialNode: {
        positionX: { value: number };
        positionY: { value: number };
        refDistance: number;
        maxDistance: number;
      };
      setVolume: jest.Mock;
    };
    expect(setListenerPosition).toHaveBeenLastCalledWith(2500, 2500);
    expect(tracked.spatialNode.positionX.value).toBe(2550);
    expect(tracked.spatialNode.positionY.value).toBe(2520);
    expect(tracked.spatialNode.maxDistance).toBeCloseTo(Math.hypot(1280 / 2 / 2, 720 / 2 / 2) * 1.2, 5);
    expect(tracked.setVolume).toHaveBeenCalledWith(
      expect.closeTo((50 * (30 + ((2 - 0.5) / (8 - 0.5)) * 70)) / 100 / 100, 5)
    );
  });

  it("tracks non-sprite spatial audio via sound.add without passing a marker name", () => {
    const { service, scene, gameObject } = createSpatialHarness({ x: 500, y: 500, zoom: 1 });
    jest.mocked(isGameObjectActiveInActiveScene).mockReturnValue(true);
    jest.mocked(getGameObjectRenderedTransform).mockReturnValue({ x: 520, y: 520 });

    const sound = service.playSpatialAudio(gameObject, "zone-loop", { loop: true, volume: 50 });
    expect(sound).not.toBeNull();
    expect(scene.sound.add).toHaveBeenCalledWith("zone-loop", expect.objectContaining({ loop: true }));
    expect((sound as unknown as { play: jest.Mock }).play).toHaveBeenCalledWith();
  });

  it("updates all playing sounds on volumeChanged without stopping at inactive entries and preserves spatial scaling", () => {
    const { service, sounds, gameObject } = createSpatialHarness({ x: 500, y: 500, zoom: 0.5 });
    jest.mocked(isGameObjectActiveInActiveScene).mockReturnValue(true);
    jest.mocked(getGameObjectRenderedTransform).mockReturnValue({ x: 500, y: 500 });

    const inactive = {
      key: "idle-sfx",
      isPlaying: false,
      setVolume: jest.fn(),
      play: jest.fn(),
      once: jest.fn(),
      stop: jest.fn(),
      destroy: jest.fn()
    };
    sounds.push(inactive);
    const spatial = service.playSpatialAudioSprite(gameObject, "shared", "hit", { volume: 50 });
    const music = {
      key: "land-of-ice",
      isPlaying: true,
      setVolume: jest.fn(),
      play: jest.fn(),
      once: jest.fn(),
      stop: jest.fn(),
      destroy: jest.fn()
    };
    sounds.push(music);

    (service as unknown as { volumeSettings: ReturnType<typeof createVolumeSettings> }).volumeSettings =
      createVolumeSettings(50, 80, 60);
    (service as unknown as { volumeChanged: () => void }).volumeChanged();

    expect(inactive.setVolume).not.toHaveBeenCalled();
    expect((spatial as unknown as { setVolume: jest.Mock }).setVolume).toHaveBeenCalledWith(
      expect.closeTo(((50 * 30) / 100 / 100) * ((80 * 0.5) / 100), 5)
    );
    expect(music.setVolume).toHaveBeenCalledWith(expect.closeTo((60 * 0.5) / 100, 5));
  });

  it("untracks spatial sounds on fadeOut so subsequent camera zoom does not overwrite the fade tween", () => {
    const { service, camera, gameObject } = createSpatialHarness({ x: 500, y: 500, zoom: 8 });
    jest.mocked(isGameObjectActiveInActiveScene).mockReturnValue(true);
    jest.mocked(getGameObjectRenderedTransform).mockReturnValue({ x: 500, y: 500 });

    const sound = service.playSpatialAudioSprite(gameObject, "shared", "fire-loop", { loop: true, volume: 50 });
    expect(sound).not.toBeNull();

    service.fadeOut(sound!);
    camera.zoom = 1;
    (service as unknown as { updateSpatialAudio: () => void }).updateSpatialAudio();

    expect((sound as unknown as { setVolume: jest.Mock }).setVolume).not.toHaveBeenCalled();
  });
});

describe("AudioService teardown", () => {
  it("stops and destroys soundtrack sounds on scene shutdown and prevents queueing the next track", () => {
    const track = { stop: jest.fn(), destroy: jest.fn() };
    const handlers: Record<string, () => void> = {};
    const callbacks: (() => void)[] = [];
    const scene = {
      events: {
        once: jest.fn((event: string, fn: () => void, context: object) => {
          handlers[event] = fn;
          callbacks.push(() => fn.call(context));
        }),
        off: jest.fn()
      },
      sound: { getAll: jest.fn(() => [track]), play: jest.fn() }
    };

    const service = new AudioService(scene as never);
    callbacks[0]!();

    expect(scene.events.off).toHaveBeenCalledWith("postupdate", expect.any(Function), service);
    expect(scene.sound.getAll).toHaveBeenCalledWith("land-of-ice");
    expect(scene.sound.getAll).toHaveBeenCalledWith("winter-tale");
    expect(scene.sound.getAll).toHaveBeenCalledWith("peaceful-spirit");
    expect(track.stop).toHaveBeenCalledTimes(3);
    expect(track.destroy).toHaveBeenCalledTimes(3);

    (service as unknown as { playMusicByShuffledPlaylist: () => void }).playMusicByShuffledPlaylist();
    expect(scene.sound.play).not.toHaveBeenCalled();
  });
});
