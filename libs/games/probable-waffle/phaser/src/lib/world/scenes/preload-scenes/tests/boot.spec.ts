import { Boot, toPhaserSvgDataUri } from "../Boot";
import * as loadingModel from "../loading-screen-model";

describe("Boot", () => {
  afterEach(() => jest.restoreAllMocks());

  it("loads the bot portrait without requesting a generated human avatar", () => {
    const boot = Object.create(Boot.prototype) as Boot;
    const load = { pack: jest.fn(), image: jest.fn(), svg: jest.fn() };
    const textures = { exists: jest.fn().mockReturnValue(false) };
    const avatarProvider = { getAvatar: jest.fn().mockReturnValue("data:image/png;base64,AAAA") };
    Object.assign(boot, { load, textures, baseGameData: { gameInstance: {}, avatarProvider } });
    Object.defineProperty(boot, "mapInfo", { value: {} });
    jest.spyOn(loadingModel, "buildLoadingScreenModel").mockReturnValue({
      players: [
        { isAi: true, avatarTextureKey: loadingModel.BOT_AVATAR_TEXTURE_KEY, avatarSeed: "bot" },
        { isAi: false, avatarTextureKey: "human-key", avatarSeed: "human" }
      ]
    } as unknown as loadingModel.LoadingScreenModel);

    boot.preload();

    expect(load.svg).toHaveBeenCalledWith(
      loadingModel.BOT_AVATAR_TEXTURE_KEY,
      "assets/probable-waffle/loading/bot-avatar.svg",
      { width: 64, height: 64 }
    );
    expect(avatarProvider.getAvatar).toHaveBeenCalledTimes(1);
    expect(avatarProvider.getAvatar).toHaveBeenCalledWith("human");
    expect(load.image).toHaveBeenCalledWith("human-key", "data:image/png;base64,AAAA");
  });

  it("loads the bot portrait when no avatar provider is available", () => {
    const boot = Object.create(Boot.prototype) as Boot;
    const load = { pack: jest.fn(), image: jest.fn(), svg: jest.fn() };
    Object.assign(boot, {
      load,
      textures: { exists: jest.fn().mockReturnValue(false) },
      baseGameData: { gameInstance: {} }
    });
    Object.defineProperty(boot, "mapInfo", { value: {} });
    jest.spyOn(loadingModel, "buildLoadingScreenModel").mockReturnValue({
      players: [{ isAi: true, avatarTextureKey: loadingModel.BOT_AVATAR_TEXTURE_KEY }]
    } as unknown as loadingModel.LoadingScreenModel);

    boot.preload();

    expect(load.svg).toHaveBeenCalledWith(
      loadingModel.BOT_AVATAR_TEXTURE_KEY,
      "assets/probable-waffle/loading/bot-avatar.svg",
      { width: 64, height: 64 }
    );
  });

  it("preloads the gui asset pack when the gui atlas is not cached yet", () => {
    const boot = Object.create(Boot.prototype) as Boot & Record<string, unknown>;
    const load = { pack: jest.fn(), image: jest.fn(), svg: jest.fn() };
    const textures = { exists: jest.fn().mockReturnValue(false) };
    Object.assign(boot, { load, textures, baseGameData: undefined });

    boot.preload();

    expect(load.pack).toHaveBeenCalledWith("pack", "assets/probable-waffle/asset-packers/preload-asset-pack.json");
    expect(load.pack).toHaveBeenCalledWith(
      "asset-pack-gui",
      "assets/probable-waffle/asset-packers/asset-pack-probable-waffle-gui.json"
    );
  });

  it("skips reloading the gui asset pack when the gui atlas already exists", () => {
    const boot = Object.create(Boot.prototype) as Boot & Record<string, unknown>;
    const load = { pack: jest.fn(), image: jest.fn(), svg: jest.fn() };
    const textures = { exists: jest.fn((key: string) => key === "gui") };
    Object.assign(boot, { load, textures, baseGameData: undefined });

    boot.preload();

    expect(load.pack).toHaveBeenCalledTimes(1);
    expect(load.pack).toHaveBeenCalledWith("pack", "assets/probable-waffle/asset-packers/preload-asset-pack.json");
  });
});

describe("toPhaserSvgDataUri", () => {
  it("converts utf8 URL-encoded SVG data URIs (such as DiceBear output) to base64 for Phaser XHRLoader", () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16"/></svg>';
    const utf8DataUri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

    const converted = toPhaserSvgDataUri(utf8DataUri);

    expect(converted).toBeDefined();
    expect(converted?.startsWith("data:image/svg+xml;base64,")).toBe(true);
    const base64Payload = converted?.split(";base64,").pop() ?? "";
    expect(atob(base64Payload)).toBe(svg);
  });

  it("preserves valid base64 SVG data URIs and normalizes header casing", () => {
    const svg = "<svg></svg>";
    const base64DataUri = `DATA:image/svg+xml;BASE64,${btoa(svg)}`;

    const converted = toPhaserSvgDataUri(base64DataUri);

    expect(converted).toBe(`data:image/svg+xml;base64,${btoa(svg)}`);
  });

  it("returns undefined for malformed SVG data URIs", () => {
    expect(toPhaserSvgDataUri("data:image/svg+xml;utf8,%E0%A4%A")).toBeUndefined();
    expect(toPhaserSvgDataUri("data:image/svg+xml;base64,not valid base64!!!")).toBeUndefined();
    expect(toPhaserSvgDataUri("data:image/svg+xml")).toBeUndefined();
    expect(toPhaserSvgDataUri("data:image/png;base64,AAAA")).toBeUndefined();
  });
});
