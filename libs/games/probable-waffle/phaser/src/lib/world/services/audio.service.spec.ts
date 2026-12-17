import { AudioService } from "./audio.service";

jest.mock("phaser", () => {
  const phaser = jest.requireActual("phaser");
  const Sound = { Events: { COMPLETE: "complete" } };
  return { ...phaser, Sound, default: { ...phaser.default, Sound } };
});

jest.mock("../../data/game-object-helper", () => ({
  getGameObjectRenderedTransform: jest.fn(),
  isGameObjectActiveInActiveScene: jest.fn(),
  onSceneInitialized: jest.fn()
}));

it("overrides the sprite marker's default looping for a requested loop", () => {
  const cue = { play: jest.fn(), once: jest.fn() };
  const scene = { events: { once: jest.fn() }, sound: { addAudioSprite: jest.fn(() => cue) } };
  const audio = new AudioService(scene as never);

  audio.playAudioSprite("shared", "fire-loop", { loop: true, volume: 0.4 });
  audio.playAudioSprite("shared", "impact", { volume: 0.4 });

  expect(cue.play).toHaveBeenNthCalledWith(1, "fire-loop", { loop: true });
  expect(cue.play).toHaveBeenNthCalledWith(2, "impact");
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
        })
      },
      sound: { getAll: jest.fn(() => [track]), play: jest.fn() }
    };

    const service = new AudioService(scene as never);
    callbacks[0]!();

    expect(scene.sound.getAll).toHaveBeenCalledWith("land-of-ice");
    expect(scene.sound.getAll).toHaveBeenCalledWith("winter-tale");
    expect(track.stop).toHaveBeenCalledTimes(2);
    expect(track.destroy).toHaveBeenCalledTimes(2);

    (service as unknown as { playMusicByShuffledPlaylist: () => void }).playMusicByShuffledPlaylist();
    expect(scene.sound.play).not.toHaveBeenCalled();
  });
});
