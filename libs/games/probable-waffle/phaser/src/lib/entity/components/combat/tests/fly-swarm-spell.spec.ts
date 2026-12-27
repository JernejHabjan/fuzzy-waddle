import fs from "node:fs";
import path from "node:path";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { ObjectNames, ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import { researchDefinitions } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/research/research-definitions";
import { spellDefinitions } from "../spell-definitions";
import { pwActorDefinitions } from "../../../../prefabs/definitions/actor-definitions";
import { actorPrefabs } from "../../../../data/actor-prefabs";
import { autocastTargetRelation } from "../../../../prefabs/ai-agents/actions/pawn-agent-spells";
import {
  ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_1,
  ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_2,
  ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_3
} from "../../../../prefabs/characters/tivara/tivara-magician-male/tivara_magician_male_anim";
import FlySwarm from "../../../../prefabs/spells/fly-swarm/FlySwarm";
import Phaser from "phaser";

describe("FlySwarm spell and TivaraMagicianMale", () => {
  it("defines FlySwarm as a reusable enemy-targeted autocast summon spell", () => {
    const spell = spellDefinitions[SpellType.FlySwarm];
    expect(spell).toBeDefined();
    expect(spell.spawnPrefab).toEqual({
      prefabName: ObjectNames.FlySwarm,
      duration: 15000,
      inheritOwner: true
    });
    expect(spell.autocastDefault).toBe(true);
    expect(spell.requiresResearch).toBeUndefined();
    expect(autocastTargetRelation(spell)).toBe("enemy");
  });

  it("wires FlySwarm onto both OrcMagician and TivaraMagicianMale with spellCasting enabled", () => {
    for (const actorName of [ObjectNames.OrcMagician, ObjectNames.TivaraMagicianMale]) {
      const def = pwActorDefinitions[actorName];
      expect(def.components?.spell?.availableSpells).toContain(SpellType.FlySwarm);
      expect(def.systems?.spellCasting?.enabled).toBe(true);
    }
  });

  it("registers FlySwarm as a flying attacking actor prefab and definition", () => {
    expect(actorPrefabs[ObjectNames.FlySwarm]).toBe(FlySwarm);
    const def = pwActorDefinitions[ObjectNames.FlySwarm];
    expect(def.components?.flying?.height).toBeGreaterThan(0);
    expect(def.components?.attack?.attacks.length).toBeGreaterThan(0);
    expect(def.systems?.movement?.enabled).toBe(true);
    expect(def.systems?.action?.enabled).toBe(true);
  });

  it("cleans up FlySwarm particle cloud graphics and timer on destroy", () => {
    const destroyTimer = jest.fn();
    const destroyGraphics = jest.fn();
    const graphics = {
      active: true,
      clear: jest.fn(),
      fillStyle: jest.fn(),
      fillEllipse: jest.fn(),
      fillCircle: jest.fn(),
      destroy: destroyGraphics
    };
    let destroyCallback: (() => void) | undefined;
    const fakeScene = {
      add: { graphics: jest.fn(() => graphics) },
      time: { addEvent: jest.fn(() => ({ destroy: destroyTimer })) }
    } as unknown as Phaser.Scene;

    const containerProto = Phaser.GameObjects.Container.prototype as unknown as {
      add: () => unknown;
      setInteractive: () => unknown;
      once?: (event: string | symbol, fn: () => void, context?: unknown) => unknown;
    };
    const origOnce = containerProto.once;
    containerProto.once = function (this: unknown, event: string | symbol, fn: () => void, context?: unknown) {
      if (event === Phaser.GameObjects.Events.DESTROY) destroyCallback = fn.bind(context ?? this);
      return this;
    };
    const protoAdd = jest.spyOn(Phaser.GameObjects.Container.prototype, "add").mockImplementation(function (this: unknown) {
      return this as Phaser.GameObjects.Container;
    });
    const protoInteractive = jest
      .spyOn(Phaser.GameObjects.Container.prototype, "setInteractive")
      .mockImplementation(function (this: unknown) {
        return this as Phaser.GameObjects.Container;
      });

    try {
      const swarm = new FlySwarm(fakeScene, 10, 20);
      expect(swarm.name).toBe(ObjectNames.FlySwarm);
      expect(graphics.fillCircle).toHaveBeenCalled();
      expect(destroyCallback).toBeDefined();
      destroyCallback?.();
      expect(destroyTimer).toHaveBeenCalledTimes(1);
      expect(destroyGraphics).toHaveBeenCalledTimes(1);
    } finally {
      protoAdd.mockRestore();
      protoInteractive.mockRestore();
      if (origOnce === undefined) {
        delete containerProto.once;
      } else {
        containerProto.once = origOnce;
      }
    }
  });

  it("registers TivaraMagicianMale in AnkGuard production and Sandhold level 2/3 upgrades", () => {
    expect(actorPrefabs[ObjectNames.TivaraMagicianMale]).toBeDefined();
    expect(pwActorDefinitions[ObjectNames.AnkGuard].components?.production?.availableProduceActors).toContain(
      ObjectNames.TivaraMagicianMale
    );
    expect(pwActorDefinitions[ObjectNames.Sandhold].components?.research?.availableResearch).toEqual(
      expect.arrayContaining([
        ResearchType.TivaraMagicianUpgradeLevel2,
        ResearchType.TivaraMagicianUpgradeLevel3
      ])
    );
    expect(researchDefinitions[ResearchType.TivaraMagicianUpgradeLevel2].upgradesUnit).toEqual({
      unitType: ObjectNames.TivaraMagicianMale,
      targetLevel: 2
    });
    expect(researchDefinitions[ResearchType.TivaraMagicianUpgradeLevel3].upgradesUnit).toEqual({
      unitType: ObjectNames.TivaraMagicianMale,
      targetLevel: 3
    });
  });

  it("aligns all TivaraMagicianMale level 1/2/3 animation keys with the packed LPC animation document", () => {
    const animJsonPath = path.resolve(
      __dirname,
      "../../../../../assets/probable-waffle/animations/tivara-magician-male.json"
    );
    const animDoc = JSON.parse(fs.readFileSync(animJsonPath, "utf8")) as { anims: { key: string }[] };
    const availableKeys = new Set(animDoc.anims.map((a) => a.key));

    for (const animMap of [
      ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_1,
      ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_2,
      ANIM_TIVARA_MAGICIAN_MALE_DEFINITION_LEVEL_3
    ]) {
      for (const directions of Object.values(animMap)) {
        for (const entry of Object.values(directions ?? {})) {
          expect(availableKeys.has(entry.key)).toBe(true);
        }
      }
    }
  });
});
