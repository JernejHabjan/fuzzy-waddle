import { AudioService } from "./audio.service";

jest.mock("../../data/game-object-helper", () => ({
  getGameObjectRenderedTransform: jest.fn(),
  isGameObjectActiveInActiveScene: jest.fn(),
  onSceneInitialized: jest.fn()
}));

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
