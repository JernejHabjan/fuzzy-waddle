import { FactionType } from "@fuzzy-waddle/probable-waffle-protocol";
import type Phaser from "phaser";
import { FactionHudPanel } from "../faction-hud-panel";
import { resolveHudFactionSkin } from "../hud-faction-skin";

describe("FactionHudPanel", () => {
  function createPanel() {
    const backdrop = {
      x: -128,
      y: -99,
      originX: 0.5,
      originY: 0.5,
      displayWidth: 235,
      displayHeight: 188,
      setVisible: jest.fn().mockReturnThis()
    };
    const border = {
      x: -256,
      y: -197,
      originX: 0,
      originY: 0,
      displayWidth: 256,
      displayHeight: 197,
      setVisible: jest.fn().mockReturnThis()
    };
    const artwork = {
      texture: { key: "hud-tivara-actions" },
      setOrigin: jest.fn().mockReturnThis(),
      setDisplaySize: jest.fn().mockReturnThis(),
      setTexture: jest.fn().mockReturnThis(),
      setVisible: jest.fn().mockReturnThis()
    };
    const blocker = {
      setOrigin: jest.fn().mockReturnThis(),
      setInteractive: jest.fn().mockReturnThis(),
      setVisible: jest.fn().mockReturnThis()
    };
    const addImage = jest.fn().mockReturnValue(artwork);
    const addZone = jest.fn().mockReturnValue(blocker);
    const content = {
      add: jest.fn().mockReturnThis(),
      setScale: jest.fn().mockReturnThis(),
      setPosition: jest.fn().mockReturnThis()
    };
    const addAt = jest.fn();
    const getIndex = jest.fn().mockImplementation((object) => (object === backdrop ? 0 : 1));
    const exists = jest.fn().mockReturnValue(true);
    const panel = {
      scene: { add: { image: addImage, zone: addZone, container: () => content }, textures: { exists } },
      addAt,
      getIndex,
      add: jest.fn(),
      remove: jest.fn()
    };
    const skin = new FactionHudPanel(
      panel as unknown as Phaser.GameObjects.Container,
      backdrop as unknown as Phaser.GameObjects.NineSlice,
      "actions",
      border as unknown as Phaser.GameObjects.NineSlice
    );
    return { skin, artwork, backdrop, border, blocker, addImage, addZone, addAt, exists, content };
  }

  it("scales the controls around the frame center and restores the original size in neutral mode", () => {
    const { skin, content } = createPanel();
    skin.fitContent([], 0.75);
    skin.setSkin("tivara");
    expect(content.setScale).toHaveBeenLastCalledWith(0.75);
    expect(content.setPosition).toHaveBeenLastCalledWith(-32, -24.625);
    skin.setSkin(undefined);
    expect(content.setScale).toHaveBeenLastCalledWith(1);
    expect(content.setPosition).toHaveBeenLastCalledWith(-0, -0);
  });

  it("replaces the neutral surfaces while preserving their artwork and input bounds", () => {
    const { skin, artwork, backdrop, border, blocker, addImage, addZone, addAt } = createPanel();
    expect(skin.setSkin("tivara")).toBe(true);
    expect(addImage).toHaveBeenCalledWith(border.x, border.y, "hud-tivara-actions");
    expect(addAt).toHaveBeenCalledWith(artwork, 2);
    expect(artwork.setOrigin).toHaveBeenCalledWith(border.originX, border.originY);
    expect(artwork.setDisplaySize).toHaveBeenCalledWith(border.displayWidth, border.displayHeight);
    expect(addZone).toHaveBeenCalledWith(backdrop.x, backdrop.y, backdrop.displayWidth, backdrop.displayHeight);
    expect(blocker.setOrigin).toHaveBeenCalledWith(backdrop.originX, backdrop.originY);
    expect(blocker.setInteractive).toHaveBeenCalledTimes(1);
    expect(addAt).toHaveBeenCalledWith(blocker, 1);
    expect(backdrop.setVisible).toHaveBeenLastCalledWith(false);
    expect(border.setVisible).toHaveBeenLastCalledWith(false);
    expect(blocker.setVisible).toHaveBeenLastCalledWith(true);
  });

  it("reuses artwork and exposes the neutral background when a skin is cleared or unavailable", () => {
    const { skin, artwork, backdrop, border, blocker, addImage, addZone, exists } = createPanel();
    skin.setSkin("tivara");
    expect(skin.setSkin("skaduwee")).toBe(true);
    expect(addImage).toHaveBeenCalledTimes(1);
    expect(addZone).toHaveBeenCalledTimes(1);
    expect(artwork.setTexture).toHaveBeenCalledWith("hud-skaduwee-actions");
    expect(skin.setSkin(undefined)).toBe(false);
    expect(artwork.setVisible).toHaveBeenLastCalledWith(false);
    expect(blocker.setVisible).toHaveBeenLastCalledWith(false);
    expect(backdrop.setVisible).toHaveBeenLastCalledWith(true);
    expect(border.setVisible).toHaveBeenLastCalledWith(true);

    exists.mockReturnValue(false);
    expect(skin.setSkin("tivara")).toBe(false);
    expect(artwork.setVisible).toHaveBeenLastCalledWith(false);
  });

  it("selects only the playable faction skins", () => {
    expect(resolveHudFactionSkin(FactionType.Tivara)).toBe("tivara");
    expect(resolveHudFactionSkin(FactionType.Skaduwee)).toBe("skaduwee");
    expect(resolveHudFactionSkin(undefined)).toBeUndefined();
  });
});
