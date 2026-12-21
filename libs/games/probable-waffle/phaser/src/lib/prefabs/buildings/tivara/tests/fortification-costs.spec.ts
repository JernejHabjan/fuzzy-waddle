import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { TALL_HIGH_GROUND_THRESHOLD } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/high-ground-constants";
import { watchTowerDefinition } from "../WatchTower/watch-tower.definition";
import { tallStoneTowerDefinition } from "../tall-stone-tower/tall-stone-tower.definition";
import { woodenTowerDefinition } from "../../shared/wooden-tower/wooden-tower.definition";
import { tallWoodenTowerDefinition } from "../../shared/tall-wooden-tower/tall-wooden-tower.definition";
import { wallDefinition } from "../wall/wall.definition";
import { stairsDefinition } from "../stairs/stairs.definition";

describe("Tivara fortification construction costs", () => {
  it("uses the shared reduced stone prices for towers, walls and stairs", () => {
    expect(watchTowerDefinition.components.productionCost.resources[ResourceType.Stone]).toBe(150);
    expect(wallDefinition.components.productionCost.resources[ResourceType.Stone]).toBe(15);
    expect(stairsDefinition.components.productionCost.resources[ResourceType.Stone]).toBe(15);
  });

  it("configures TallStoneTower and TallWoodenTower as taller, weaker 2x2 towers", () => {
    expect(tallStoneTowerDefinition.components.representable.tileFootprintOffsets).toHaveLength(4);
    expect(tallWoodenTowerDefinition.components.representable.tileFootprintOffsets).toHaveLength(4);

    expect(tallStoneTowerDefinition.components.navigable.navigableHeight).toBeGreaterThanOrEqual(
      TALL_HIGH_GROUND_THRESHOLD
    );
    expect(tallStoneTowerDefinition.components.navigable.navigableHeight).toBeGreaterThan(
      watchTowerDefinition.components.navigable.navigableHeight
    );
    expect(tallWoodenTowerDefinition.components.navigable.navigableHeight).toBeGreaterThanOrEqual(
      TALL_HIGH_GROUND_THRESHOLD
    );
    expect(tallWoodenTowerDefinition.components.navigable.navigableHeight).toBeGreaterThan(
      woodenTowerDefinition.components.navigable.navigableHeight
    );

    expect(tallStoneTowerDefinition.components.health.maxHealth).toBeLessThan(
      watchTowerDefinition.components.health.maxHealth
    );
    expect(tallWoodenTowerDefinition.components.health.maxHealth).toBeLessThan(
      woodenTowerDefinition.components.health.maxHealth
    );

    expect(tallStoneTowerDefinition.components.navigable.enterHeight).toBe(64);
    expect(tallStoneTowerDefinition.components.navigable.exitHeight).toBe(64);
    expect(tallWoodenTowerDefinition.components.navigable.enterHeight).toBe(64);
    expect(tallWoodenTowerDefinition.components.navigable.exitHeight).toBe(64);
  });
});
