import { BoxHelper, DoubleSide, Group, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry } from "three";
import { tileKey, type GameState, type LevelDefinition } from "@fuzzy-waddle/trump-defense-gameplay";
import { ModelBank } from "./model-bank";
import { getLevelGridPaths } from "./level-grid-paths";

const BUILD_FILL_COLOR = 0xf7d567;
const BUILD_BORDER_COLOR = 0xffe57f;
const TOWER_FILL_COLOR = 0x38bdf8;
const TOWER_BORDER_COLOR = 0x7dd3fc;

/** Owns build-site markers and high-visibility selection feedback for one map. */
export class LevelGridVisuals {
  private readonly selectedBounds = new BoxHelper(new Object3D(), BUILD_BORDER_COLOR);
  private readonly selectionMarker = new Group();
  private readonly selectionFillMaterial = new MeshBasicMaterial({
    color: BUILD_FILL_COLOR,
    transparent: true,
    opacity: 0.34,
    side: DoubleSide,
    depthWrite: false
  });
  private readonly selectionBorderMaterial = new MeshBasicMaterial({
    color: BUILD_BORDER_COLOR,
    transparent: true,
    opacity: 0.95,
    side: DoubleSide,
    depthWrite: false
  });
  private readonly selectionGeometries: PlaneGeometry[] = [];
  private readonly buildableTiles = new Map<string, Group>();

  constructor(
    private readonly root: Group,
    private readonly models: ModelBank
  ) {
    this.selectedBounds.visible = false;
    this.selectionMarker.visible = false;
    this.selectionMarker.name = "tile-selection-marker";
    this.buildSelectionMarker();
    this.root.add(this.selectedBounds, this.selectionMarker);
  }

  /** Marks the ground route and leaves aerial route cells available for ground construction. */
  load(level: LevelDefinition): void {
    this.selectionMarker.scale.setScalar(level.grid.tileSize);
    const { groundPathTiles } = getLevelGridPaths(level);
    for (const key of groundPathTiles) {
      const [x, z] = key.split(",").map(Number);
      const tile = this.models.create(level.scene.pathTile);
      tile.position.set(x ?? 0, 0.3, -(z ?? 0));
      this.root.add(tile);
    }
    for (let z = 0; z < level.grid.height * level.grid.tileSize; z += level.grid.tileSize) {
      for (let x = 0; x < level.grid.width * level.grid.tileSize; x += level.grid.tileSize) {
        const key = `${x},${z}`;
        if (groundPathTiles.has(key)) continue;
        const tile = this.models.create(level.scene.buildableTile);
        tile.position.set(x, 0.3, -z);
        this.buildableTiles.set(key, tile);
        this.root.add(tile);
      }
    }
  }

  /** Outlines the selected tile or owned defense with a crisp ground marker and 3D bounds. */
  syncSelection(state: GameState, entities: ReadonlyMap<number, { object: Group }>): void {
    for (const [key, tile] of this.buildableTiles) tile.visible = !state.occupied.has(key);
    const tile = state.selectedTile;
    if (!tile) {
      this.selectedBounds.visible = false;
      this.selectionMarker.visible = false;
      return;
    }
    const key = tileKey(tile);
    const tower = [...state.entities.values()].find((entity) => entity.tower && tileKey(entity.tower.tile) === key);
    const selectedObject = tower ? entities.get(tower.id)?.object : this.buildableTiles.get(key);
    if (!selectedObject) {
      this.selectedBounds.visible = false;
      this.selectionMarker.visible = false;
      return;
    }
    this.selectionFillMaterial.color.setHex(tower ? TOWER_FILL_COLOR : BUILD_FILL_COLOR);
    this.selectionBorderMaterial.color.setHex(tower ? TOWER_BORDER_COLOR : BUILD_BORDER_COLOR);
    this.selectionMarker.position.set(tile[0], 0.55, -tile[1]);
    this.selectionMarker.visible = true;
    this.selectedBounds.setFromObject(selectedObject);
    this.selectedBounds.visible = true;
  }

  /** Releases all standalone geometries and materials at scene teardown. */
  dispose(): void {
    this.selectedBounds.geometry.dispose();
    this.selectedBounds.material.dispose();
    for (const geometry of this.selectionGeometries) geometry.dispose();
    this.selectionFillMaterial.dispose();
    this.selectionBorderMaterial.dispose();
  }

  /** Creates a unit-sized translucent fill pad with a thick perimeter frame for mobile readability. */
  private buildSelectionMarker(): void {
    const fillGeometry = new PlaneGeometry(0.92, 0.92);
    const fill = new Mesh(fillGeometry, this.selectionFillMaterial);
    fill.rotation.x = -Math.PI / 2;
    this.selectionGeometries.push(fillGeometry);
    this.selectionMarker.add(fill);

    const borderThickness = 0.11;
    const edgeOffset = 0.5 - borderThickness / 2;
    const horizontalGeometry = new PlaneGeometry(1, borderThickness);
    const verticalGeometry = new PlaneGeometry(borderThickness, 1 - borderThickness * 2);
    this.selectionGeometries.push(horizontalGeometry, verticalGeometry);

    const edges: ReadonlyArray<{ geometry: PlaneGeometry; x: number; z: number }> = [
      { geometry: horizontalGeometry, x: 0, z: -edgeOffset },
      { geometry: horizontalGeometry, x: 0, z: edgeOffset },
      { geometry: verticalGeometry, x: -edgeOffset, z: 0 },
      { geometry: verticalGeometry, x: edgeOffset, z: 0 }
    ];
    for (const edge of edges) {
      const mesh = new Mesh(edge.geometry, this.selectionBorderMaterial);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(edge.x, 0.02, edge.z);
      this.selectionMarker.add(mesh);
    }
  }
}
