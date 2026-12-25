import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { pwActorDefinitions } from "../../../../definitions/actor-definitions";

const FOOD_ORCHARD_TREES = [
  ObjectNames.BananaTree,
  ObjectNames.CoconutTree,
  ObjectNames.LemonTree,
  ObjectNames.PlumTree,
  ObjectNames.RedAppleTree
] as const;

const WOOD_TREE_VARIANTS = [
  ObjectNames.WoodlandTree,
  ObjectNames.AutumnTree,
  ObjectNames.BurnedTree,
  ObjectNames.FestiveFir,
  ObjectNames.FloweringTree,
  ObjectNames.OrnamentalFruitTree,
  ObjectNames.MossyTree,
  ObjectNames.TropicalPalm,
  ObjectNames.SnowyTree,
  ObjectNames.SnowyChristmasTree
] as const;

describe("tree variant resource definitions (#1042)", () => {
  it.each(FOOD_ORCHARD_TREES)("configures %s as a regrowing food orchard tree", (treeName) => {
    const def = pwActorDefinitions[treeName];
    expect(def.components?.resourceSource?.resourceType).toBe(ResourceType.Food);
    expect(def.components?.resourceSource?.respawnOnDepletion).toBe(true);
    expect(def.components?.tendable?.autoStart).toBe(true);
    expect(def.components?.selectable).toBeDefined();
    expect(def.components?.collider?.enabled).toBe(true);
    expect(def.components?.representable?.flatView?.tile).toBe("wood_2");
    expect(def.components?.audio?.sounds?.[SoundType.Select]?.length).toBeGreaterThan(0);
  });

  it.each(WOOD_TREE_VARIANTS)("configures %s as a harvestable wood resource source", (treeName) => {
    const def = pwActorDefinitions[treeName];
    expect(def.components?.resourceSource?.resourceType).toBe(ResourceType.Wood);
    expect(def.components?.resourceSource?.maximumResources).toBeGreaterThan(0);
    expect(def.components?.selectable).toBeDefined();
    expect(def.components?.collider?.enabled).toBe(true);
    expect(def.components?.representable?.width).toBeGreaterThan(0);
    expect(def.components?.representable?.height).toBeGreaterThan(0);
    expect(def.components?.audio?.sounds?.[SoundType.Select]?.length).toBeGreaterThan(0);
    expect(def.components?.audio?.sounds?.["depleted"]?.length).toBeGreaterThan(0);
  });

  it("keeps BrokenTree as a non-resource decorative trunk", () => {
    const def = pwActorDefinitions[ObjectNames.BrokenTree];
    expect(def.components?.resourceSource).toBeUndefined();
    expect(def.components?.selectable).toBeUndefined();
  });
});
