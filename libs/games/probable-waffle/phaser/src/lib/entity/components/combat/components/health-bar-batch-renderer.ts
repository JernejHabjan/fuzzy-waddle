import Phaser from "phaser";
import { markGameObjectAmbientResponsive } from "../../../../world/services/lighting/lighting-game-object-meta";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { SceneLightingService } from "../../../../world/services/lighting/scene-lighting.service";

export interface HealthBarEntry {
  x: number;
  y: number;
  width: number;
  height: number;
  border: number;
  fillWidth: number;
  fillColor: number;
  visible: boolean;
}

export interface OwnerBadgeEntry {
  x: number;
  y: number;
  width: number;
  height: number;
  color: number;
  visible: boolean;
}

/**
 * Batches all per-actor health/armor bars and owner border badges in a scene into a single
 * Phaser Graphics overlay with camera frustum culling, eliminating hundreds of per-actor
 * Graphics objects and WebGL sprite-batch flushes per frame.
 */
export class HealthBarBatchRenderer {
  private static readonly byScene = new WeakMap<Phaser.Scene, HealthBarBatchRenderer>();
  private static readonly OVERLAY_DEPTH = 100_000;
  private static readonly CULL_MARGIN_PX = 64;

  private readonly entries = new Set<HealthBarEntry>();
  private readonly ownerBadges = new Set<OwnerBadgeEntry>();
  private readonly visibleScratch: HealthBarEntry[] = [];
  private readonly visibleBadgesScratch: OwnerBadgeEntry[] = [];
  private readonly graphics: Phaser.GameObjects.Graphics;
  private dirty = true;
  private destroyed = false;
  private lastLeft = Number.NaN;
  private lastTop = Number.NaN;
  private lastRight = Number.NaN;
  private lastBottom = Number.NaN;

  static forScene(scene: Phaser.Scene): HealthBarBatchRenderer {
    let instance = HealthBarBatchRenderer.byScene.get(scene);
    if (!instance || instance.destroyed) {
      instance = new HealthBarBatchRenderer(scene);
      HealthBarBatchRenderer.byScene.set(scene, instance);
    }
    return instance;
  }

  private static readonly POST_UPDATE_EVENT = Phaser.Scenes.Events.POST_UPDATE ?? "postupdate";
  private static readonly SHUTDOWN_EVENT = Phaser.Scenes.Events.SHUTDOWN ?? "shutdown";
  private static readonly DESTROY_EVENT = Phaser.Scenes.Events.DESTROY ?? "destroy";

  private constructor(private readonly scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(HealthBarBatchRenderer.OVERLAY_DEPTH);
    markGameObjectAmbientResponsive(this.graphics);
    getSceneService(scene, SceneLightingService)?.registerDynamicGameObject(this.graphics);

    scene.events.on(HealthBarBatchRenderer.POST_UPDATE_EVENT, this.renderIfDirty, this);
    scene.events.once(HealthBarBatchRenderer.SHUTDOWN_EVENT, this.destroy, this);
    scene.events.once(HealthBarBatchRenderer.DESTROY_EVENT, this.destroy, this);
  }

  register(entry: HealthBarEntry): void {
    if (this.destroyed) return;
    this.entries.add(entry);
    this.dirty = true;
  }

  unregister(entry: HealthBarEntry): void {
    if (this.entries.delete(entry)) {
      this.dirty = true;
    }
  }

  registerOwnerBadge(entry: OwnerBadgeEntry): void {
    if (this.destroyed) return;
    this.ownerBadges.add(entry);
    this.dirty = true;
  }

  unregisterOwnerBadge(entry: OwnerBadgeEntry): void {
    if (this.ownerBadges.delete(entry)) {
      this.dirty = true;
    }
  }

  markDirty(): void {
    this.dirty = true;
  }

  private renderIfDirty(): void {
    if (this.destroyed || !this.graphics.active) return;

    const camera = this.scene.cameras?.main;
    const view = camera?.worldView;
    const hasView = !!view && view.right > view.left && view.bottom > view.top;
    const margin = HealthBarBatchRenderer.CULL_MARGIN_PX;
    const left = hasView ? view.left - margin : -Infinity;
    const top = hasView ? view.top - margin : -Infinity;
    const right = hasView ? view.right + margin : Infinity;
    const bottom = hasView ? view.bottom + margin : Infinity;

    const cameraMoved =
      left !== this.lastLeft || top !== this.lastTop || right !== this.lastRight || bottom !== this.lastBottom;

    if (!this.dirty && !cameraMoved) return;

    this.dirty = false;
    this.lastLeft = left;
    this.lastTop = top;
    this.lastRight = right;
    this.lastBottom = bottom;

    const visibleBars = this.visibleScratch;
    visibleBars.length = 0;

    for (const entry of this.entries) {
      if (!entry.visible || entry.width <= 0 || entry.height <= 0) continue;
      if (entry.x + entry.width < left || entry.x > right || entry.y + entry.height < top || entry.y > bottom) {
        continue;
      }
      visibleBars.push(entry);
    }

    const visibleBadges = this.visibleBadgesScratch;
    visibleBadges.length = 0;

    for (const badge of this.ownerBadges) {
      if (!badge.visible || badge.width <= 0 || badge.height <= 0) continue;
      if (badge.x + badge.width < left || badge.x > right || badge.y + badge.height < top || badge.y > bottom) {
        continue;
      }
      visibleBadges.push(badge);
    }

    this.graphics.clear();
    if (visibleBars.length === 0 && visibleBadges.length === 0) return;

    // Pass 0: owner color border badges behind health/construction bars
    let currentColor = -1;
    for (let i = 0; i < visibleBadges.length; i++) {
      const badge = visibleBadges[i]!;
      if (badge.color !== currentColor) {
        currentColor = badge.color;
        this.graphics.fillStyle(currentColor);
      }
      this.graphics.fillRect(badge.x, badge.y, badge.width, badge.height);
    }

    if (visibleBars.length === 0) return;

    // Pass 1: outer black borders (single fillStyle state)
    this.graphics.fillStyle(0x000000);
    for (let i = 0; i < visibleBars.length; i++) {
      const bar = visibleBars[i]!;
      this.graphics.fillRect(bar.x, bar.y, bar.width, bar.height);
    }

    // Pass 2: inner white backgrounds (single fillStyle state)
    this.graphics.fillStyle(0xffffff);
    for (let i = 0; i < visibleBars.length; i++) {
      const bar = visibleBars[i]!;
      const b = bar.border;
      const innerWidth = bar.width - 2 * b;
      const innerHeight = bar.height - 2 * b;
      if (innerWidth > 0 && innerHeight > 0) {
        this.graphics.fillRect(bar.x + b, bar.y + b, innerWidth, innerHeight);
      }
    }

    // Pass 3: colored fills (only switch fillStyle when color changes)
    currentColor = -1;
    for (let i = 0; i < visibleBars.length; i++) {
      const bar = visibleBars[i]!;
      if (bar.fillWidth <= 0) continue;
      if (bar.fillColor !== currentColor) {
        currentColor = bar.fillColor;
        this.graphics.fillStyle(currentColor);
      }
      const b = bar.border;
      this.graphics.fillRect(bar.x + b, bar.y + b, bar.fillWidth, bar.height - 2 * b);
    }
  }

  private destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.scene.events?.off(HealthBarBatchRenderer.POST_UPDATE_EVENT, this.renderIfDirty, this);
    this.scene.events?.off(HealthBarBatchRenderer.SHUTDOWN_EVENT, this.destroy, this);
    this.scene.events?.off(HealthBarBatchRenderer.DESTROY_EVENT, this.destroy, this);
    this.entries.clear();
    this.ownerBadges.clear();
    this.visibleScratch.length = 0;
    this.visibleBadgesScratch.length = 0;
    this.graphics.destroy();
    if (HealthBarBatchRenderer.byScene.get(this.scene) === this) {
      HealthBarBatchRenderer.byScene.delete(this.scene);
    }
  }
}
