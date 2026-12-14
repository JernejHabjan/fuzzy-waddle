import Phaser from "phaser";
import { VolumeSettings } from "../../core/volumeSettings";
import {
  getGameObjectRenderedTransform,
  isGameObjectActiveInActiveScene,
  onSceneInitialized
} from "../../data/game-object-helper";
import { getSceneExternalComponent } from "./scene-component-helpers";
import { GameOptionsService } from "../../core/game-options.service";
import { filter, Subscription } from "rxjs";
import type { AdditionalAudioConfig } from "./additionalAudioConfig";

export class AudioService {
  private readonly playAudioAlsoOnBlur = true;
  private readonly skaduweeOst = ["land-of-ice", "winter-tale"];
  private readonly ost = [...this.skaduweeOst];
  private ostQueue: string[] = [];

  private volumeSettings!: VolumeSettings;
  private currentTrackIndex = 0;
  private volumeChangedSubscription?: Subscription;
  private destroyed = false;

  constructor(private readonly scene: Phaser.Scene) {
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
    additionalConfig?: AdditionalAudioConfig
  ): Phaser.Sound.NoAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.WebAudioSound | null {
    soundConfig = soundConfig ?? {};
    soundConfig.volume = soundConfig.volume ?? this.sfxVolumeNormalized;
    additionalConfig = additionalConfig ?? {};
    additionalConfig.waitIfLockedOrGameLostFocus = additionalConfig.waitIfLockedOrGameLostFocus ?? false;

    const play = (): Phaser.Sound.NoAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.WebAudioSound | null => {
      const sound = addOrPlayFn(soundConfig);
      if (!sound) {
        const soundManger = this.scene.sound;
        soundManger.get(key).once(Phaser.Sound.Events.COMPLETE, () => {
          additionalConfig?.onComplete?.();
        });
        return null;
      } else {
        // Phaser takes audio-sprite looping from the marker unless play receives an override.
        if (soundConfig.loop === true) {
          sound.play(key, { loop: true });
        } else {
          sound.play(key);
        }
        sound.once(Phaser.Sound.Events.COMPLETE, () => {
          additionalConfig?.onComplete?.();
          sound.destroy();
        });
        return sound;
      }
    };

    return this.playWithConfig(play, additionalConfig);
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

  playSpatialAudioSprite(
    gameObject: Phaser.GameObjects.GameObject,
    key: string,
    spriteName: string,
    soundConfig?: Phaser.Types.Sound.SoundConfig,
    additionalConfig?: AdditionalAudioConfig
  ) {
    const adjustedSoundConfig = this.getSpatialSfxConfig(gameObject, soundConfig);
    return this.playAudioSprite(key, spriteName, adjustedSoundConfig, additionalConfig);
  }

  playSpatialAudio(
    gameObject: Phaser.GameObjects.GameObject,
    key: string,
    soundConfig?: Phaser.Types.Sound.SoundConfig,
    additionalConfig?: AdditionalAudioConfig
  ) {
    const adjustedSoundConfig = this.getSpatialSfxConfig(gameObject, soundConfig);
    return this.playAudio(key, adjustedSoundConfig, additionalConfig);
  }

  getSpatialSfxConfig(
    gameObject: Phaser.GameObjects.GameObject,
    soundConfig?: Phaser.Types.Sound.SoundConfig
  ): Phaser.Types.Sound.SoundConfig | undefined {
    const transform = getGameObjectRenderedTransform(gameObject);
    if (!transform) return undefined;
    if (!isGameObjectActiveInActiveScene(gameObject)) return undefined;
    const camera = gameObject.scene.cameras.main;
    const { x: camX, y: camY } = camera.midPoint;
    const cameraZoom = camera.zoom;

    // Adjust volume based on the zoom level
    const minZoom = 0.5;
    const maxZoom = 8;
    const minVolume = 30;
    let volume: number;

    if (cameraZoom <= minZoom) {
      volume = minVolume;
    } else if (cameraZoom >= maxZoom) {
      volume = 100;
    } else {
      volume = minVolume + ((cameraZoom - minZoom) / (maxZoom - minZoom)) * 100;
    }

    // Apply any override in soundConfig
    if (soundConfig?.volume !== undefined) {
      volume = (soundConfig.volume * volume) / 100;
    }

    const volumeNormalized = this.normalizeSfxVolume(volume);

    // Compute source position relative to the camera center
    const offsetX = transform.x - camX;
    const offsetY = transform.y - camY;
    const offsetZ = 0; // does not affect in RTS top-down view

    // Shrink audible range as you zoom in:
    // World-space viewport size = camera.width / camera.zoom
    // Use whichever dimension is larger for maxDistance
    const viewWidthWorld = camera.width / cameraZoom;
    const viewHeightWorld = camera.height / cameraZoom;
    const maxAudible = Math.max(viewWidthWorld, viewHeightWorld);

    return {
      volume: volumeNormalized,
      source: {
        x: offsetX,
        y: offsetY,
        z: offsetZ,
        orientationX: 0,
        orientationY: 0,
        orientationZ: -1,
        refDistance: 50,
        rolloffFactor: 1,
        // audible out to the current viewport size
        maxDistance: maxAudible,
        panningModel: "HRTF",
        distanceModel: "linear",
        coneOuterGain: 0.3
      },
      mute: soundConfig?.mute ?? false,
      loop: soundConfig?.loop ?? false,
      delay: soundConfig?.delay ?? 0,
      detune: soundConfig?.detune ?? 0,
      seek: soundConfig?.seek ?? 0,
      rate: soundConfig?.rate ?? 1
    } satisfies Phaser.Types.Sound.SoundConfig;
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
      if (!sound.isPlaying) return;
      const isMusic = this.ost.includes(sound.key);
      const newVolume = isMusic ? this.musicVolumeNormalized : this.sfxVolumeNormalized;
      sound.setVolume(newVolume);
    }
    console.log("Volume updated. Music:", this.musicVolumeNormalized, "SFX:", this.sfxVolumeNormalized);
  }

  private destroy() {
    this.destroyed = true;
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
