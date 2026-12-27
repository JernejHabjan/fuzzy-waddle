import type Phaser from "phaser";
import { WeatherAudio, WEATHER_AUDIO_KEYS, weatherAudioGain } from "./weather-audio";

describe("weather audio", () => {
  it("stays silent below peak threshold and swells smoothly to full storm gain", () => {
    expect(weatherAudioGain("rain", 0)).toBe(0);
    expect(weatherAudioGain("rain", 0.15)).toBe(0);
    expect(weatherAudioGain("blizzard", 0.5)).toBeGreaterThan(0);
    expect(weatherAudioGain("blizzard", 1)).toBeGreaterThan(weatherAudioGain("blizzard", 0.5));
  });

  it("plays, fades, stops, and destroys looping weather sounds safely", () => {
    type MockLoopSound = {
      isPlaying: boolean;
      volume: number;
      play: jest.Mock;
      stop: jest.Mock;
      setVolume: jest.Mock;
      destroy: jest.Mock;
    };
    const sounds = new Map<string, MockLoopSound>();
    const scene = {
      cache: {
        audio: {
          exists: jest.fn((key: string) => Object.values(WEATHER_AUDIO_KEYS).includes(key))
        }
      },
      sound: {
        locked: false,
        add: jest.fn((key: string) => {
          const sound = {
            isPlaying: false,
            volume: 0,
            play: jest.fn(function (this: any, cfg?: { volume?: number }) {
              this.isPlaying = true;
              if (cfg?.volume !== undefined) this.volume = cfg.volume;
            }),
            stop: jest.fn(function (this: any) {
              this.isPlaying = false;
            }),
            setVolume: jest.fn(function (this: any, vol: number) {
              this.volume = vol;
            }),
            destroy: jest.fn()
          };
          sounds.set(key, sound);
          return sound;
        })
      }
    } as unknown as Phaser.Scene;

    const audio = new WeatherAudio(scene);
    audio.update({ blizzard: 1 }, 0.5, 1);

    const blizzard = sounds.get(WEATHER_AUDIO_KEYS.blizzard);
    expect(blizzard).toBeDefined();
    expect(blizzard!.play).toHaveBeenCalledWith(expect.objectContaining({ loop: true }));
    expect(blizzard!.volume).toBeGreaterThan(0);

    audio.stop();
    expect(blizzard!.stop).toHaveBeenCalled();

    audio.destroy();
    expect(blizzard!.destroy).toHaveBeenCalled();
  });

  it("does nothing while the Phaser sound manager is locked", () => {
    const add = jest.fn();
    const scene = {
      cache: { audio: { exists: () => true } },
      sound: { locked: true, add }
    } as unknown as Phaser.Scene;

    const audio = new WeatherAudio(scene);
    audio.update({ rain: 1 }, 0.5, 1);
    expect(add).not.toHaveBeenCalled();
  });
});
