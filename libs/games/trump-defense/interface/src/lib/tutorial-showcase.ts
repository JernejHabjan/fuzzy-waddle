import { Box3, BoxHelper, Group, PerspectiveCamera, SpotLight, Vector3 } from "three";
import type {
  LevelDefinition,
  TutorialShowcaseSelection,
  TutorialVisualKind
} from "@fuzzy-waddle/trump-defense-gameplay";
import { ModelBank } from "./model-bank";

/** Isolates tutorial model normalization and idle rotation from the map renderer. */
export class TutorialShowcase {
  readonly root = new Group();
  private readonly modelsInShowcase: Group[] = [];
  private selectionBounds: BoxHelper | null = null;
  private itemCount = 0;

  constructor(
    private readonly models: ModelBank,
    private readonly camera: PerspectiveCamera
  ) {}

  /** Indicates whether a briefing visual is currently displayed in place of the map. */
  get active(): boolean {
    return this.root.visible && this.itemCount > 0;
  }

  /** Centers one authored level model in the skybox for an unobstructed briefing view. */
  set(level: LevelDefinition | null, visual: TutorialShowcaseSelection, viewportWidth = 0, viewportHeight = 0): void {
    this.disposeSelectionBounds();
    this.disposeLights();
    this.root.clear();
    this.modelsInShowcase.length = 0;
    this.itemCount = 0;
    this.root.visible = !!level && !!visual;
    if (!level || !visual) return;
    const visuals: readonly TutorialVisualKind[] = typeof visual === "string" ? [visual] : visual;
    this.itemCount = visuals.length;
    visuals.forEach((kind, index) => this.addVisual(level, kind, index, visuals.length));
    this.updateCamera(viewportWidth, viewportHeight);
  }

  /**
   * Positions the briefing camera so the rotating model stays clear of the tutorial card
   * across desktop, narrow portrait, and short mobile landscape viewports.
   */
  updateCamera(viewportWidth = 0, viewportHeight = 0): void {
    if (!this.active) return;
    const aspect =
      viewportWidth > 0 && viewportHeight > 0 ? viewportWidth / viewportHeight : Math.max(0.4, this.camera.aspect || 1);
    const halfFovRad = ((this.camera.fov || 45) * Math.PI) / 360;
    const tanHalfFov = Math.tan(halfFovRad);
    const compactLandscape = viewportHeight > 0 && viewportHeight <= 520 && aspect >= 1.2;

    if (compactLandscape) {
      const distance = this.itemCount > 1 ? 56 : 44;
      const halfWidth = distance * tanHalfFov * aspect;
      const offsetX = halfWidth * 0.42;
      this.camera.position.set(offsetX, 10, distance);
      this.camera.lookAt(offsetX, 10, 0);
      return;
    }

    const baseDistance = this.itemCount > 1 ? 52 : 45;
    const portraitScale = aspect < 1 ? Math.min(2.1, 0.92 / Math.max(0.45, aspect)) : 1;
    const distance = baseDistance * portraitScale;
    const yOffset = distance * tanHalfFov * 0.28;
    this.camera.position.set(0, 10 - yOffset, distance);
    this.camera.lookAt(0, 10 - yOffset, 0);
  }

  /** Centers individual assets and outlines build tiles to mirror map selection. */
  private addVisual(level: LevelDefinition, visual: TutorialVisualKind, index: number, count: number): void {
    const asset =
      visual === "Wall"
        ? level.scene.wall
        : visual === "BuildTile"
          ? level.scene.buildableTile
          : level.scene.visuals[visual];
    const model = this.models.create(asset);
    const bounds = new Box3().setFromObject(model);
    const center = bounds.getCenter(new Vector3());
    const defense = Object.values(level.rules.towers).find(
      (tower) => tower.visual === visual || tower.upgradedVisual === visual
    );
    // Keep base and upgraded defenses at the same scale so an upgrade never appears to shrink.
    const referenceBounds = defense
      ? new Box3().setFromObject(this.models.create(level.scene.visuals[defense.visual]))
      : bounds;
    const size = referenceBounds.getSize(new Vector3());
    const scale = 8 / Math.max(size.x, size.y, size.z, 1);
    const item = new Group();
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
    item.position.set(count > 1 ? (index - (count - 1) / 2) * 14 : 0, 10, 0);
    // Build sites are authored as ground planes; face the briefing camera so the tile reads clearly.
    if (visual === "BuildTile") item.rotation.x = Math.PI / 2;
    item.add(model);
    this.root.add(item);
    if (visual === "BuildTile") {
      this.selectionBounds = new BoxHelper(item, 0xf7d567);
      this.root.add(this.selectionBounds);
    }
    this.modelsInShowcase.push(item);
    if (level.scene.spots.length > 0) {
      // Briefing objects sit outside the map lights; give spotlight-enabled levels a local overhead key.
      const light = new SpotLight(0xfff3dd, 1200, 60, Math.PI / 6, 0.45, 2);
      light.position.set(item.position.x, 28, 6);
      light.target = item;
      this.root.add(light);
    }
  }

  /** Rotates only the tutorial model; simulation state remains untouched. */
  rotate(): void {
    for (const model of this.modelsInShowcase) model.rotation.y += 0.012;
    this.selectionBounds?.update();
  }

  /** Releases the helper-owned render buffers when the enclosing scene is disposed. */
  dispose(): void {
    this.disposeSelectionBounds();
    this.disposeLights();
    this.modelsInShowcase.length = 0;
    this.root.clear();
  }

  /** Releases briefing-owned lights before replacing models or returning to the map. */
  private disposeLights(): void {
    for (const child of this.root.children) {
      if (child instanceof SpotLight) child.dispose();
    }
  }

  /** Drops the Three.js helper's GPU buffers before replacing or disposing the scene. */
  private disposeSelectionBounds(): void {
    if (!this.selectionBounds) return;
    this.selectionBounds.geometry.dispose();
    this.selectionBounds.material.dispose();
    this.selectionBounds = null;
  }
}
