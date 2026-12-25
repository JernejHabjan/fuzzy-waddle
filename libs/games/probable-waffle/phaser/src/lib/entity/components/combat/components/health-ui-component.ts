import Phaser from "phaser";
import { HealthComponent } from "./health-component";
import { getActorComponent } from "../../../../data/actor-component";
import { Subscription } from "rxjs";
import { getGameObjectVisualBounds, onObjectReady } from "../../../../data/game-object-helper";
import { OwnerComponent } from "../../owner-component";
import { ActorTranslateComponent } from "../../movement/actor-translate-component";
import { getFlatViewAdapter } from "../../../../world/services/flat-view/flat-view-owner";
import { HealthBarBatchRenderer, type HealthBarEntry } from "./health-bar-batch-renderer";

export class HealthUiComponent {
  static readonly ZIndex = 1;
  private healthComponent?: HealthComponent;
  private readonly batchRenderer: HealthBarBatchRenderer;
  private readonly entry: HealthBarEntry;
  private active = true;
  private barWidth = 25;
  private readonly barHeight = 8;
  static readonly barBorder = 2;
  private readonly aboveGameObjectOffset = 12;

  private redThreshold = 0.3;
  private orangeThreshold = 0.5;
  private yellowThreshold = 0.7;
  private changedSubscription?: Subscription;
  private actorMovedSubscription?: Subscription;
  private flatViewSubscription?: Subscription;

  private readonly healthColors = {
    red: 0xff0000,
    orange: 0xff8c00, // Darker orange
    yellow: 0xffd700, // Golden yellow for better contrast
    green: 0x00ff00
  };

  private readonly armorColors = {
    red: 0x8b4513, // Saddle brown for damaged armor
    orange: 0x808080, // Gray for moderately worn armor
    yellow: 0xa9a9a9, // Dark gray for lightly worn armor
    green: 0xb8b8b8 // Light steel color for pristine armor
  };

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    private readonly type: "health" | "armor"
  ) {
    this.batchRenderer = HealthBarBatchRenderer.forScene(this.gameObject.scene);
    this.entry = {
      x: 0,
      y: 0,
      width: this.barWidth,
      height: this.barHeight,
      border: HealthUiComponent.barBorder,
      fillWidth: 0,
      fillColor: this.type === "health" ? this.healthColors.green : this.armorColors.green,
      visible: true
    };
    this.batchRenderer.register(this.entry);
    onObjectReady(gameObject, this.init, this);
    gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
    gameObject.on(OwnerComponent.OwnerColorAppliedEvent, this.draw, this);
  }

  private init() {
    this.healthComponent = getActorComponent(this.gameObject, HealthComponent)!;
    switch (this.type) {
      case "health":
        this.changedSubscription = this.healthComponent.healthChanged.subscribe(() => this.draw());
        break;
      case "armor":
        this.changedSubscription = this.healthComponent.armorChanged.subscribe(() => this.draw());
        break;
    }
    this.subscribeActorMove();
    this.flatViewSubscription = getFlatViewAdapter(this.gameObject.scene)?.isFlattened$.subscribe(() => {
      this.refresh();
    });

    // Calculate the bar width based on the parent object's bounds
    const bounds = getGameObjectVisualBounds(this.gameObject);
    if (bounds) {
      this.barWidth = Math.max(Math.round(bounds.width / 3), 25);
    }

    this.draw();
  }

  private subscribeActorMove() {
    const actorTranslateComponent = getActorComponent(this.gameObject, ActorTranslateComponent);
    if (!actorTranslateComponent) return;
    this.actorMovedSubscription = actorTranslateComponent.actorMovedLogicalPosition.subscribe(() => {
      this.updateElementPosition();
    });
  }

  private updateElementPosition() {
    if (!this.active || !this.entry.visible) return;
    const { x, y } = this.getBounds();
    if (this.entry.x !== x || this.entry.y !== y) {
      this.entry.x = x;
      this.entry.y = y;
      this.batchRenderer.markDirty();
    }
  }

  private get progressInFraction() {
    if (!this.healthComponent) return 0;
    switch (this.type) {
      case "health":
        return this.healthComponent.healthComponentData.health / this.healthComponent.healthDefinition.maxHealth;
      case "armor":
        return this.healthComponent.healthComponentData.armour / this.healthComponent.healthDefinition.maxArmour!;
    }
  }

  /**
   * Calculate the position and size of the bar based on the gameObject bounds.
   * Ensure that barWidth is set from the parent object's width.
   */
  getBounds(): Phaser.Geom.Rectangle {
    const bounds = getGameObjectVisualBounds(this.gameObject);
    if (!bounds) return new Phaser.Geom.Rectangle(0, 0, this.barWidth, this.barHeight);

    // Ensure the bar width is calculated from the parent object's width
    this.barWidth = Math.max(Math.round(bounds.width / 3), 25);

    const width = this.barWidth;
    const x = bounds.centerX - width / 2;
    let y = bounds.centerY - bounds.height / 2 - this.aboveGameObjectOffset;
    if (this.type === "armor") {
      y += this.barHeight - HealthUiComponent.barBorder;
    }
    return new Phaser.Geom.Rectangle(x, y, width, this.barHeight);
  }

  destroy() {
    if (!this.active) return;
    this.active = false;
    this.entry.visible = false;
    this.batchRenderer.unregister(this.entry);
    this.changedSubscription?.unsubscribe();
    this.actorMovedSubscription?.unsubscribe();
    this.flatViewSubscription?.unsubscribe();
    this.gameObject.off(OwnerComponent.OwnerColorAppliedEvent, this.draw, this);
  }

  refresh() {
    if (!this.active) return;
    this.draw();
  }

  private draw() {
    if (!this.active || !this.entry.visible) return;

    const bounds = this.getBounds();
    const { x, y, width, height } = bounds;
    const colors = this.type === "health" ? this.healthColors : this.armorColors;
    const progress = this.progressInFraction;
    const fillColor =
      progress < this.redThreshold
        ? colors.red
        : progress < this.orangeThreshold
          ? colors.orange
          : progress < this.yellowThreshold
            ? colors.yellow
            : colors.green;
    const fillWidth = Math.max(0, Math.floor((width - 2 * HealthUiComponent.barBorder) * progress));

    if (
      this.entry.x !== x ||
      this.entry.y !== y ||
      this.entry.width !== width ||
      this.entry.height !== height ||
      this.entry.fillWidth !== fillWidth ||
      this.entry.fillColor !== fillColor
    ) {
      this.entry.x = x;
      this.entry.y = y;
      this.entry.width = width;
      this.entry.height = height;
      this.entry.fillWidth = fillWidth;
      this.entry.fillColor = fillColor;
      this.batchRenderer.markDirty();
    }
  }

  setVisibility(visible: boolean) {
    if (!this.active) return;
    const changed = this.entry.visible !== visible;
    this.entry.visible = visible;
    if (visible) {
      this.draw();
    }
    if (changed) {
      this.batchRenderer.markDirty();
    }
  }
}
