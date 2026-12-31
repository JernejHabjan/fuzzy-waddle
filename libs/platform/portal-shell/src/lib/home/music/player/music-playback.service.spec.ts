import { TestBed } from "@angular/core/testing";
import { CORE_MUSIC_TRACKS, type MusicTrack } from "../../../music-track";
import { MusicPlaybackService } from "./music-playback.service";

const [first, second] = CORE_MUSIC_TRACKS as readonly [MusicTrack, MusicTrack];

describe("MusicPlaybackService", () => {
  let playback: MusicPlaybackService;
  let play: jest.SpyInstance;

  beforeEach(() => {
    play = jest.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    jest.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    jest.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => undefined);
    playback = TestBed.inject(MusicPlaybackService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    jest.restoreAllMocks();
  });

  it("plays on the same media element and skips to a different track", () => {
    const audio = playback.audio;
    expect(audio.getAttribute("src")).toBeNull();

    playback.play(first);
    expect(audio.getAttribute("src")).toBe(first.path);
    expect(playback.track()).toBe(first);

    playback.playNext();
    expect(playback.audio).toBe(audio);
    expect(audio.getAttribute("src")).toBe(second.path);
    expect(playback.track()).toBe(second);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it("pauses and resumes the active track on the same media element", () => {
    const paused = jest.spyOn(playback.audio, "paused", "get").mockReturnValue(false);
    playback.play(first);
    playback.audio.dispatchEvent(new Event("play"));
    expect(playback.isPlaying()).toBe(true);
    playback.togglePlayback();
    expect(playback.audio.pause).toHaveBeenCalledTimes(1);

    paused.mockReturnValue(true);
    playback.audio.dispatchEvent(new Event("pause"));
    expect(playback.isPlaying()).toBe(false);
    playback.togglePlayback();
    expect(play).toHaveBeenCalledTimes(2);
    expect(playback.track()).toBe(first);
  });

  it("stops and releases the source when the player closes", () => {
    playback.play(first);
    playback.close();

    expect(playback.track()).toBeNull();
    expect(playback.audio.pause).toHaveBeenCalledTimes(1);
    expect(playback.audio.getAttribute("src")).toBeNull();
    expect(playback.audio.load).toHaveBeenCalledTimes(1);
  });

  it("reports a playback failure and ignores a late failure after close", async () => {
    play.mockRejectedValueOnce(new Error("Unsupported media"));
    playback.play(first);
    await Promise.resolve();
    expect(playback.hasError()).toBe(true);

    const pending = Promise.withResolvers<void>();
    play.mockReturnValueOnce(pending.promise);
    playback.play(second);
    playback.close();
    pending.reject(new Error("Old media failed"));
    await Promise.resolve();
    expect(playback.hasError()).toBe(false);
  });
});
