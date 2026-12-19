import Phaser from "phaser";
import type { VisionDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/vision-definition";
import { VisionComponent } from "../vision-component";

describe("VisionComponent", () => {
  it("ignores inactive or foreign-scene actors before querying their position", () => {
    const scene = {} as Phaser.Scene;
    const source = { scene, active: true } as unknown as Phaser.GameObjects.GameObject;
    const vision = new VisionComponent(source, { range: 5 } as VisionDefinition);

    expect(vision.isActorVisible({ scene: {}, active: true } as unknown as Phaser.GameObjects.GameObject)).toBe(false);
    expect(vision.isActorVisible({ scene, active: false } as unknown as Phaser.GameObjects.GameObject)).toBe(false);
  });

  it("emits VisibilityByCurrentPlayerChangedEvent only when visibility transitions", () => {
    const events = new Phaser.Events.EventEmitter();
    const source = Object.assign(events, { scene: {}, active: true }) as unknown as Phaser.GameObjects.GameObject;
    const vision = new VisionComponent(source, { range: 5 } as VisionDefinition);
    const changes: boolean[] = [];

    source.on(VisionComponent.VisibilityByCurrentPlayerChangedEvent, (visible: boolean) => changes.push(visible));

    vision.visibilityByCurrentPlayer = false;
    vision.visibilityByCurrentPlayer = true;
    vision.visibilityByCurrentPlayer = true;
    vision.visibilityByCurrentPlayer = false;
    vision.visibilityByCurrentPlayer = false;
    vision.setData({ visibilityByCurrentPlayer: false });
    vision.setData({ visibilityByCurrentPlayer: true });
    vision.setData({ visibilityByCurrentPlayer: true });

    expect(changes).toEqual([true, false, true]);
    expect(vision.visibilityByCurrentPlayer).toBe(true);
  });
});
