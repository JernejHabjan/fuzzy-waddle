import Phaser from "phaser";
import { OrderData } from "../../../ai/OrderData";
import { onObjectReady } from "../../../data/game-object-helper";
import { AudioService } from "../../../world/services/audio.service";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { OrderType } from "../../../ai/order-type";
import { getActorComponent } from "../../../data/actor-component";
import { GathererComponent } from "../resource/gatherer-component";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import type { AudioDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/audio-definition";
import type { SoundDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-definition";
import type { AdditionalAudioConfig } from "../../../world/services/additionalAudioConfig";

export class AudioActorComponent {
  private audioService?: AudioService;
  private playedSoundIndexes: { [key in SoundType | string]?: number[] } = {};
  private lastPlayedSoundIndex: { [key in SoundType | string]?: number } = {};
  private previousSoundType: SoundType | string | null = null;

  constructor(
    public readonly gameObject: Phaser.GameObjects.GameObject,
    public audioDefinition: AudioDefinition | null = null
  ) {
    onObjectReady(gameObject, this.init, this);
  }

  playOrderSound(action: OrderData) {
    this.playSound(this.getActionSound(action), this.mapOrderTypeToSoundType(action.orderType), false);
  }

  playCustomSound(key: SoundType | string) {
    this.playSound(this.getCustomSound(key), key, false);
  }

  playSpatialCustomSound(key: SoundType | string) {
    this.playSound(this.getCustomSound(key), key, true);
  }

  private init() {
    this.audioService = getSceneService(this.gameObject.scene, AudioService);
  }

  private getActionSound(action: OrderData) {
    return this.getSound(this.mapOrderTypeToSoundType(action.orderType));
  }

  private getCustomSound(key: SoundType | string) {
    return this.getSound(key);
  }

  private getSound(key: SoundType | string | null): SoundDefinition | null {
    if (!this.audioDefinition || !key) return null;

    const extraSoundDefinitions = this.audioDefinition.sounds[SoundType.SelectExtra];
    // adjust the key to SelectExtra if we just played the last selection sound
    if (
      key === SoundType.Select &&
      extraSoundDefinitions?.length &&
      this.playedSoundIndexes[SoundType.Select]?.length === 0
    ) {
      key = SoundType.SelectExtra;
    }

    const soundDefinitions = this.audioDefinition.sounds[key];
    if (!soundDefinitions) return null;

    if (!this.playedSoundIndexes[key]?.length) {
      this.playedSoundIndexes[key] = this.shuffleArray([...Array(soundDefinitions.length).keys()]);
    }

    const playedIndexes = this.playedSoundIndexes[key];
    if (!playedIndexes || playedIndexes.length === 0) return null;

    let soundIndex = playedIndexes.pop();
    if (soundDefinitions.length > 1 && soundIndex === this.lastPlayedSoundIndex[key] && playedIndexes.length > 0) {
      soundIndex = playedIndexes.pop();
    }

    if (this.playedSoundIndexes[SoundType.SelectExtra]?.length === 0) {
      // reset the played sound indexes for SelectExtra
      this.playedSoundIndexes[SoundType.Select] = this.shuffleArray([...Array(soundDefinitions.length).keys()]);
    }

    this.lastPlayedSoundIndex[key] = soundIndex;

    return soundDefinitions[soundIndex!]!;
  }

  private playSound(soundDefinition: SoundDefinition | null, key: SoundType | string | null, spatial: boolean) {
    if (!this.audioService || !soundDefinition || !key) return;

    if (this.previousSoundType === key) return;

    if (this.previousSoundType !== null) {
      this.audioService.stopSound(soundDefinition.key);
    }

    this.previousSoundType = key;
    const additionalConfig = {
      onComplete: () => {
        this.previousSoundType = null;
      }
    } satisfies AdditionalAudioConfig;
    const playback = spatial
      ? this.audioService.playSpatialAudioSprite(
          this.gameObject,
          soundDefinition.key,
          soundDefinition.spriteName,
          undefined,
          additionalConfig
        )
      : this.audioService.playAudioSprite(soundDefinition.key, soundDefinition.spriteName, undefined, additionalConfig);
    if (playback === null) {
      this.previousSoundType = null;
    }
  }

  private shuffleArray(array: number[]): number[] {
    for (let i = array.length - 1; i > 0; i--) {
      // random can be used here as it's just for shuffling sounds
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j]!, array[i]!];
    }
    return array;
  }

  private mapOrderTypeToSoundType(orderType: OrderType): SoundType | null {
    switch (orderType) {
      case OrderType.Attack:
        return SoundType.Attack;
      case OrderType.Build:
        return SoundType.Build;
      case OrderType.Gather:
        return this.getGatherSoundType();
      case OrderType.Move:
      case OrderType.Patrol:
        return SoundType.Move;
      case OrderType.ReturnResources:
        return SoundType.Move;
      case OrderType.Stop:
      case OrderType.HoldPosition:
        return SoundType.Stop;
      case OrderType.Repair:
        return SoundType.Repair;
      case OrderType.Heal:
        return SoundType.Heal;
      case OrderType.EnterContainer:
        return SoundType.EnterContainer;
      default:
        return null;
    }
  }

  private getGatherSoundType(): SoundType | null {
    const gathererComponent = getActorComponent(this.gameObject, GathererComponent);
    if (!gathererComponent) return null;
    return gathererComponent.getGatherSound();
  }
}
