import type Phaser from "phaser";
import { smoothWeatherBlend, type WeatherKind } from "./weather-profile";

// TODO(#951): Replace synthesized placeholder weather ambience loops tracked in docs/placeholder-assets.md.
export const WEATHER_AUDIO_KEYS: Record<WeatherKind, string> = {
  rain: "weather-rain-storm",
  snow: "weather-snow-wind",
  blizzard: "weather-blizzard",
  sandstorm: "weather-sandstorm",
  ash: "weather-ash-storm"
};

/** Max relative volume per weather kind before applying player SFX volume. */
const WEATHER_AUDIO_MAX_GAIN: Record<WeatherKind, number> = {
  rain: 0.48,
  snow: 0.24,
  blizzard: 0.56,
  sandstorm: 0.54,
  ash: 0.44
};

const WEATHER_KINDS: readonly WeatherKind[] = ["rain", "snow", "blizzard", "sandstorm", "ash"];
const AUDIO_STOP_THRESHOLD = 0.005;

/** Converts camera-weighted peak event intensity per weather kind into target relative gains. */
export function weatherAudioGain(kind: WeatherKind, peakIntensity: number): number {
  const normalized = smoothWeatherBlend((peakIntensity - 0.15) / 0.85);
  return normalized * WEATHER_AUDIO_MAX_GAIN[kind];
}

/** Plays looping ambient audio layers that swell during peak weather events in the active camera view. */
export class WeatherAudio {
  private readonly loops = new Map<
    WeatherKind,
    Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.NoAudioSound
  >();
  private readonly levels = new Map<WeatherKind, number>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly getSfxVolume: () => number | undefined = () => 0.6
  ) {}

  update(peakByKind: Partial<Record<WeatherKind, number>>, deltaSeconds: number, qualityFactor: number): void {
    const soundManager = this.scene.sound;
    if (!soundManager || soundManager.locked) return;
    const sfxVolume = this.resolveSfxVolume();
    const blendStep = Math.min(1, Math.max(0.08, deltaSeconds * 3));

    for (const kind of WEATHER_KINDS) {
      const target = weatherAudioGain(kind, peakByKind[kind] ?? 0) * qualityFactor * sfxVolume;
      const current = this.levels.get(kind) ?? 0;
      const next = current + (target - current) * blendStep;

      if (next <= AUDIO_STOP_THRESHOLD && target <= AUDIO_STOP_THRESHOLD) {
        this.levels.set(kind, 0);
        this.stopKind(kind);
        continue;
      }

      const sound = this.ensureLoop(kind);
      if (!sound) continue;
      this.levels.set(kind, next);
      sound.setVolume(next);
      if (!sound.isPlaying) {
        sound.play({ loop: true, volume: next });
      }
    }
  }

  stop(): void {
    for (const kind of WEATHER_KINDS) {
      this.levels.set(kind, 0);
      this.stopKind(kind);
    }
  }

  destroy(): void {
    for (const sound of this.loops.values()) {
      sound.stop();
      sound.destroy();
    }
    this.loops.clear();
    this.levels.clear();
  }

  private resolveSfxVolume(): number {
    const volume = this.getSfxVolume();
    return typeof volume === "number" && Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.6;
  }

  private ensureLoop(
    kind: WeatherKind
  ): Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.NoAudioSound | undefined {
    const existing = this.loops.get(kind);
    if (existing) return existing;
    const key = WEATHER_AUDIO_KEYS[kind];
    if (!this.scene.cache?.audio?.exists(key)) return undefined;
    const sound = this.scene.sound.add(key, { loop: true, volume: 0 });
    this.loops.set(kind, sound);
    return sound;
  }

  private stopKind(kind: WeatherKind): void {
    const sound = this.loops.get(kind);
    if (sound?.isPlaying) sound.stop();
  }
}
