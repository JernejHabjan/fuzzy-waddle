import Phaser from "phaser";
import {
  AOTA_LOGO_ANIMATION_KEYS,
  AOTA_LOGO_ATLAS_KEY,
  AOTA_LOGO_DEFAULT_TINT,
  AOTA_LOGO_FRAMES,
  AotaLogo,
  ensureAotaLogoAnimations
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
      Animations?: { Events?: { ANIMATION_COMPLETE?: string } };
      TintModes?: { FILL?: number };
      GameObjects?: { Sprite?: { prototype: Record<string, unknown> } };
    };
    phaserMock.Animations = phaserMock.Animations ?? {};
    phaserMock.Animations.Events = phaserMock.Animations.Events ?? {};
    phaserMock.Animations.Events.ANIMATION_COMPLETE =
      phaserMock.Animations.Events.ANIMATION_COMPLETE ?? "animationcomplete";
    phaserMock.TintModes = phaserMock.TintModes ?? { FILL: 1 };
    phaserMock.TintModes.FILL = phaserMock.TintModes.FILL ?? 1;

    const spriteProto = phaserMock.GameObjects?.Sprite?.prototype;
    if (spriteProto) {
      spriteProto["setTint"] = spriteProto["setTint"] ?? jest.fn().mockReturnThis();
      spriteProto["setTintMode"] = spriteProto["setTintMode"] ?? jest.fn().mockReturnThis();
      spriteProto["play"] = spriteProto["play"] ?? jest.fn().mockReturnThis();
      spriteProto["stop"] = spriteProto["stop"] ?? jest.fn().mockReturnThis();
      spriteProto["setFrame"] = spriteProto["setFrame"] ?? jest.fn().mockReturnThis();
      spriteProto["on"] = spriteProto["on"] ?? jest.fn().mockReturnThis();
      spriteProto["off"] = spriteProto["off"] ?? jest.fn().mockReturnThis();
      spriteProto["destroy"] = spriteProto["destroy"] ?? jest.fn();
    }
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("registers both normal and condensed reveal animations idempotently", () => {
    const scene = createMockScene();

    ensureAotaLogoAnimations(scene);
    ensureAotaLogoAnimations(scene);

    expect(scene.anims.create).toHaveBeenCalledTimes(2);
    expect(scene.anims.create).toHaveBeenCalledWith({
      key: AOTA_LOGO_ANIMATION_KEYS.normal,
      frames: AOTA_LOGO_FRAMES.normal.map((frame) => ({ key: AOTA_LOGO_ATLAS_KEY, frame })),
      frameRate: 10,
      repeat: 0
    });
    expect(scene.anims.create).toHaveBeenCalledWith({
      key: AOTA_LOGO_ANIMATION_KEYS.condensed,
      frames: AOTA_LOGO_FRAMES.condensed.map((frame) => ({ key: AOTA_LOGO_ATLAS_KEY, frame })),
      frameRate: 10,
      repeat: 0
    });
  });

  it("applies default gold tint in FILL mode and plays the reveal animation on construction", () => {
    const scene = createMockScene();
    const setTint = jest.spyOn(AotaLogo.prototype, "setTint").mockReturnThis();
    const setTintMode = jest.spyOn(AotaLogo.prototype, "setTintMode").mockReturnThis();
    const play = jest.spyOn(AotaLogo.prototype, "play").mockReturnThis();
    const on = jest.spyOn(AotaLogo.prototype, "on").mockReturnThis();

    const logo = new AotaLogo(scene, 100, 40, "normal");

    expect(logo.variant).toBe("normal");
    expect(setTint).toHaveBeenCalledWith(AOTA_LOGO_DEFAULT_TINT);
    expect(setTintMode).toHaveBeenCalledWith(Phaser.TintModes.FILL);
    expect(play).toHaveBeenCalledWith(AOTA_LOGO_ANIMATION_KEYS.normal, false);
    expect(on).toHaveBeenCalledWith(
      Phaser.Animations.Events.ANIMATION_COMPLETE,
      expect.any(Function),
      logo
    );
  });

  it("switches to the final frame of the new variant once the initial reveal has completed", () => {
    const scene = createMockScene();
    const setFrame = jest.spyOn(AotaLogo.prototype, "setFrame").mockReturnThis();
    const stop = jest.spyOn(AotaLogo.prototype, "stop").mockReturnThis();
    const play = jest.spyOn(AotaLogo.prototype, "play").mockReturnThis();

    const logo = new AotaLogo(scene, 0, 0, "normal", { autoPlay: false });
    logo.setVariant("condensed");

    expect(logo.variant).toBe("condensed");
    expect(stop).toHaveBeenCalledTimes(1);
    expect(setFrame).toHaveBeenLastCalledWith(AOTA_LOGO_FRAMES.condensed[AOTA_LOGO_FRAMES.condensed.length - 1]);
    expect(play).not.toHaveBeenCalled();
  });

  it("detaches the animation complete listener on destroy", () => {
    const scene = createMockScene();
    const off = jest.spyOn(AotaLogo.prototype, "off").mockReturnThis();

    const logo = new AotaLogo(scene, 0, 0, "condensed", { autoPlay: false });
    logo.destroy();

    expect(off).toHaveBeenCalledWith(
      Phaser.Animations.Events.ANIMATION_COMPLETE,
      expect.any(Function),
      logo
    );
  });
});
