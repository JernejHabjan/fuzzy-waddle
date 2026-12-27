import Phaser from "phaser";
import { IconHelper } from "./IconHelper";

jest.mock("../../../world/services/team-color-texture.service", () => ({
  getOrCreateTeamColorTextureKey: (_scene: unknown, key: string) => key
}));

describe("campaign character portraits", () => {
  it.each(["campaign-maurai", "campaign-garunn", "campaign-sivra", "campaign-skardin"])(
    "fits the visible pixels from %s into the icon",
    (key) => {
      const originalFrame = { trimmed: true, sourceIndex: 1, cutX: 20, cutY: 30, cutWidth: 28, cutHeight: 56 };
      const frames = new Map<string, object>([["idle.png", originalFrame]]);
      const texture = {
        has: (name: string) => frames.has(name),
        get: (name: string) => frames.get(name),
        add: jest.fn((name: string) => frames.set(name, { width: 28, height: 56 }))
      };
      const scene = { textures: { exists: () => true, get: () => texture } };
      const image = {
        scene,
        width: 192,
        height: 192,
        setTexture: jest.fn(function (this: { width: number; height: number }) {
          this.width = 28;
          this.height = 56;
        }),
        setOrigin: jest.fn(),
        setDisplaySize: jest.fn()
      };

      IconHelper.setIcon(
        image as unknown as Phaser.GameObjects.Image,
        key,
        "idle.png",
        { x: 0.5, y: 0.5 },
        { maxWidth: 32, maxHeight: 32 },
        0xffffff
      );
      IconHelper.setIcon(
        image as unknown as Phaser.GameObjects.Image,
        key,
        "idle.png",
        { x: 0.5, y: 0.5 },
        { maxWidth: 32, maxHeight: 32 },
        0xffffff
      );

      expect(texture.add).toHaveBeenCalledTimes(1);
      expect(texture.add).toHaveBeenCalledWith("__portrait__idle.png", 1, 20, 30, 28, 56);
      expect(image.setTexture).toHaveBeenCalledWith(key, "__portrait__idle.png");
      expect(image.setDisplaySize).toHaveBeenCalledWith(16, 32);
      expect(frames.get("idle.png")).toBe(originalFrame);
    }
  );
});
