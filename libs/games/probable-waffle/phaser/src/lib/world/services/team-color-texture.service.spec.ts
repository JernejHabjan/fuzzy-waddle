import Phaser from "phaser";
import {
  applyTeamColorToGameObject,
  buildTeamColorKey,
  getBaseTeamColorKey,
  getOrCreateTeamColorAnimationKey,
  getOrCreateTeamColorTextureKey
} from "./team-color-texture.service";

function createMockTextureManager(pixelData: number[], frames: Record<string, Partial<Phaser.Textures.Frame>> = {}) {
  const textures = new Map<string, any>();
  const sourceImage = { width: 2, height: 1 };
  const nearestFilter = Phaser.Textures?.FilterMode?.NEAREST ?? 1;
  const baseTexture = {
    source: [{ image: sourceImage, width: 2, height: 1, scaleMode: nearestFilter }],
    frames: {
      __BASE: { sourceIndex: 0, cutX: 0, cutY: 0, cutWidth: 2, cutHeight: 1 },
      ...frames
    }
  };
  textures.set("units", baseTexture);

  const createdFrames: Array<{
    name: string;
    sourceIndex: number;
    cutX: number;
    cutY: number;
    cutWidth: number;
    cutHeight: number;
    frame: any;
  }> = [];
  const createdTexture = {
    add: jest.fn(
      (name: string, sourceIndex: number, cutX: number, cutY: number, cutWidth: number, cutHeight: number) => {
        const frame: any = {
          setTrim: jest.fn(),
          customPivot: false,
          pivotX: 0,
          pivotY: 0,
          customData: undefined
        };
        createdFrames.push({ name, sourceIndex, cutX, cutY, cutWidth, cutHeight, frame });
        return frame;
      }
    ),
    setFilter: jest.fn()
  };

  const originalCreateElement = document.createElement.bind(document);
  const putImageData = jest.fn();
  const createElementSpy = jest.spyOn(document, "createElement").mockImplementation((tag: string) => {
    if (tag === "canvas") {
      return {
        width: 0,
        height: 0,
        getContext: () => ({
          drawImage: jest.fn(),
          getImageData: () => ({ data: new Uint8ClampedArray(pixelData) }),
          putImageData
        })
      } as unknown as HTMLCanvasElement;
    }
    return originalCreateElement(tag);
  });

  const manager = {
    exists: jest.fn((key: string) => textures.has(key)),
    get: jest.fn((key: string) => textures.get(key)),
    create: jest.fn((key: string, _source: unknown) => {
      textures.set(key, createdTexture);
      return createdTexture;
    })
  };

  return {
    manager,
    textures,
    createdTexture,
    createdFrames,
    putImageData,
    restore: () => createElementSpy.mockRestore()
  };
}

describe("team-color-texture.service", () => {
  it("builds and strips deterministic __tc_<hex6> keys", () => {
    expect(buildTeamColorKey("units", 0x2563eb)).toBe("units__tc_2563eb");
    expect(buildTeamColorKey("units__tc_dc2626", 0x2563eb)).toBe("units__tc_2563eb");
    expect(getBaseTeamColorKey("units__tc_dc2626")).toBe("units");
    expect(getBaseTeamColorKey("units")).toBe("units");
  });

  it("bakes a team-colored texture once, copies multi-page frames/trim/pivot, and preserves NEAREST filter", () => {
    const mock = createMockTextureManager([255, 0, 255, 255, 100, 100, 100, 255], {
      "idle_0.png": {
        sourceIndex: 0,
        cutX: 0,
        cutY: 0,
        cutWidth: 1,
        cutHeight: 1,
        trimmed: true,
        realWidth: 4,
        realHeight: 4,
        x: 1,
        y: 2,
        width: 1,
        height: 1,
        customPivot: true,
        pivotX: 0.5,
        pivotY: 0.9,
        customData: { tag: "unit" }
      }
    });
    const scene = { textures: mock.manager } as unknown as Phaser.Scene;

    const first = getOrCreateTeamColorTextureKey(scene, "units", 0x2563eb);
    const second = getOrCreateTeamColorTextureKey(scene, "units__tc_2563eb", 0x2563eb);

    expect(first).toBe("units__tc_2563eb");
    expect(second).toBe("units__tc_2563eb");
    expect(mock.manager.create).toHaveBeenCalledTimes(1);
    expect(mock.putImageData).toHaveBeenCalledTimes(1);
    expect(mock.createdTexture.setFilter).toHaveBeenCalledWith(Phaser.Textures?.FilterMode?.NEAREST ?? 1);
    expect(mock.createdFrames).toHaveLength(1);
    expect(mock.createdFrames[0]!.frame.setTrim).toHaveBeenCalledWith(4, 4, 1, 2, 1, 1);
    expect(mock.createdFrames[0]!.frame.customPivot).toBe(true);
    expect(mock.createdFrames[0]!.frame.pivotX).toBe(0.5);
    expect(mock.createdFrames[0]!.frame.customData).toEqual({ tag: "unit" });

    mock.restore();
  });

  it("skips creating duplicate textures when a source image has zero magenta pixels", () => {
    const mock = createMockTextureManager([100, 80, 60, 255, 200, 200, 200, 255]);
    const scene = { textures: mock.manager } as unknown as Phaser.Scene;

    const result1 = getOrCreateTeamColorTextureKey(scene, "units", 0xdc2626);
    const result2 = getOrCreateTeamColorTextureKey(scene, "units", 0x2563eb);

    expect(result1).toBe("units");
    expect(result2).toBe("units");
    expect(mock.manager.create).not.toHaveBeenCalled();

    mock.restore();
  });

  it("clones animations with team-colored texture keys", () => {
    const mock = createMockTextureManager([255, 0, 255, 255, 100, 100, 100, 255]);
    const anims = new Map<string, any>();
    anims.set("archer_walk", {
      frames: [{ textureKey: "units", textureFrame: "0", duration: 0 }],
      frameRate: 8,
      duration: 100,
      repeat: -1,
      repeatDelay: 0,
      yoyo: false,
      showBeforeDelay: false,
      showOnStart: false,
      hideOnComplete: false,
      skipMissedFrames: true,
      delay: 0,
      randomFrame: false
    });
    const scene = {
      textures: mock.manager,
      anims: {
        exists: jest.fn((key: string) => anims.has(key)),
        get: jest.fn((key: string) => anims.get(key)),
        create: jest.fn((cfg: any) => anims.set(cfg.key, cfg))
      }
    } as unknown as Phaser.Scene;

    const animKey = getOrCreateTeamColorAnimationKey(scene, "archer_walk", 0xdc2626);
    expect(animKey).toBe("archer_walk__tc_dc2626");
    expect(anims.get(animKey).frames[0].key).toBe("units__tc_dc2626");

    mock.restore();
  });

  it("applies and clears team colors recursively on containers", () => {
    const mock = createMockTextureManager([255, 0, 255, 255, 100, 100, 100, 255]);
    const scene = { textures: mock.manager } as unknown as Phaser.Scene;
    const child = {
      scene,
      texture: { key: "units" },
      frame: { name: "0" },
      setTexture: jest.fn(function (this: any, key: string) {
        this.texture = { key };
      })
    };
    const container = { scene, list: [child] } as unknown as Phaser.GameObjects.GameObject;

    applyTeamColorToGameObject(container, 0x2563eb);
    expect(child.setTexture).toHaveBeenCalledWith("units__tc_2563eb", "0");

    applyTeamColorToGameObject(container, undefined);
    expect(child.setTexture).toHaveBeenLastCalledWith("units", "0");

    mock.restore();
  });

  it("preserves custom originX/originY when setTexture resets origin from customPivot", () => {
    const mock = createMockTextureManager([255, 0, 255, 255, 100, 100, 100, 255]);
    const scene = { textures: mock.manager } as unknown as Phaser.Scene;
    const towerSprite = {
      scene,
      texture: { key: "units" },
      frame: { name: "watchtower.png" },
      originX: 0.5,
      originY: 0.8364,
      setOrigin: jest.fn(function (this: any, ox: number, oy: number) {
        this.originX = ox;
        this.originY = oy;
      }),
      setTexture: jest.fn(function (this: any, key: string) {
        this.texture = { key };
        // Simulate Phaser's setFrame() overwriting origin from frame.customPivot (0.5, 0.5)
        this.originX = 0.5;
        this.originY = 0.5;
      })
    };
    const towerContainer = { scene, list: [towerSprite] } as unknown as Phaser.GameObjects.GameObject;

    applyTeamColorToGameObject(towerContainer, 0x2563eb);
    expect(towerSprite.setOrigin).toHaveBeenCalledWith(0.5, 0.8364);
    expect(towerSprite.originY).toBeCloseTo(0.8364, 4);

    mock.restore();
  });
});
