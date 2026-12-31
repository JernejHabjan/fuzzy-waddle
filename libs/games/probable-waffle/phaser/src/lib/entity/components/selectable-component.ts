type GameObject = Phaser.GameObjects.GameObject;
import {
  getGameObjectBounds,
  getGameObjectDepth,
  getGameObjectRenderedTransform,
  getGameObjectVisualBounds,
  onObjectReady
} from "../../data/game-object-helper";
import { BehaviorSubject, Subscription } from "rxjs";
import Phaser from "phaser";
import { listenToSelectionEvents } from "../../data/scene-data";
import { getActorComponent } from "../../data/actor-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { ActorTranslateComponent } from "./movement/actor-translate-component";
import { HealthComponent } from "./combat/components/health-component";
import { ContainerComponent } from "./building/container-component";
import { VisionComponent } from "./vision-component";
import { type SelectableComponentData } from "@fuzzy-waddle/probable-waffle-protocol";
import type { SelectableDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/selectable-definition";
import { getFlatViewAdapter } from "../../world/services/flat-view/flat-view-owner";

export class SelectableComponent {
  private selected: boolean = false;
  private containerAllowsSelectionCircle = true;
  private selectionCircle!: Phaser.GameObjects.Graphics;
  private selectionCircleGeometryKey?: string;
  private actorMovedSubscription?: Subscription;
  private selectionChangedSubscription?: Subscription;
  private flatViewSubscription?: Subscription;
  selectionChanged: BehaviorSubject<boolean> = new BehaviorSubject<boolean>(false);
  constructor(
    private readonly gameObject: GameObject,
    private readonly selectableDefinition?: SelectableDefinition
  ) {
    onObjectReady(gameObject, this.init, this);
    gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy);
    gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
    gameObject.on(ContainerComponent.GameObjectVisibilityChanged, this.gameObjectVisibilityChanged, this);
    this.listenToSelectionEvents();
  }

  private init = () => {
    this.subscribeActorMove();
    this.subscribeFlatView();
  };

  private subscribeActorMove() {
    const actorTranslateComponent = getActorComponent(this.gameObject, ActorTranslateComponent);
    if (!actorTranslateComponent) return;
    this.actorMovedSubscription = actorTranslateComponent.actorMovedLogicalPosition.subscribe(this.update);
  }

  private subscribeFlatView() {
    const flatView = getFlatViewAdapter(this.gameObject.scene);
    if (!flatView) return;
    this.flatViewSubscription = flatView.isFlattened$.subscribe(() => {
      if (this.selected) this.update();
    });
  }

  private createSelectionCircle() {
    const graphics = this.gameObject.scene.add.graphics();
    graphics.visible = false;
    this.selectionCircle = graphics;
    this.gameObject.scene.add.existing(graphics);
    this.redrawSelectionCircleIfNeeded();
  }

  private redrawSelectionCircleIfNeeded() {
    if (!this.selectionCircle) return;
    const flatView = getFlatViewAdapter(this.gameObject.scene);
    const isFlattened = flatView?.isActorFlattened(this.gameObject) ?? false;
    const bounds = isFlattened ? getGameObjectVisualBounds(this.gameObject) : getGameObjectBounds(this.gameObject);
    if (!bounds) return;

    const width = bounds.width;
    const height = isFlattened ? bounds.height : width / 2;
    const offsetY = isFlattened ? 0 : (this.selectableDefinition?.offsetY ?? 0);
    const geometryKey = `${Math.round(width)}:${Math.round(height)}:${Math.round(offsetY)}`;
    if (this.selectionCircleGeometryKey === geometryKey) return;

    this.selectionCircleGeometryKey = geometryKey;
    const ellipse = new Phaser.Geom.Ellipse(0, offsetY, width, height);
    this.selectionCircle.clear();
    this.selectionCircle.lineStyle(2, 0xffffff);
    this.selectionCircle.strokeEllipseShape(ellipse);
  }

  setSelected(selected: boolean) {
    if (this.selected === selected) return;
    this.selected = selected;
    if (this.selected && !this.selectionCircle) this.createSelectionCircle();
    const visionComponent = getActorComponent(this.gameObject, VisionComponent);
    if (visionComponent && !visionComponent.visibilityByCurrentPlayer) selected = false;
    this.selectionCircle.visible = selected && this.containerAllowsSelectionCircle;
    if (selected) this.update();
    this.selectionChanged.next(selected);
  }

  getSelected(): boolean {
    return this.selected;
  }

  private update = () => {
    if (!this.selected) return;
    this.redrawSelectionCircleIfNeeded();
    this.setPosition();
    this.setDepth();
  };

  /**
   * sets selection circle position based on the game object's rendered transform (or flat-proxy center when collapsed).
   */
  private setPosition() {
    if (!this.selectionCircle) return;
    const flatBounds = getFlatViewAdapter(this.gameObject.scene)?.getFlatProxyVisualBounds(this.gameObject);
    if (flatBounds) {
      this.selectionCircle.setPosition(flatBounds.x + flatBounds.width / 2, flatBounds.y + flatBounds.height / 2);
      return;
    }
    const renderedTransform = getGameObjectRenderedTransform(this.gameObject);
    if (!renderedTransform) throw new Error("Transform not found");
    if (renderedTransform.x === undefined || renderedTransform.y === undefined) return;
    this.selectionCircle.setPosition(renderedTransform.x, renderedTransform.y);
  }

  private setDepth() {
    if (!this.selectionCircle) return;
    const flatDepth = getFlatViewAdapter(this.gameObject.scene)?.getFlatProxyDepth(this.gameObject);
    if (flatDepth !== null && flatDepth !== undefined) {
      this.selectionCircle.depth = flatDepth + 1;
      return;
    }
    const gameObjectDepth = getGameObjectDepth(this.gameObject);
    if (gameObjectDepth !== null) this.selectionCircle.depth = gameObjectDepth - 1;
  }

  private listenToSelectionEvents() {
    this.selectionChangedSubscription = listenToSelectionEvents(this.gameObject.scene)?.subscribe((payload) => {
      const gameObjectId = getActorComponent(this.gameObject, IdComponent)?.id;
      if (!gameObjectId) return;
      switch (payload.property) {
        case "selection.added":
          const selection = payload.data.playerStateData!.selection!;
          if (selection.includes(gameObjectId)) this.setSelected(true);
          break;
        case "selection.removed":
          const removed = payload.data.playerStateData!.selection!;
          if (removed.includes(gameObjectId)) this.setSelected(false);
          break;
        case "selection.set":
          const set = payload.data.playerStateData!.selection!;
          this.setSelected(set.includes(gameObjectId));
          break;
        case "selection.cleared":
          this.setSelected(false);
          break;
      }
    });
  }

  setData(data: Partial<SelectableComponentData>) {
    const selected = data.selected;
    if (selected !== undefined) {
      setTimeout(() => {
        // slight delay that ensures that other components have had a chance to update first
        this.setSelected(selected);
        this.setPosition();
      }, 1);
    }
  }

  getData(): SelectableComponentData {
    return {
      selected: this.getSelected()
    } satisfies SelectableComponentData;
  }

  private gameObjectVisibilityChanged(visible: boolean) {
    this.containerAllowsSelectionCircle = visible;
    if (!this.selectionCircle) return;
    this.selectionCircle.visible = this.selected && visible;
  }

  private destroy = () => {
    this.selectionCircle?.destroy();
    this.actorMovedSubscription?.unsubscribe();
    this.selectionChangedSubscription?.unsubscribe();
    this.flatViewSubscription?.unsubscribe();
    this.gameObject.off(ContainerComponent.GameObjectVisibilityChanged, this.gameObjectVisibilityChanged, this);
  };
}
