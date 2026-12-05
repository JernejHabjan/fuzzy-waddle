import { Group } from "three";
import type { LevelDefinition, VisualAsset } from "@fuzzy-waddle/trump-defense-gameplay";
import levelOne from "../assets/trump-defense/levels/level-1.json";
import { ModelBank } from "./model-bank";
import { LevelGridVisuals } from "./level-grid-visuals";

describe("LevelGridVisuals", () => {
  it("shows tower sites on the flying path but keeps the ground route clear", () => {
    const root = new Group();
    const models = {
      create: jest.fn((asset: VisualAsset) => {
        const model = new Group();
        model.name = asset.model;
        return model;
      })
    } as unknown as ModelBank;
    const visuals = new LevelGridVisuals(root, models);

    visuals.load(levelOne as unknown as LevelDefinition);

    expect(
      root.children.some(
        (child) => child.name === "models/BuildTile.obj" && child.position.x === 24 && child.position.z === -64
      )
    ).toBe(true);
    expect(
      root.children.some(
        (child) => child.name === "models/BuildTile.obj" && child.position.x === 0 && child.position.z === -64
      )
    ).toBe(false);
    visuals.dispose();
  });

  it("shows a visible ground selection marker for build sites and switches color for selected towers", () => {
    const root = new Group();
    const models = {
      create: jest.fn((asset: VisualAsset) => {
        const model = new Group();
        model.name = asset.model;
        return model;
      })
    } as unknown as ModelBank;
    const visuals = new LevelGridVisuals(root, models);
    const level = levelOne as unknown as LevelDefinition;
    visuals.load(level);

    const marker = root.children.find((child) => child.name === "tile-selection-marker") as Group | undefined;
    expect(marker).toBeDefined();
    expect(marker?.visible).toBe(false);

    const state = {
      selectedTile: [24, 64] as [number, number],
      occupied: new Set<string>(),
      entities: new Map()
    };
    visuals.syncSelection(state as never, new Map());
    expect(marker?.visible).toBe(true);
    expect(marker?.position.x).toBe(24);
    expect(marker?.position.z).toBe(-64);

    const towerObject = new Group();
    state.occupied.add("24,64");
    state.entities.set(1, { id: 1, tower: { kind: "Cannon", tile: [24, 64] } });
    visuals.syncSelection(state as never, new Map([[1, { object: towerObject }]]));
    expect(marker?.visible).toBe(true);

    visuals.syncSelection({ ...state, selectedTile: null } as never, new Map());
    expect(marker?.visible).toBe(false);
    visuals.dispose();
  });
});
