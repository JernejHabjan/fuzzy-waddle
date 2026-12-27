import Phaser from "phaser";
import type { Subscription } from "rxjs";
import type { HealthComponentData } from "@fuzzy-waddle/probable-waffle-protocol";
import type { HealthDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/health-definition";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { getActorComponent } from "../../../data/actor-component";
import { isGameObjectActiveInActiveScene } from "../../../data/game-object-helper";
import { ConstructionSiteComponent } from "../construction/construction-site-component";
import { VisionComponent } from "../vision-component";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { SceneLightingService } from "../../../world/services/lighting/scene-lighting.service";
import buildingDamageOverlaysJson from "./building-damage-overlays.json";
import {
  BUILDING_DAMAGE_ASSETS,
  getVisibleDamageOverlaysForTier,
  resolveBuildingDamageTier,
  type BuildingDamageConfigEntry,
  type BuildingDamageOverlayConfig,
  type BuildingDamageOverlayPlacement,
  type BuildingDamageTier
} from "./building-damage-overlay-catalog";

export const BUILDING_DAMAGE_OVERLAY_CONTAINER_NAME = "__buildingDamageOverlays";

const DAMAGE_CONFIG = buildingDamageOverlaysJson as unknown as BuildingDamageOverlayConfig;

type TintableObject = Phaser.GameObjects.GameObject & {
  setTint?: (tint: number) => void;
  clearTint?: () => void;
};

/**
 * Applies or clears a tint across a game object or its nested visual Image/Sprite
 * children while skipping the damage overlay container (so fire/sparks stay bright).
 */
export function applyTintToStructuralVisuals(
  root: Phaser.GameObjects.GameObject,
  tint: number | null,
  excluded?: Phaser.GameObjects.GameObject
): void {
  if (root === excluded) return;
  const tintable = root as TintableObject;
  if (typeof tintable.setTint === "function" && typeof tintable.clearTint === "function") {
    if (tint === null) {
      tintable.clearTint();
    } else {
      tintable.setTint(tint);
    }
    return;
  }
  const container = root as Partial<Phaser.GameObjects.Container>;
  if (Array.isArray(container.list)) {
    for (const child of container.list) {
      applyTintToStructuralVisuals(child, tint, excluded);
    }
  }
}

/**
 * Render-only building damage state presentation (cracks, holes, rubble, fire,
 * smoke, sparks, and subtle soot darkening) driven purely by HealthComponent state.
 */
export class BuildingDamageVisualPresentation {
  private readonly configEntry?: BuildingDamageConfigEntry;
  private overlayContainer?: Phaser.GameObjects.Container;
  private activeTier: BuildingDamageTier = 0;
  private renderedIdsKey = "";
  private constructionSubscription?: Subscription;
  private hitFlashActive = false;

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    private readonly readDefinition: () => HealthDefinition,
    private readonly readData: () => HealthComponentData,
    private readonly config: BuildingDamageOverlayConfig = DAMAGE_CONFIG
  ) {
    if (readDefinition().physicalState === ActorPhysicalType.Structural) {
      this.configEntry = this.config.buildings[gameObject.name];
    }
  }

  get enabled(): boolean {
    return this.configEntry !== undefined && this.configEntry.material !== "none";
  }

  get currentTier(): BuildingDamageTier {
    return this.activeTier;
  }

  get overlayContainerRef(): Phaser.GameObjects.Container | undefined {
    return this.overlayContainer;
  }

  init(): void {
    if (!this.enabled) return;
    const constructionSite = getActorComponent(this.gameObject, ConstructionSiteComponent);
    if (constructionSite && !constructionSite.isFinished) {
      this.constructionSubscription = constructionSite.constructionStateChanged.subscribe(() => {
        this.refresh();
      });
    }
    this.refresh();
  }

  setHitFlashActive(active: boolean): void {
    this.hitFlashActive = active;
    if (!active) {
      this.applyTierTint();
    }
  }

  refresh(): void {
    if (!this.enabled || !this.configEntry) return;
    if (!isGameObjectActiveInActiveScene(this.gameObject)) return;

    const constructionSite = getActorComponent(this.gameObject, ConstructionSiteComponent);
    const isFinished = !constructionSite || constructionSite.isFinished;
    const data = this.readData();
    const def = this.readDefinition();

    const nextTier: BuildingDamageTier =
      isFinished && data.health > 0 ? resolveBuildingDamageTier(data.health, def.maxHealth, this.config.thresholds) : 0;

    const visionComponent = getActorComponent(this.gameObject, VisionComponent);
    const isVisibleByPlayer = visionComponent ? visionComponent.visibilityByCurrentPlayer : true;
    const isParentVisible = (this.gameObject as Partial<Phaser.GameObjects.Components.Visible>).visible !== false;
    const shouldShow = nextTier > 0 && isVisibleByPlayer && isParentVisible;

    if (nextTier !== this.activeTier) {
      this.activeTier = nextTier;
      this.rebuildOverlays(nextTier);
      this.applyTierTint();
    }

    if (this.overlayContainer) {
      this.overlayContainer.setVisible(shouldShow);
      this.syncAnimationPlayback(shouldShow);
      const parent = this.gameObject as Partial<Phaser.GameObjects.Container>;
      if (typeof parent.bringToTop === "function" && this.overlayContainer.parentContainer === parent) {
        parent.bringToTop(this.overlayContainer);
      }
    }
  }

  private applyTierTint(): void {
    if (this.hitFlashActive || !this.configEntry) return;
    const tier = this.activeTier;
    const tint = tier === 0 ? null : (this.configEntry.tintByTier?.[tier] ?? null);
    applyTintToStructuralVisuals(this.gameObject, tint, this.overlayContainer);
  }

  private rebuildOverlays(tier: BuildingDamageTier): void {
    if (!this.configEntry) return;
    const placements = getVisibleDamageOverlaysForTier(this.configEntry.overlays, tier);
    const nextKey = placements.map((p) => p.id).join(",");
    if (nextKey === this.renderedIdsKey) return;
    this.renderedIdsKey = nextKey;

    if (placements.length === 0) {
      this.clearOverlayContainer();
      return;
    }

    const parent = this.gameObject as Partial<Phaser.GameObjects.Container>;
    const scene = this.gameObject.scene;
    if (!scene?.add || typeof parent.add !== "function") return;

    if (!this.overlayContainer) {
      this.overlayContainer = scene.add.container(0, 0);
      this.overlayContainer.setName(BUILDING_DAMAGE_OVERLAY_CONTAINER_NAME);
      parent.add(this.overlayContainer);
    } else {
      this.overlayContainer.removeAll(true);
    }

    for (const placement of placements) {
      const child = this.createOverlayNode(scene, placement);
      if (child) {
        this.overlayContainer.add(child);
      }
    }

    if (typeof parent.bringToTop === "function") {
      parent.bringToTop(this.overlayContainer);
    }
    getSceneService(scene, SceneLightingService)?.syncGameObjectTree(this.overlayContainer);
  }

  private createOverlayNode(
    scene: Phaser.Scene,
    placement: BuildingDamageOverlayPlacement
  ): Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | null {
    const asset = BUILDING_DAMAGE_ASSETS[placement.assetId];
    if (!asset) return null;
    if (scene.textures && !scene.textures.exists(asset.texture)) return null;

    const animKey = "animationKey" in asset ? asset.animationKey : undefined;
    const node = animKey
      ? scene.add.sprite(placement.x, placement.y, asset.texture, asset.frame)
      : scene.add.image(placement.x, placement.y, asset.texture, asset.frame);

    node.setOrigin(asset.originX, asset.originY);
    if (placement.scale !== undefined) node.setScale(placement.scale);
    if (placement.flipX) node.setFlipX(true);
    if (placement.rotation !== undefined) node.setRotation(placement.rotation);
    if (placement.alpha !== undefined) node.setAlpha(placement.alpha);

    if (animKey && node instanceof Phaser.GameObjects.Sprite && scene.anims?.exists(animKey)) {
      node.play(animKey);
    }

    return node;
  }

  private syncAnimationPlayback(playing: boolean): void {
    if (!this.overlayContainer) return;
    for (const child of this.overlayContainer.list) {
      const sprite = child as Partial<Phaser.GameObjects.Sprite>;
      if (!sprite.anims) continue;
      if (playing) {
        sprite.anims.resume?.();
      } else {
        sprite.anims.pause?.();
      }
    }
  }

  private clearOverlayContainer(): void {
    if (this.overlayContainer) {
      this.overlayContainer.removeAll(true);
      this.overlayContainer.destroy();
      this.overlayContainer = undefined;
    }
  }

  destroy(): void {
    this.constructionSubscription?.unsubscribe();
    this.constructionSubscription = undefined;
    this.clearOverlayContainer();
    this.renderedIdsKey = "";
    this.activeTier = 0;
  }
}
