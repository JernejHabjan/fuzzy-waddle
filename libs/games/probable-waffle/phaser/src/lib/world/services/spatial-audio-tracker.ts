import Phaser from "phaser";
import { getGameObjectRenderedTransform, isGameObjectActiveInActiveScene } from "../../data/game-object-helper";

const MIN_SPATIAL_ZOOM = 0.5;
const MAX_SPATIAL_ZOOM = 8;
const MIN_SPATIAL_VOLUME_PERCENT = 30;
const MAX_SPATIAL_VOLUME_PERCENT = 100;
const SPATIAL_AUDIBLE_RADIUS_FACTOR = 1.2;
const SPATIAL_REF_DISTANCE_RATIO = 0.2;

/**
 * Owns live Web Audio listener syncing, zoom-scaled distance attenuation, and per-frame
 * source tracking for active spatial sounds within a scene.
 */
export class SpatialAudioTracker {
  private readonly activeSounds = new Map<
    Phaser.Sound.BaseSound,
    {
      sound: Phaser.Sound.NoAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.WebAudioSound;
      gameObject: Phaser.GameObjects.GameObject;
      baseVolumePercentage?: number;
    }
  >();
  private lastListenerX?: number;
  private lastListenerY?: number;
  private lastZoom?: number;
  private lastWidth?: number;
  private lastHeight?: number;
  private volumeVersion = 0;
  private lastAppliedVolumeVersion = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly normalizeSfxVolume: (volumePercentage: number) => number
  ) {}

  computeVolumeNormalized(zoomVolumePercentage: number, baseVolumePercentage?: number): number {
    const clampedBase = baseVolumePercentage !== undefined ? Math.max(0, baseVolumePercentage) : undefined;
    const scaledPercentage =
      clampedBase !== undefined ? (clampedBase * zoomVolumePercentage) / 100 : zoomVolumePercentage;
    return this.normalizeSfxVolume(scaledPercentage);
  }

  getCameraMetrics(camera?: Phaser.Cameras.Scene2D.Camera | null) {
    if (!camera) return undefined;
    const zoom = Math.max(camera.zoom || 1, 0.0001);
    const { x: camX, y: camY } = camera.midPoint;
    const halfWidthWorld = camera.width / zoom / 2;
    const halfHeightWorld = camera.height / zoom / 2;
    const maxDistance = Math.max(2, Math.hypot(halfWidthWorld, halfHeightWorld) * SPATIAL_AUDIBLE_RADIUS_FACTOR);
    const refDistance = Math.min(maxDistance - 1, Math.max(1, maxDistance * SPATIAL_REF_DISTANCE_RATIO));
    const clampedZoom = Phaser.Math.Clamp(zoom, MIN_SPATIAL_ZOOM, MAX_SPATIAL_ZOOM);
    const zoomFactor = (clampedZoom - MIN_SPATIAL_ZOOM) / (MAX_SPATIAL_ZOOM - MIN_SPATIAL_ZOOM);
    const zoomVolumePercentage =
      MIN_SPATIAL_VOLUME_PERCENT + zoomFactor * (MAX_SPATIAL_VOLUME_PERCENT - MIN_SPATIAL_VOLUME_PERCENT);

    return {
      camX,
      camY,
      zoom,
      width: camera.width,
      height: camera.height,
      refDistance,
      maxDistance,
      zoomVolumePercentage
    };
  }

  buildSpatialConfig(
    gameObject: Phaser.GameObjects.GameObject,
    soundConfig?: Phaser.Types.Sound.SoundConfig
  ): Phaser.Types.Sound.SoundConfig | undefined {
    const transform = getGameObjectRenderedTransform(gameObject);
    if (!transform) return undefined;
    if (!isGameObjectActiveInActiveScene(gameObject)) return undefined;
    const metrics = this.getCameraMetrics(gameObject.scene.cameras?.main);
    if (!metrics) return undefined;

    return {
      volume: this.computeVolumeNormalized(metrics.zoomVolumePercentage, soundConfig?.volume),
      source: {
        x: transform.x,
        y: transform.y,
        z: 0,
        orientationX: 0,
        orientationY: 0,
        orientationZ: -1,
        refDistance: metrics.refDistance,
        rolloffFactor: 1,
        maxDistance: metrics.maxDistance,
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

  syncListenerPosition(camX: number, camY: number): void {
    if (this.lastListenerX === camX && this.lastListenerY === camY) return;
    this.lastListenerX = camX;
    this.lastListenerY = camY;
    const soundManager = this.scene.sound as
      | (Partial<Phaser.Sound.WebAudioSoundManager> & {
          context?: { listener?: { positionX?: { value: number }; positionY?: { value: number } } };
        })
      | undefined;
    soundManager?.setListenerPosition?.(camX, camY);
    const listener = soundManager?.context?.listener;
    if (listener?.positionX && listener?.positionY) {
      listener.positionX.value = camX;
      listener.positionY.value = camY;
    }
  }

  shouldCullPlayback(
    gameObject: Phaser.GameObjects.GameObject,
    adjustedConfig: Phaser.Types.Sound.SoundConfig
  ): boolean {
    const metrics = this.getCameraMetrics(gameObject.scene.cameras?.main);
    if (!metrics) return false;
    this.syncListenerPosition(metrics.camX, metrics.camY);
    if (adjustedConfig.loop || !adjustedConfig.source) return false;
    const distance = Math.hypot(
      (adjustedConfig.source.x ?? 0) - metrics.camX,
      (adjustedConfig.source.y ?? 0) - metrics.camY
    );
    return distance >= (adjustedConfig.source.maxDistance ?? metrics.maxDistance);
  }

  track(
    sound: Phaser.Sound.NoAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.WebAudioSound | null,
    gameObject: Phaser.GameObjects.GameObject,
    baseVolumePercentage?: number
  ): void {
    if (!sound) return;
    this.activeSounds.set(sound, { sound, gameObject, baseVolumePercentage });
    sound.once(Phaser.Sound.Events.COMPLETE, () => {
      this.activeSounds.delete(sound);
    });
  }

  untrack(sound: Phaser.Sound.BaseSound): void {
    this.activeSounds.delete(sound);
  }

  update(): void {
    const metrics = this.getCameraMetrics(this.scene.cameras?.main);
    if (!metrics) return;
    this.syncListenerPosition(metrics.camX, metrics.camY);

    const scalingChanged =
      this.lastZoom !== metrics.zoom ||
      this.lastWidth !== metrics.width ||
      this.lastHeight !== metrics.height ||
      this.lastAppliedVolumeVersion !== this.volumeVersion;
    this.lastZoom = metrics.zoom;
    this.lastWidth = metrics.width;
    this.lastHeight = metrics.height;
    this.lastAppliedVolumeVersion = this.volumeVersion;

    if (this.activeSounds.size === 0) return;

    for (const [soundKey, entry] of this.activeSounds) {
      if (!entry.sound.isPlaying && !entry.sound.isPaused) {
        this.activeSounds.delete(soundKey);
        continue;
      }
      const webSound = entry.sound as Partial<Phaser.Sound.WebAudioSound> & { spatialNode?: PannerNode | null };
      if (isGameObjectActiveInActiveScene(entry.gameObject)) {
        const transform = getGameObjectRenderedTransform(entry.gameObject);
        if (transform) {
          if (webSound.spatialNode) {
            webSound.spatialNode.positionX.value = transform.x;
            webSound.spatialNode.positionY.value = transform.y;
          } else if (typeof webSound.x === "number" && typeof webSound.y === "number") {
            webSound.x = transform.x;
            webSound.y = transform.y;
          }
        }
      }
      if (scalingChanged) {
        if (webSound.spatialNode) {
          webSound.spatialNode.refDistance = metrics.refDistance;
          webSound.spatialNode.maxDistance = metrics.maxDistance;
        }
        entry.sound.setVolume(this.computeVolumeNormalized(metrics.zoomVolumePercentage, entry.baseVolumePercentage));
      }
    }
  }

  applyVolumeChangeToTracked(sound: Phaser.Sound.HTML5AudioSound | Phaser.Sound.WebAudioSound): boolean {
    const entry = this.activeSounds.get(sound);
    if (!entry) return false;
    const metrics = this.getCameraMetrics(this.scene.cameras?.main);
    if (!metrics) return false;
    sound.setVolume(this.computeVolumeNormalized(metrics.zoomVolumePercentage, entry.baseVolumePercentage));
    return true;
  }

  markVolumeChanged(): void {
    this.volumeVersion++;
    this.lastAppliedVolumeVersion = this.volumeVersion;
  }

  clear(): void {
    this.activeSounds.clear();
  }
}
