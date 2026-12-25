import Phaser from "phaser";
type GameObject = Phaser.GameObjects.GameObject;
import { getActorComponent } from "../../data/actor-component";
import { Plugins } from "../../world/const/Plugins";
import { GameSetupHelpers, getMapMaxPlayers } from "@fuzzy-waddle/probable-waffle-protocol";
import { Guid, type PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import GameProbableWaffleScene from "../../world/scenes/GameProbableWaffleScene";
import { HealthComponent } from "./combat/components/health-component";
import { onObjectReady } from "../../data/game-object-helper";
import { Subscription } from "rxjs";
import { ActorTranslateComponent } from "./movement/actor-translate-component";
import { ContainerComponent } from "./building/container-component";
import { ConstructionSiteComponent } from "./construction/construction-site-component";
import { VisionComponent } from "./vision-component";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import type { OwnerDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/owner-definition";
import { getFlatViewAdapter } from "../../world/services/flat-view/flat-view-owner";
import { HealthBarBatchRenderer, type OwnerBadgeEntry } from "./combat/components/health-bar-batch-renderer";

/** Owns owner visuals and their subscriptions; ownership is always read from the component facade. */
export class OwnerPresentation {
  private readonly borderSize = 2;
  private _ownerColor?: Phaser.Display.Color;
  private readonly colorReplacePipelinePlugin?: any;
  private colorPipelineInstances: any[] = [];
  private ownerBadge?: OwnerBadgeEntry;
  private ownerBadgeRenderer?: HealthBarBatchRenderer;
  private actorMovedSubscription?: Subscription;
  private flatViewSubscription?: Subscription;
  private ready = false;
  private healthUiVisibilitySubscription?: Subscription;
  private constructionProgressSubscription?: Subscription;
  private gameObjectVisible = true;

  constructor(
    private readonly gameObject: GameObject,
    private readonly ownerDefinition: OwnerDefinition,
    private readonly readOwner: () => PlayerNumber | undefined,
    private readonly options: { useColorReplace: boolean; zIndex: number; colorAppliedEvent: string }
  ) {
    if (options.useColorReplace) {
      this.colorReplacePipelinePlugin = gameObject.scene.plugins.get(Plugins.RexColorReplacePipeline) as any;
    }
  }

  get ownerColor(): Phaser.Display.Color | undefined {
    return this._ownerColor;
  }

  set ownerColor(value: Phaser.Display.Color | undefined) {
    const previous = this._ownerColor;
    const sameColor =
      previous === value ||
      (previous !== undefined && value !== undefined && previous.color !== undefined && previous.color === value.color);
    this._ownerColor = value;
    if (!sameColor && this.gameObject.scene) {
      getSceneService(this.gameObject.scene, ActorIndexSystem)?.notifyActorAppearanceChanged(this.gameObject);
    }
  }

  /** Attach after the facade stores this helper: onObjectReady may invoke init synchronously. */
  attach() {
    onObjectReady(this.gameObject, this.init, this);
    this.gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
    this.gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    this.gameObject.on(ContainerComponent.GameObjectVisibilityChanged, this.gameObjectVisibilityChanged, this);
    this.gameObject.on(VisionComponent.VisibilityByCurrentPlayerChangedEvent, this.refreshOwnerUiVisibility, this);
  }

  private init() {
    this.ready = true;
    this.subscribeActorMove();
    this.flatViewSubscription = getFlatViewAdapter(this.gameObject.scene)?.isFlattened$.subscribe(() => {
      this.refreshOwnerUiElementForFlatView();
    });
    this.tryToSetComponents();
  }

  tryToSetComponents() {
    if (!this.ready || !this.readOwner()) return;
    this.updateOwnerUiElementPosition();
    this.assignOwnerColor();
    this.setOwnerColorToActor();
  }

  private gameObjectVisibilityChanged(visible: boolean) {
    this.gameObjectVisible = visible;
    this.refreshOwnerUiVisibility();
  }

  private refreshOwnerUiVisibility() {
    let visible = this.gameObjectVisible;
    const visionComponent = getActorComponent(this.gameObject, VisionComponent);
    if (!visionComponent || !visionComponent.visibilityByCurrentPlayer) visible = false;
    if (this.ownerBadge && this.ownerBadge.visible !== visible) {
      this.ownerBadge.visible = visible;
      this.ownerBadgeRenderer?.markDirty();
    }
  }

  playBlinkEffect() {
    // Get the sprite to apply tint effect
    const sprite = this.gameObject as Phaser.GameObjects.Sprite;
    if (!sprite || !sprite.scene || typeof sprite.setTint !== "function") return;

    const ownerColorValue = this.ownerColor?.color ?? 0xffffff;

    // Create a chain of tweens for the blink effect
    sprite.scene.tweens.chain({
      targets: sprite,
      tweens: [
        {
          tint: 0xffffff,
          duration: 150,
          onStart: () => sprite.setTint(0xffffff)
        },
        {
          tint: ownerColorValue,
          duration: 150,
          onStart: () => sprite.setTint(ownerColorValue)
        },
        {
          tint: 0xffffff,
          duration: 150,
          onStart: () => sprite.setTint(0xffffff)
        },
        {
          tint: ownerColorValue,
          duration: 150,
          onStart: () => sprite.setTint(ownerColorValue),
          onComplete: () => sprite.clearTint()
        }
      ]
    });
  }

  assignOwnerColor(): void {
    if (!(this.gameObject.scene instanceof GameProbableWaffleScene)) return;
    const owner = this.readOwner();
    if (!owner) {
      this.ownerColor = undefined;
      return;
    }
    const gameScene = this.gameObject.scene as GameProbableWaffleScene;
    const maxPlayers = getMapMaxPlayers(gameScene.mapInfo.mapInfo);
    const gameInstanceId = gameScene.gameInstanceId;
    const { hue, saturation, lightness } = GameSetupHelpers.getHslColorForPlayer(owner, maxPlayers, gameInstanceId);
    const { hueNormalized, saturationNormalized, lightnessNormalized } = {
      hueNormalized: hue / 360,
      saturationNormalized: saturation / 100,
      lightnessNormalized: lightness / 100
    };
    this.ownerColor = Phaser.Display.Color.HSLToColor(hueNormalized, saturationNormalized, lightnessNormalized);
  }

  setOwnerColorToActor() {
    this.replaceColorUsingPipeline();
    this.createOwnerUiElement();
  }

  private replaceColorUsingPipeline() {
    this.removeAllColorPipelines();
    this.ownerDefinition.color.forEach((color) => {
      if (!this.colorReplacePipelinePlugin) return;
      if (!this.ownerColor) return;
      const instance = this.colorReplacePipelinePlugin.add(this.gameObject, {
        originalColor: color.originalColor,
        epsilon: color.epsilon,
        newColor: this.ownerColor.color,
        name: new Guid().value
      });
      this.colorPipelineInstances.push(instance);
    });
  }

  private createOwnerUiElement() {
    this.removeOwnerUiElement();
    if (!this.ownerColor) return;
    if (this.colorReplacePipelinePlugin) return;
    const { healthWidth, healthHeight } = this.getHealthComponentBounds();
    const { constructionWidth, constructionHeight } = this.getConstructionProgressBounds();
    const width = Math.max(healthWidth, constructionWidth, 25);
    const height = Math.max(healthHeight, constructionHeight, 0);
    const renderer = HealthBarBatchRenderer.forScene(this.gameObject.scene);
    this.ownerBadgeRenderer = renderer;
    this.ownerBadge = {
      x: 0,
      y: 0,
      width: width + this.borderSize * 2,
      height: height + this.borderSize * 2,
      color: this.ownerColor.color,
      visible: true
    };
    renderer.registerOwnerBadge(this.ownerBadge);
    this.updateOwnerUiElementPosition();
    this.refreshOwnerUiVisibility();
    setTimeout(() => {
      this.gameObject.emit(this.options.colorAppliedEvent, this.ownerColor);
    });
  }

  private getHealthComponentBounds() {
    const healthComponent = getActorComponent(this.gameObject, HealthComponent);
    if (!healthComponent) {
      return { healthWidth: 0, healthHeight: 0 };
    }
    this.healthUiVisibilitySubscription?.unsubscribe();
    this.healthUiVisibilitySubscription = healthComponent.uiComponentsVisibilityChanged.subscribe((visible) => {
      if (visible) {
        this.createOwnerUiElement();
      }
    });
    const { width, height } = healthComponent.getHealthUiComponentBounds();
    return { healthWidth: width, healthHeight: height };
  }

  private getConstructionProgressBounds() {
    const constructionSiteComponent = getActorComponent(this.gameObject, ConstructionSiteComponent);
    if (!constructionSiteComponent) {
      return { constructionWidth: 0, constructionHeight: 0 };
    }
    if (constructionSiteComponent.isFinished) {
      this.constructionProgressSubscription?.unsubscribe();
      return { constructionWidth: 0, constructionHeight: 0 };
    }
    this.constructionProgressSubscription?.unsubscribe();
    this.constructionProgressSubscription = constructionSiteComponent.constructionStateChanged.subscribe(() =>
      this.createOwnerUiElement()
    );
    const { width, height } = constructionSiteComponent.constructionProgressUiComponent?.getBounds() ?? {
      width: 0,
      height: 0
    };
    return { constructionWidth: width, constructionHeight: height };
  }

  private removeAllColorPipelines() {
    this.colorPipelineInstances.forEach((instance) => {
      this.colorReplacePipelinePlugin?.remove(this.gameObject, (instance as any).name);
    });
  }

  private removeOwnerUiElement() {
    if (this.ownerBadge) {
      this.ownerBadge.visible = false;
      this.ownerBadgeRenderer?.unregisterOwnerBadge(this.ownerBadge);
      this.ownerBadge = undefined;
      this.ownerBadgeRenderer = undefined;
    }
  }

  private subscribeActorMove() {
    const actorTranslateComponent = getActorComponent(this.gameObject, ActorTranslateComponent);
    if (!actorTranslateComponent) return;
    this.actorMovedSubscription = actorTranslateComponent.actorMovedLogicalPosition.subscribe(() => {
      this.updateOwnerUiElementPosition();
    });
  }

  private refreshOwnerUiElementForFlatView() {
    if (!this.ownerBadge || !this.ownerColor) return;
    const healthComponent = getActorComponent(this.gameObject, HealthComponent);
    const healthBounds = healthComponent?.getHealthUiComponentBounds();
    const constructionSiteComponent = getActorComponent(this.gameObject, ConstructionSiteComponent);
    const constructionBounds =
      constructionSiteComponent && !constructionSiteComponent.isFinished
        ? constructionSiteComponent.constructionProgressUiComponent?.getBounds()
        : undefined;
    const width = Math.max(healthBounds?.width ?? 0, constructionBounds?.width ?? 0, 25) + this.borderSize * 2;
    const height = Math.max(healthBounds?.height ?? 0, constructionBounds?.height ?? 0, 0) + this.borderSize * 2;
    if (this.ownerBadge.width !== width || this.ownerBadge.height !== height || this.ownerBadge.color !== this.ownerColor.color) {
      this.ownerBadge.width = width;
      this.ownerBadge.height = height;
      this.ownerBadge.color = this.ownerColor.color;
      this.ownerBadgeRenderer?.markDirty();
    }
    this.updateOwnerUiElementPosition();
  }

  private updateOwnerUiElementPosition() {
    if (!this.ownerBadge) return;
    const healthComponent = getActorComponent(this.gameObject, HealthComponent);
    if (!healthComponent) return;
    const { x, y } = healthComponent.getHealthUiComponentBounds();
    const nextX = x - this.borderSize;
    const nextY = y - this.borderSize;
    if (this.ownerBadge.x !== nextX || this.ownerBadge.y !== nextY) {
      this.ownerBadge.x = nextX;
      this.ownerBadge.y = nextY;
      this.ownerBadgeRenderer?.markDirty();
    }
  }

  private destroy() {
    this.removeAllColorPipelines();
    this.removeOwnerUiElement();
    this.actorMovedSubscription?.unsubscribe();
    this.flatViewSubscription?.unsubscribe();
    this.healthUiVisibilitySubscription?.unsubscribe();
    this.constructionProgressSubscription?.unsubscribe();
    this.gameObject.off(ContainerComponent.GameObjectVisibilityChanged, this.gameObjectVisibilityChanged, this);
    this.gameObject.off(VisionComponent.VisibilityByCurrentPlayerChangedEvent, this.refreshOwnerUiVisibility, this);
  }
}
