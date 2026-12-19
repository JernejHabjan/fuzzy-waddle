import Phaser from "phaser";
import { Subject } from "rxjs";
import type { IsoDirection } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/iso-directions";
import { WeaponType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/weapon-type";
import { getActorComponent } from "../../../../data/actor-component";
import { onObjectReady } from "../../../../data/game-object-helper";
import { ActorTranslateComponent } from "../../../../entity/components/movement/actor-translate-component";
import { HealthComponent } from "../../../../entity/components/combat/components/health-component";
import { weaponDefinitions } from "../../../../entity/components/combat/weapon-definitions";
import { EffectsAnims } from "../../../../animations/effects";
import {
  SharedActorActionsSfxVaseBreakSounds,
  SharedActorActionsSfxVaseThrowSounds
} from "../../../../sfx/shared-actor-actions-sfx";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { ALCHEMIST_VASE_FRAMES, pickAlchemistVaseFrame } from "../../../weapons/TivaraAlchemistVase";
import {
  ALCHEMIST_CARPET_ANIM_NE,
  ALCHEMIST_CARPET_ANIM_SW,
  ALCHEMIST_CARPET_DEFAULT_FRAME,
  ALCHEMIST_CARPET_TEXTURE_KEY,
  resolveAlchemistCarpetOrientation
} from "./tivara_alchemist_anims";
import { AlchemistCarpetVisual } from "./alchemist-carpet-visual";

import factionsAtlas from "../../../../../assets/probable-waffle/atlas/factions.json";
import effectsAnimsJson from "../../../../../assets/probable-waffle/atlas/anims/effects.json";
import alchemistAnimsJson from "../../../../../assets/probable-waffle/spritesheets/characters/tivara/alchemist/alchemist_anim.json";
import sharedActorActionsAudioJson from "../../../../../assets/probable-waffle/sfx/shared actor actions.json";

jest.mock("../../../../data/game-object-helper", () => ({
  onObjectReady: jest.fn((_obj: unknown, cb: () => void, scope: unknown) => {
    cb.call(scope);
  })
}));

jest.mock("../../../../data/actor-component", () => ({
  getActorComponent: jest.fn()
}));

jest.mock("../../../../world/services/scene-component-helpers", () => ({
  getSceneService: jest.fn()
}));

jest.mock("../../../../world/services/lighting/lighting-game-object-meta", () => ({
  markGameObjectAmbientResponsive: jest.fn()
}));

describe("Alchemist flying carpet, vase projectile & break effect", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (onObjectReady as jest.Mock).mockImplementation((_obj: unknown, cb: () => void, scope: unknown) => {
      cb.call(scope);
    });
  });

  describe("resolveAlchemistCarpetOrientation", () => {
    it.each<[IsoDirection, string, boolean]>([
      ["southwest", ALCHEMIST_CARPET_ANIM_SW, false],
      ["southeast", ALCHEMIST_CARPET_ANIM_SW, true],
      ["northeast", ALCHEMIST_CARPET_ANIM_NE, false],
      ["northwest", ALCHEMIST_CARPET_ANIM_NE, true],
      ["south", ALCHEMIST_CARPET_ANIM_SW, false],
      ["west", ALCHEMIST_CARPET_ANIM_SW, false],
      ["east", ALCHEMIST_CARPET_ANIM_SW, true],
      ["north", ALCHEMIST_CARPET_ANIM_NE, false]
    ])("maps %s to %s (flipX=%s)", (direction, expectedAnim, expectedFlipX) => {
      expect(resolveAlchemistCarpetOrientation(direction)).toEqual({
        animationKey: expectedAnim,
        flipX: expectedFlipX
      });
    });
  });

  describe("AlchemistCarpetVisual lifecycle", () => {
    function createHarness() {
      const directionSubject = new Subject<IsoDirection>();
      const postUpdateListeners: Array<{ fn: () => void; ctx: unknown }> = [];
      const actorOnceListeners = new Map<string, Array<{ fn: () => void; ctx: unknown }>>();

      const carpetSprite = {
        setOrigin: jest.fn().mockReturnThis(),
        setFlipX: jest.fn().mockReturnThis(),
        setPosition: jest.fn().mockReturnThis(),
        setDepth: jest.fn().mockReturnThis(),
        setVisible: jest.fn().mockReturnThis(),
        setAlpha: jest.fn().mockReturnThis(),
        setScale: jest.fn().mockReturnThis(),
        play: jest.fn().mockImplementation(function (this: { anims: { currentAnim: { key: string } | null } }, key: string) {
          this.anims.currentAnim = { key };
          return this;
        }),
        destroy: jest.fn(),
        anims: { currentAnim: null as { key: string } | null }
      };

      const lightingService = { registerDynamicGameObject: jest.fn() };
      (getSceneService as jest.Mock).mockReturnValue(lightingService);
      (getActorComponent as jest.Mock).mockImplementation((_actor: unknown, token: unknown) => {
        if (token === ActorTranslateComponent) {
          return { onDirectionChanged: directionSubject.asObservable() };
        }
        return undefined;
      });

      const scene = {
        add: {
          sprite: jest.fn().mockReturnValue(carpetSprite)
        },
        anims: {
          exists: jest.fn().mockReturnValue(true)
        },
        events: {
          on: jest.fn((event: string, fn: () => void, ctx: unknown) => {
            if (event === Phaser.Scenes.Events.POST_UPDATE) {
              postUpdateListeners.push({ fn, ctx });
            }
          }),
          off: jest.fn((event: string, fn: () => void, ctx: unknown) => {
            if (event === Phaser.Scenes.Events.POST_UPDATE) {
              const idx = postUpdateListeners.findIndex((l) => l.fn === fn && l.ctx === ctx);
              if (idx >= 0) postUpdateListeners.splice(idx, 1);
            }
          })
        }
      };

      const alchemist = {
        scene: scene as unknown as Phaser.Scene | undefined,
        active: true,
        x: 120,
        y: 240,
        originX: 0.5,
        originY: 0.9,
        depth: 50,
        visible: true,
        alpha: 1,
        scaleX: 1,
        scaleY: 1,
        once: jest.fn((event: string, fn: () => void, ctx: unknown) => {
          const list = actorOnceListeners.get(event) ?? [];
          list.push({ fn, ctx });
          actorOnceListeners.set(event, list);
        }),
        off: jest.fn()
      };

      return { alchemist, carpetSprite, directionSubject, lightingService, postUpdateListeners, actorOnceListeners, scene };
    }

    it("spawns the waving carpet behind the alchemist, reacts to direction changes, and syncs on POST_UPDATE", () => {
      const h = createHarness();
      new AlchemistCarpetVisual(h.alchemist as unknown as Phaser.GameObjects.Sprite);

      expect(h.scene.add.sprite).toHaveBeenCalledWith(
        120,
        246,
        ALCHEMIST_CARPET_TEXTURE_KEY,
        ALCHEMIST_CARPET_DEFAULT_FRAME
      );
      expect(h.lightingService.registerDynamicGameObject).toHaveBeenCalledWith(h.carpetSprite);
      expect(h.carpetSprite.play).toHaveBeenCalledWith(ALCHEMIST_CARPET_ANIM_SW, true);
      expect(h.carpetSprite.setDepth).toHaveBeenCalledWith(49.99);

      h.directionSubject.next("northwest");
      expect(h.carpetSprite.setFlipX).toHaveBeenCalledWith(true);
      expect(h.carpetSprite.play).toHaveBeenCalledWith(ALCHEMIST_CARPET_ANIM_NE, true);

      h.alchemist.x = 300;
      h.alchemist.y = 400;
      h.alchemist.depth = 75;
      h.alchemist.visible = false;
      h.alchemist.alpha = 0.5;
      for (const listener of h.postUpdateListeners) {
        listener.fn.call(listener.ctx);
      }

      expect(h.carpetSprite.setPosition).toHaveBeenLastCalledWith(300, 406);
      expect(h.carpetSprite.setDepth).toHaveBeenLastCalledWith(74.99);
      expect(h.carpetSprite.setVisible).toHaveBeenLastCalledWith(false);
      expect(h.carpetSprite.setAlpha).toHaveBeenLastCalledWith(0.5);
    });

    it("cleans up scene listeners and destroys carpet even when alchemist.scene is cleared on destroy", () => {
      const h = createHarness();
      new AlchemistCarpetVisual(h.alchemist as unknown as Phaser.GameObjects.Sprite);

      expect(h.postUpdateListeners).toHaveLength(1);
      h.alchemist.scene = undefined;
      for (const listener of h.actorOnceListeners.get(Phaser.GameObjects.Events.DESTROY) ?? []) {
        listener.fn.call(listener.ctx);
      }

      expect(h.postUpdateListeners).toHaveLength(0);
      expect(h.carpetSprite.destroy).toHaveBeenCalledTimes(1);
      expect(h.directionSubject.observed).toBe(false);
    });

    it("destroys carpet when alchemist emits KilledEvent", () => {
      const h = createHarness();
      new AlchemistCarpetVisual(h.alchemist as unknown as Phaser.GameObjects.Sprite);

      for (const listener of h.actorOnceListeners.get(HealthComponent.KilledEvent) ?? []) {
        listener.fn.call(listener.ctx);
      }

      expect(h.carpetSprite.destroy).toHaveBeenCalledTimes(1);
      expect(h.postUpdateListeners).toHaveLength(0);
    });
  });

  describe("Vase projectile, break effect, SFX & packed asset integrity", () => {
    it("picks across all 3 vase projectile variants", () => {
      expect(pickAlchemistVaseFrame(0)).toBe(ALCHEMIST_VASE_FRAMES[0]);
      expect(pickAlchemistVaseFrame(0.5)).toBe(ALCHEMIST_VASE_FRAMES[1]);
      expect(pickAlchemistVaseFrame(0.99)).toBe(ALCHEMIST_VASE_FRAMES[2]);
    });

    it("wires AlchemistVase weapon impact animation and throw/break SFX", () => {
      const vaseWeapon = weaponDefinitions[WeaponType.AlchemistVase];
      expect(vaseWeapon.projectile.impactAnimation.anims).toEqual(EffectsAnims.vaseBreakAnimations);
      expect(vaseWeapon.sounds.fire).toEqual(SharedActorActionsSfxVaseThrowSounds);
      expect(vaseWeapon.sounds.hit).toEqual(SharedActorActionsSfxVaseBreakSounds);
    });

    it("bundles carpet, vase, vase-break, and SFX entries in atlas and audio manifests", () => {
      const packedFrames = new Set(factionsAtlas.textures.flatMap((t) => t.frames.map((f) => f.filename)));
      for (const frame of ALCHEMIST_VASE_FRAMES) {
        expect(packedFrames.has(frame)).toBe(true);
      }
      for (let i = 1; i <= 6; i++) {
        expect(packedFrames.has(`characters/tivara/alchemist_carpet/sw/${i}.png`)).toBe(true);
        expect(packedFrames.has(`characters/tivara/alchemist_carpet/ne/${i}.png`)).toBe(true);
        expect(packedFrames.has(`effects/vase-break/vase-break${i}.png`)).toBe(true);
      }

      const alchemistAnimMap = new Map(alchemistAnimsJson.anims.map((a) => [a.key, a]));
      expect(alchemistAnimMap.get("idle_left")?.frames[0]?.frame).toBe("sit/left/1.png");
      expect(alchemistAnimMap.get("idle_down")?.frames[0]?.frame).toBe("sit/down/1.png");
      expect(alchemistAnimMap.get(ALCHEMIST_CARPET_ANIM_SW)?.frames).toHaveLength(6);
      expect(alchemistAnimMap.get(ALCHEMIST_CARPET_ANIM_NE)?.frames).toHaveLength(6);

      const vaseBreakAnim = effectsAnimsJson.anims.find((a) => a.key === EffectsAnims.ANIM_VASE_BREAK);
      expect(vaseBreakAnim?.frames).toHaveLength(6);

      expect(sharedActorActionsAudioJson.spritemap).toHaveProperty("vase-throw");
      expect(sharedActorActionsAudioJson.spritemap).toHaveProperty("vase-break");
    });
  });
});
