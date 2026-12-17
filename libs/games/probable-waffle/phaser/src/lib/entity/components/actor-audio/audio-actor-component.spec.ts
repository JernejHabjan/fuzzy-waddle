import Phaser from "phaser";
import { AudioActorComponent } from "./audio-actor-component";
import { AudioService } from "../../../world/services/audio.service";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import type { AdditionalAudioConfig } from "../../../world/services/additionalAudioConfig";

jest.mock("../../../data/game-object-helper", () => ({
  onObjectReady: (_obj: unknown, cb: () => void, ctx: unknown) => cb.call(ctx)
}));

const mockAudioService = {
  playAudioSprite: jest.fn(),
  playSpatialAudioSprite: jest.fn(),
  stopSound: jest.fn()
};

jest.mock("../../../world/services/scene-component-helpers", () => ({
  getSceneService: (_scene: unknown, token: unknown) => (token === AudioService ? mockAudioService : undefined)
}));

describe("AudioActorComponent", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("plays single-clip sounds reliably on consecutive selections", () => {
    mockAudioService.playAudioSprite.mockImplementation(
      (_key: string, _sprite: string, _cfg: unknown, extra?: AdditionalAudioConfig) => {
        extra?.onComplete?.();
      }
    );

    const gameObject = { scene: {} } as unknown as Phaser.GameObjects.GameObject;
    const component = new AudioActorComponent(gameObject, {
      sounds: {
        [SoundType.Select]: [{ key: "actors buildings", spriteName: "building-select-forge" }]
      }
    });

    component.playCustomSound(SoundType.Select);
    component.playCustomSound(SoundType.Select);
    component.playCustomSound(SoundType.Select);

    expect(mockAudioService.playAudioSprite).toHaveBeenCalledTimes(3);
    expect(mockAudioService.playAudioSprite).toHaveBeenNthCalledWith(
      2,
      "actors buildings",
      "building-select-forge",
      undefined,
      expect.objectContaining({ onComplete: expect.any(Function) })
    );
  });

  it("plays multi-clip spatial sounds without ever returning undefined", () => {
    mockAudioService.playSpatialAudioSprite.mockImplementation(
      (_go: unknown, _key: string, _sprite: string, _cfg: unknown, extra?: AdditionalAudioConfig) => {
        extra?.onComplete?.();
      }
    );

    const gameObject = { scene: {} } as unknown as Phaser.GameObjects.GameObject;
    const component = new AudioActorComponent(gameObject, {
      sounds: {
        [SoundType.Select]: [
          { key: "actors animals", spriteName: "boar-selection-1" },
          { key: "actors animals", spriteName: "boar-selection-2" }
        ]
      }
    });

    for (let i = 0; i < 6; i++) {
      component.playSpatialCustomSound(SoundType.Select);
    }

    expect(mockAudioService.playSpatialAudioSprite).toHaveBeenCalledTimes(6);
    for (const call of mockAudioService.playSpatialAudioSprite.mock.calls) {
      expect(["boar-selection-1", "boar-selection-2"]).toContain(call[2]);
    }
  });

  it("does not lock previousSoundType when a spatial sound is culled out of range", () => {
    mockAudioService.playSpatialAudioSprite
      .mockReturnValueOnce(null)
      .mockImplementationOnce(
        (_go: unknown, _key: string, _sprite: string, _cfg: unknown, extra?: AdditionalAudioConfig) => {
          extra?.onComplete?.();
          return { isPlaying: true };
        }
      );

    const gameObject = { scene: {} } as unknown as Phaser.GameObjects.GameObject;
    const component = new AudioActorComponent(gameObject, {
      sounds: {
        [SoundType.Damage]: [{ key: "actors mobs", spriteName: "skeleton-damage" }]
      }
    });

    component.playSpatialCustomSound(SoundType.Damage);
    component.playSpatialCustomSound(SoundType.Damage);

    expect(mockAudioService.playSpatialAudioSprite).toHaveBeenCalledTimes(2);
  });
});
