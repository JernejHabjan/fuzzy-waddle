import {
  getHighGroundRangeBonusForElevationDelta,
  HIGH_GROUND_THRESHOLD,
  TALL_HIGH_GROUND_BONUS_MULTIPLIER,
  TALL_HIGH_GROUND_THRESHOLD
} from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/high-ground-constants";
import { tallStoneTowerDefinition } from "../../../../prefabs/buildings/tivara/tall-stone-tower/tall-stone-tower.definition";
import { tallWoodenTowerDefinition } from "../../../../prefabs/buildings/shared/tall-wooden-tower/tall-wooden-tower.definition";
import { watchTowerDefinition } from "../../../../prefabs/buildings/tivara/WatchTower/watch-tower.definition";
import { woodenTowerDefinition } from "../../../../prefabs/buildings/shared/wooden-tower/wooden-tower.definition";

describe("tiered high-ground range scaling", () => {
  it("returns 0 when below the base high-ground threshold or weapon has no bonus", () => {
    expect(getHighGroundRangeBonusForElevationDelta(0, 1)).toBe(0);
    expect(getHighGroundRangeBonusForElevationDelta(HIGH_GROUND_THRESHOLD - 1, 2)).toBe(0);
    expect(getHighGroundRangeBonusForElevationDelta(TALL_HIGH_GROUND_THRESHOLD, 0)).toBe(0);
    expect(getHighGroundRangeBonusForElevationDelta(TALL_HIGH_GROUND_THRESHOLD, undefined)).toBe(0);
  });

  it("applies the baseline 1x bonus for walls, WoodenTower, and WatchTower", () => {
    expect(getHighGroundRangeBonusForElevationDelta(HIGH_GROUND_THRESHOLD, 1)).toBe(1);
    expect(getHighGroundRangeBonusForElevationDelta(woodenTowerDefinition.components.navigable.navigableHeight, 1)).toBe(
      1
    );
    expect(getHighGroundRangeBonusForElevationDelta(watchTowerDefinition.components.navigable.navigableHeight, 1)).toBe(
      1
    );
  });

  it("applies the 2x bonus for units on TallWoodenTower and TallStoneTower against ground targets", () => {
    expect(
      getHighGroundRangeBonusForElevationDelta(tallWoodenTowerDefinition.components.navigable.navigableHeight, 1)
    ).toBe(TALL_HIGH_GROUND_BONUS_MULTIPLIER);
    expect(
      getHighGroundRangeBonusForElevationDelta(tallStoneTowerDefinition.components.navigable.navigableHeight, 1)
    ).toBe(TALL_HIGH_GROUND_BONUS_MULTIPLIER);
    expect(
      getHighGroundRangeBonusForElevationDelta(tallStoneTowerDefinition.components.navigable.navigableHeight, 2)
    ).toBe(2 * TALL_HIGH_GROUND_BONUS_MULTIPLIER);
  });

  it("reduces to the baseline 1x bonus when a tall tower unit fires at a wall-elevated target", () => {
    const deltaOverWall = tallStoneTowerDefinition.components.navigable.navigableHeight - HIGH_GROUND_THRESHOLD;
    expect(getHighGroundRangeBonusForElevationDelta(deltaOverWall, 1)).toBe(1);
  });
});
