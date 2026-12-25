import Phaser from "phaser";
import { VolumeSettings } from "../../core/volumeSettings";
import { onSceneInitialized } from "../../data/game-object-helper";
import { getSceneExternalComponent } from "./scene-component-helpers";
import { GameOptionsService } from "../../core/game-options.service";
import { filter, Subscription } from "rxjs";
import type { AdditionalAudioConfig } from "./additionalAudioConfig";
import { SpatialAudioTracker } from "./spatial-audio-tracker";

export class AudioService {
  private readonly playAudioAlsoOnBlur = true;
  private readonly skaduweeOst = ["land-of-ice", "winter-tale", "peaceful-spirit"];
  private readonly ost = [...this.skaduweeOst];
  private ostQueue: string[] = [];

  private volumeSettings!: VolumeSettings;
  private currentTrackIndex = 0;
  private volumeChangedSubscription?: Subscription;
  private destroyed = false;
  private readonly spatialTracker: SpatialAudioTracker;

  constructor(private readonly scene: Phaser.Scene) {
    this.spatialTracker = new SpatialAudioTracker(scene, (volumePercentage) =>
      this.normalizeSfxVolume(volumePercentage)
    );
    onSceneInitialized(this.scene, this.init, this);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private init() {
    const optionsService = getSceneExternalComponent(this.scene, GameOptionsService);
    if (!optionsService) {
      throw new Error("OptionsService is not available in the scene.");
    }
    this.volumeSettings = optionsService.volumeSettings;
    this.volumeSettings.init();
    this.volumeChangedSubscription = optionsService
      .optionsChanged()
      .pipe(filter((options) => options.type === "volume"))
      .subscribe(() => this.volumeChanged());

    this.shuffleOstQueue();
    this.scene.sound.pauseOnBlur = !this.playAudioAlsoOnBlur;
    this.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.updateSpatialAudio, this);
    this.updateSpatialAudio();

    this.playMusicByShuffledPlaylist();
  }

  private get volumeRatio() {
    return this.volumeSettings.masterVolume / 100;
  }

  get sfxVolumeNormalized() {
    return (this.volumeSettings.sfxVolume * this.volumeRatio) / 100;
  }

  get musicVolumeNormalized() {
    return (this.volumeSettings.musicVolume * this.volumeRatio) / 100;
  }

  private shuffleOstQueue() {
    // can be random as it doesn't need to be deterministic
    this.ostQueue = this.ost.sort(() => Math.random() - 0.5);
    this.currentTrackIndex = 0;
  }

  private playMusicByShuffledPlaylist() {
    if (this.destroyed) return;
    if (this.currentTrackIndex >= this.ostQueue.length) {
      this.shuffleOstQueue(); // Reshuffle once all tracks are played
    }

    const music = this.ostQueue[this.currentTrackIndex]!;
    this.currentTrackIndex++;

    this.playAudio(
      music,
      { loop: false, volume: this.musicVolumeNormalized },
      {
        onComplete: () => {
          if (this.destroyed) return;
          this.playMusicByShuffledPlaylist();
        },
        waitIfLockedOrGameLostFocus: true
      }
    );
  }

  /**
   * Adding new audio so it does not interfere with other sounds of same key
   */
  playAudio(key: string, soundConfig?: Phaser.Types.Sound.SoundConfig, additionalConfig?: AdditionalAudioConfig) {
    return this.playSound(
      (adjustedSoundConfig: Phaser.Types.Sound.SoundConfig) => {
        this.scene.sound.play(key, adjustedSoundConfig);
        return null;
      },
      key,
      soundConfig,
      additionalConfig
    );
  }

  /**
   * Adding new audio so it does not interfere with other sounds of same key
   */
  playAudioSprite(
    key: string,
    spriteName: string,
    soundConfig?: Phaser.Types.Sound.SoundConfig,
    additionalConfig?: AdditionalAudioConfig
  ) {
    return this.playSound(
      (adjustedSoundConfig: Phaser.Types.Sound.SoundConfig) =>
        this.scene.sound.addAudioSprite(key, adjustedSoundConfig),
      spriteName,
      soundConfig,
      additionalConfig
    );
  }

  private playSound(
    addOrPlayFn: (
      adjustedSoundConfig: Phaser.Types.Sound.SoundConfig
    ) => Phaser.Sound.NoAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.WebAudioSound | null,
    key: string,
    soundConfig?: Phaser.Types.Sound.SoundConfig,
    additionalConfig?: AdditionalAudioConfig,
    useMarkerName = true
  ): Phaser.Sound.NoAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.WebAudioSound | null {
    const resolvedSoundConfig: Phaser.Types.Sound.SoundConfig = {
      ...(soundConfig ?? {}),
      volume: soundConfig?.volume ?? this.sfxVolumeNormalized
    };
    const resolvedAdditionalConfig: AdditionalAudioConfig = {
      ...(additionalConfig ?? {}),
      waitIfLockedOrGameLostFocus: additionalConfig?.waitIfLockedOrGameLostFocus ?? false
    };

    const play = (): Phaser.Sound.NoAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.WebAudioSound | null => {
      const sound = addOrPlayFn(resolvedSoundConfig);
      if (!sound) {
        const soundManger = this.scene.sound;
        soundManger.get(key).once(Phaser.Sound.Events.COMPLETE, () => {
          resolvedAdditionalConfig.onComplete?.();
        });
        return null;
      } else {
        if (useMarkerName) {
          // Phaser takes audio-sprite looping from the marker unless play receives an override.
          if (resolvedSoundConfig.loop === true) {
            sound.play(key, { loop: true });
          } else {
            sound.play(key);
          }
        } else {
          sound.play();
        }
        sound.once(Phaser.Sound.Events.COMPLETE, () => {
          resolvedAdditionalConfig.onComplete?.();
          sound.destroy();
        });
        return sound;
      }
    };

    return this.playWithConfig(play, resolvedAdditionalConfig);
  }

  private playWithConfig(
    play: () => Phaser.Sound.NoAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.WebAudioSound | null,
    additionalConfig?: AdditionalAudioConfig
  ): Phaser.Sound.NoAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.WebAudioSound | null {
    const sound = this.scene.sound;
    if (!sound.locked) {
      if (sound.gameLostFocus && !this.playAudioAlsoOnBlur) {
        const canStartPlaying = additionalConfig?.waitIfLockedOrGameLostFocus !== false;
        if (canStartPlaying) {
          return play();
        }
      } else {
        return play();
      }
    } else {
      if (additionalConfig?.waitIfLockedOrGameLostFocus !== false) {
        sound.once(Phaser.Sound.Events.UNLOCKED, () => {
          if (!this.destroyed) play();
        });
      }
    }
    return null;
  }

  private normalizeSfxVolume(volumePercentage: number) {
    return (volumePercentage * this.sfxVolumeNormalized) / 100;
  }

  private updateSpatialAudio(): void {
    if (this.destroyed) return;
    this.spatialTracker.update();
  }

  playSpatialAudioSprite(
    gameObject: Phaser.GameObjects.GameObject,
    key: string,
    spriteName: string,
    soundConfig?: Phaser.Types.Sound.SoundConfig,
    additionalConfig?: AdditionalAudioConfig
  ) {
    const adjustedSoundConfig = this.getSpatialSfxConfig(gameObject, soundConfig);
    if (!adjustedSoundConfig) return null;
    if (this.spatialTracker.shouldCullPlayback(gameObject, adjustedSoundConfig)) return null;
    const sound = this.playAudioSprite(key, spriteName, adjustedSoundConfig, additionalConfig);
    this.spatialTracker.track(sound, gameObject, soundConfig?.volume);
    return sound;
  }

  playSpatialAudio(
    gameObject: Phaser.GameObjects.GameObject,
    key: string,
    soundConfig?: Phaser.Types.Sound.SoundConfig,
    additionalConfig?: AdditionalAudioConfig
  ) {
    const adjustedSoundConfig = this.getSpatialSfxConfig(gameObject, soundConfig);
    if (!adjustedSoundConfig) return null;
    if (this.spatialTracker.shouldCullPlayback(gameObject, adjustedSoundConfig)) return null;
    const soundManager = this.scene.sound as Partial<Phaser.Sound.BaseSoundManager>;
    if (typeof soundManager.add === "function") {
      const sound = this.playSound(
        (config: Phaser.Types.Sound.SoundConfig) => this.scene.sound.add(key, config),
        key,
        adjustedSoundConfig,
        additionalConfig,
        false
      );
      this.spatialTracker.track(sound, gameObject, soundConfig?.volume);
      return sound;
    }
    return this.playAudio(key, adjustedSoundConfig, additionalConfig);
  }

  getSpatialSfxConfig(
    gameObject: Phaser.GameObjects.GameObject,
    soundConfig?: Phaser.Types.Sound.SoundConfig
  ): Phaser.Types.Sound.SoundConfig | undefined {
    return this.spatialTracker.buildSpatialConfig(gameObject, soundConfig);
  }

  stopSound(key: string) {
    this.scene.sound.stopByKey(key);
  }

  /**
   * Fade out a sound over a specified duration
   * @param sound The sound to fade out
   * @param duration Duration of fade in milliseconds
   */
  fadeOut(sound: Phaser.Sound.BaseSound, duration: number = 1000): void {
    this.spatialTracker.untrack(sound);
    this.scene.tweens.add({
      targets: sound,
      volume: 0,
      duration: duration,
      ease: "Linear",
      onComplete: () => {
        sound.stop();
      }
    });
  }

  private volumeChanged() {
    const soundManager = this.scene.sound;
    const sounds = (soundManager as any).sounds as Phaser.Sound.HTML5AudioSound[] | Phaser.Sound.WebAudioSound[];
    for (const sound of sounds) {
      if (!sound.isPlaying) continue;
      if (this.spatialTracker.applyVolumeChangeToTracked(sound)) continue;
      const isMusic = this.ost.includes(sound.key);
      const newVolume = isMusic ? this.musicVolumeNormalized : this.sfxVolumeNormalized;
      sound.setVolume(newVolume);
    }
    this.spatialTracker.markVolumeChanged();
    console.log("Volume updated. Music:", this.musicVolumeNormalized, "SFX:", this.sfxVolumeNormalized);
  }

  private destroy() {
    this.destroyed = true;
    this.scene.events.off?.(Phaser.Scenes.Events.POST_UPDATE, this.updateSpatialAudio, this);
    this.spatialTracker.clear();
    this.volumeChangedSubscription?.unsubscribe();
    this.volumeChangedSubscription = undefined;
    const soundManager = this.scene.sound;
    if (!soundManager) return;
    // The sound manager is game-wide and outlives the scene, so stop the soundtrack explicitly.
    for (const key of this.ost) {
      soundManager.getAll(key).forEach((sound) => {
        sound.stop();
        sound.destroy();
      });
    }
  }
}
