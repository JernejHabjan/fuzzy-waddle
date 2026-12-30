import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { pwActorDefinitions } from "../../../prefabs/definitions/actor-definitions";

it("gives each modular isometric fence piece one blocking tile", () => {
  for (const name of [
    ObjectNames.FenceTop,
    ObjectNames.FenceTopLeft,
    ObjectNames.FenceTopRight,
    ObjectNames.FenceBottom,
    ObjectNames.FenceBottomLeft,
    ObjectNames.FenceBottomRight,
    ObjectNames.FenceLeftCorner,
    ObjectNames.FenceRightCorner
  ]) {
    const components = pwActorDefinitions[name].components;
    expect(components?.collider?.enabled).toBe(true);
    expect(components?.representable?.tileFootprintOffsets).toEqual([{ x: 0, y: 0 }]);
  }
});

it("closes every tile around the River Crossing sheep pen", () => {
  const { displayList } = JSON.parse(readFileSync(join(__dirname, "MapRiverCrossing.scene"), "utf8")) as {
    displayList: { label?: string; x?: number; y?: number }[];
  };
  const fenceTiles = displayList.flatMap(({ label, x, y }) => {
    if (!label?.startsWith("fence") || x === undefined || y === undefined) return [];
    const isoX = (x - 32) / 32;
    const isoY = y / 16;
    return [`${Math.floor((isoX + isoY) / 2)},${Math.floor((isoY - isoX) / 2)}`];
  });
  for (let x = 33; x <= 38; x++) {
    expect(fenceTiles).toContain(`${x},40`);
    expect(fenceTiles).toContain(`${x},44`);
  }
  for (let y = 41; y <= 43; y++) {
    expect(fenceTiles).toContain(`33,${y}`);
    expect(fenceTiles).toContain(`38,${y}`);
  }
});
