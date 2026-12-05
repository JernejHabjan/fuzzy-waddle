import type { AoeZoneData } from "@fuzzy-waddle/probable-waffle-protocol";
import { AoeZoneManager } from "./aoe-zone-manager";

type TestManager = {
  createZoneVisual: (zone: AoeZoneData) => void;
  removeZoneVisual: (id: string) => void;
  destroy: () => void;
};

describe("persistent spell audio", () => {
  it("uses the zone position and cleans up a looping sprite on removal and shutdown", () => {
    const graphics = {
      setPosition: jest.fn(),
      clear: jest.fn(),
      fillStyle: jest.fn(),
      fillEllipse: jest.fn(),
      lineStyle: jest.fn(),
      strokeEllipse: jest.fn(),
      destroy: jest.fn()
    };
    const sound = { stop: jest.fn(), destroy: jest.fn(), setLoop: jest.fn() };
    const play = jest.fn(() => sound);
    const timer = { destroy: jest.fn() };
    const manager: TestManager = Object.assign(Object.create(AoeZoneManager.prototype), {
      scene: {
        add: { graphics: () => graphics },
        time: { addEvent: () => timer },
        cache: { audio: { exists: () => true }, json: { get: () => ({ spritemap: { loop: {} } }) } }
      },
      zoneVisuals: new Map(),
      activeZones: [],
      audioService: { playSpatialAudioSprite: play }
    });
    const zone: AoeZoneData = {
      id: "one",
      spellType: "fire",
      worldPosition: { x: 100, y: 200 },
      radius: 1,
      duration: 1000,
      remainingTime: 1000,
      tickInterval: 100,
      affectsAllies: false,
      affectsEnemies: true,
      sourcePlayerId: 1,
      sounds: { loop: { key: "loaded", spriteName: "loop" } }
    };
    manager.createZoneVisual(zone);
    expect(graphics.setPosition).toHaveBeenCalledWith(100, 200);
    expect(play).toHaveBeenCalledWith(graphics, "loaded", "loop", { loop: true, volume: 50 });
    expect(sound.setLoop).toHaveBeenCalledWith(true);
    manager.removeZoneVisual("one");
    expect(sound.stop).toHaveBeenCalledTimes(1);
    expect(sound.destroy).toHaveBeenCalledTimes(1);
    manager.createZoneVisual(zone);
    manager.destroy();
    expect(sound.stop).toHaveBeenCalledTimes(2);
    expect(sound.destroy).toHaveBeenCalledTimes(2);
    expect(timer.destroy).toHaveBeenCalledTimes(2);
  });
});
