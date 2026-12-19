import Phaser from "phaser";
import {
  AOTA_LOGO_ANIMATION_KEY,
  AOTA_LOGO_ATLAS_KEY,
  AOTA_LOGO_DEFAULT_TINT,
  AOTA_LOGO_FRAMES,
  AotaLogo,
  ensureAotaLogoAnimation
} from "../AotaLogo";

function createMockScene() {
  const registered = new Set<string>();
  const anims = {
    exists: jest.fn((key: string) => registered.has(key)),
    create: jest.fn((config: { key: string }) => {
      registered.add(config.key);
      return config;
    })
  };

  return {
    anims,
    registered
  } as unknown as Phaser.Scene & {
    anims: { exists: jest.Mock; create: jest.Mock };
    registered: Set<string>;
  };
}

describe("AotaLogo", () => {
  beforeAll(() => {
    const phaserMock = Phaser as unknown as {
      TintModes?: { FILL?: number };
      GameObjects?: { Sprite?: { prototype: Record<string, unknown> } };
    };
    phaserMock.TintModes = phaserMock.TintModes ?? { FILL: 1 };
    phaserMock.TintModes.FILL = phaserMock.TintModes.FILL ?? 1;

    const spriteProto = phaserMock.GameObjects?.Sprite?.prototype;
    if (spriteProto) {
      spriteProto["setTint"] = spriteProto["setTint"] ?? jest.fn().mockReturnThis();
      spriteProto["setTintMode"] = spriteProto["setTintMode"] ?? jest.fn().mockReturnThis();
      spriteProto["play"] = spriteProto["play"] ?? jest.fn().mockReturnThis();
      spriteProto["setFrame"] = spriteProto["setFrame"] ?? jest.fn().mockReturnThis();
    }
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("registers the condensed reveal animation idempotently", () => {
    const scene = createMockScene();

    ensureAotaLogoAnimation(scene);
    ensureAotaLogoAnimation(scene);

    expect(scene.anims.create).toHaveBeenCalledTimes(1);
    expect(scene.anims.create).toHaveBeenCalledWith({
      key: AOTA_LOGO_ANIMATION_KEY,
      frames: AOTA_LOGO_FRAMES.map((frame) => ({ key: AOTA_LOGO_ATLAS_KEY, frame })),
      frameRate: 10,
      repeat: 0
    });
  });

  it("applies default gold tint in FILL mode and plays the reveal animation on construction", () => {
    const scene = createMockScene();
    const setTint = jest.spyOn(AotaLogo.prototype, "setTint").mockReturnThis();
    const setTintMode = jest.spyOn(AotaLogo.prototype, "setTintMode").mockReturnThis();
    const play = jest.spyOn(AotaLogo.prototype, "play").mockReturnThis();

    new AotaLogo(scene, 100, 40);

    expect(setTint).toHaveBeenCalledWith(AOTA_LOGO_DEFAULT_TINT);
    expect(setTintMode).toHaveBeenCalledWith(Phaser.TintModes.FILL);
    expect(play).toHaveBeenCalledWith(AOTA_LOGO_ANIMATION_KEY, false);
  });

  it("does not autoplay when autoPlay is false", () => {
    const scene = createMockScene();
    const play = jest.spyOn(AotaLogo.prototype, "play").mockReturnThis();

    new AotaLogo(scene, 0, 0, { autoPlay: false });

    expect(play).not.toHaveBeenCalled();
  });
});
