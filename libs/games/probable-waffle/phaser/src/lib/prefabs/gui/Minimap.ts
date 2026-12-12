import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import OnPointerDownScript from "@fuzzy-waddle/platform-game-host/phaser/script-nodes-basic/OnPointerDownScript";
/* START-USER-IMPORTS */
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { getSceneComponent, getSceneService } from "../../world/services/scene-component-helpers";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getActorComponent } from "../../data/actor-component";
import { ObjectDescriptorComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/object-descriptor-component";
import { getTileCoordsUnderObject } from "../../library/tile-under-object";
import { OwnerComponent } from "../../entity/components/owner-component";
import HudProbableWaffle from "../../world/scenes/hud-scenes/HudProbableWaffle";
import { MultiSelectionHandler } from "../../player/human-controller/multi-selection.handler";
import { NavigationService } from "../../world/services/navigation.service";
import { throttle } from "../../library/throttle";
import { FogOfWarComponent, FogOfWarMode } from "../../world/tilemap/fog-of-war.component";
import { VisionComponent } from "../../entity/components/vision-component";
import { PlayerActionsHandler } from "../../player/human-controller/player-actions-handler";
import { type GameObjectActionAssignerConfig } from "./game-object-action-assigner";
import { OrderType } from "../../ai/order-type";
import { getCurrentPlayerNumber } from "../../data/scene-data";
import { getBuildingCountsByPlayer, isLastEnemyBuilding } from "../../library/building-helpers";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { MinimapSignalController } from "../../player/human-controller/minimap-signal-controller";
import { projectMinimapTileToScreen } from "./minimap-signal-projection";
import { BaseScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import {
  isActorConcealedFromPlayer,
  TRAP_VISIBILITY_CHANGED_EVENT
} from "../../entity/components/building/trap-visibility.helper";
/* END-USER-IMPORTS */

export default class Minimap extends Phaser.GameObjects.Container {
  static assignActorActionToTileCoordinatesEvent = "assignActorActionToTileCoordinates";
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 0, y ?? 0);

    this.scaleX = 1.0265358293529236;
    this.scaleY = 0.9537232846001076;

    // minimap_bg
    const minimap_bg = scene.add.nineslice(
      12,
      -247,
      "gui",
      "cryos_mini_gui/surfaces/surface_parchment.png",
      64,
      48,
      3,
      3,
      3,
      3
    );
    minimap_bg.scaleX = 6.360057500071948;
    minimap_bg.scaleY = 4.918865473567761;
    minimap_bg.setOrigin(0, 0);
    this.add(minimap_bg);

    // preventDefaultScript_1
    new OnPointerDownScript(minimap_bg);

    // minimap_border
    const minimap_border = scene.add.nineslice(
      0,
      -255.17628729694155,
      "gui",
      "cryos_mini_gui/borders/border_wood.png",
      128,
      92,
      4,
      4,
      4,
      4
    );
    minimap_border.scaleX = 3.367102972114097;
    minimap_border.scaleY = 2.7741914555176357;
    minimap_border.setOrigin(0, 0);
    this.add(minimap_border);

    /* START-USER-CTR-CODE */
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  private minimapDiamonds: Phaser.GameObjects.Polygon[] = [];
  private actorDiamonds: Phaser.GameObjects.Polygon[] = [];
  private readonly minimapWidth = 400;
  private readonly smallMinimapWidth = 200;
  readonly minimapHideBreakpoint = 500;
  readonly minimapSmallScreenBreakpoint = 800;
  private readonly minimapMargin = 20;
  private probableWaffleScene?: ProbableWaffleScene;
  private hudProbableWaffle?: HudProbableWaffle;
  private fogOfWarComponent?: FogOfWarComponent;
  private playerActionsHandler?: PlayerActionsHandler;
  // Threshold for revealing last enemy buildings on minimap
  private readonly lastBuildingsThreshold = 3;
  // Cache for tile visibility colors to avoid recalculating
  private tileColorCache: Map<string, Phaser.Display.Color> = new Map();
  // Reusable fallback color instead of creating new random colors
  private readonly fallbackColor = new Phaser.Display.Color(128, 128, 128);
  // Store tile coordinates for each diamond to avoid recreating listeners
  private diamondTileCoords: Map<Phaser.GameObjects.Polygon, { i: number; j: number }> = new Map();
  private readonly activeSignalGraphics = new Set<Phaser.GameObjects.Graphics>();
  private readonly activeSignalTweens = new Set<Phaser.Tweens.Tween>();

  initializeWithParentScene(probableWaffleScene: ProbableWaffleScene, hudProbableWaffle: HudProbableWaffle) {
    this.probableWaffleScene = probableWaffleScene;
    this.hudProbableWaffle = hudProbableWaffle;
    this.fogOfWarComponent = getSceneComponent(probableWaffleScene, FogOfWarComponent);
    this.playerActionsHandler = getSceneService(probableWaffleScene, PlayerActionsHandler);
    this.redrawMinimap();
    this.probableWaffleScene.events.on(NavigationService.UpdateNavigationEvent, this.throttleRedrawMinimapFrameNonDeterministic, this);
    // Keep this throttled frame update: actor XY movement, ownership, and death/visibility changes do not emit navigation updates.
    // Do not replace it with UpdateNavigationEvent alone or actor markers and fog colors will become stale.
    this.probableWaffleScene.events.on(Phaser.Scenes.Events.UPDATE, this.throttleRedrawMinimapFrameNonDeterministic, this);
    this.probableWaffleScene.events.on(TRAP_VISIBILITY_CHANGED_EVENT, this.redrawMinimap, this);
  }

  private throttleRedrawMinimapFrameNonDeterministic = throttle(this.redrawMinimap.bind(this), 1000);

  redrawMinimap() {
    if (!this.probableWaffleScene || !this.hudProbableWaffle) return;
    const sceneWidth = this.hudProbableWaffle.scale.width;
    if (sceneWidth < this.minimapHideBreakpoint) return;
    const tileMapComponent = getSceneComponent(this.probableWaffleScene, TilemapComponent);
    if (!tileMapComponent) throw new Error("Tilemap component not found on parent scene");
    const width = tileMapComponent.tilemap.width;
    const widthInPixels = sceneWidth > this.minimapSmallScreenBreakpoint ? this.minimapWidth : this.smallMinimapWidth;
    const y = this.hudProbableWaffle.scale.height - widthInPixels / 2;
    const data = tileMapComponent.data;
    this.createIsometricMinimap(widthInPixels, width, this.minimapMargin, y - this.minimapMargin, data);
    this.fillMinimapWithActors(widthInPixels, width, this.minimapMargin, y - this.minimapMargin); // todo? subscribe to actor added/removed/moved
  }

  private createDiamondShape(
    x: number,
    y: number,
    isoX: number,
    isoY: number,
    pixelWidth: number,
    pixelHeight: number,
    color: Phaser.Display.Color,
    alpha: number = 1
  ): Phaser.GameObjects.Polygon {
    const diamondPoints = [
      { x: isoX, y: isoY + pixelHeight / 2 },
      { x: isoX + pixelWidth / 2, y: isoY },
      { x: isoX + pixelWidth, y: isoY + pixelHeight / 2 },
      { x: isoX + pixelWidth / 2, y: isoY + pixelHeight }
    ];
    if (!this.hudProbableWaffle) throw new Error("Parent scene not set");
    const diamond = this.hudProbableWaffle.add.polygon(
      x + pixelWidth / 2,
      y + pixelHeight / 2,
      diamondPoints,
      color.color,
      alpha
    );
    diamond.setInteractive(new Phaser.Geom.Polygon(diamondPoints), Phaser.Geom.Polygon.Contains);
    return diamond;
  }

  /**
   * Phaser darken doesn't work as desired
   */
  private darken(color: Phaser.Display.Color): Phaser.Display.Color {
    return new Phaser.Display.Color(
      Math.floor(color.red * 0.6 + 40),
      Math.floor(color.green * 0.6 + 40),
      Math.floor(color.blue * 0.6 + 40)
    );
  }

  private getTileVisibilityColor(tileX: number, tileY: number, baseColor: Phaser.Display.Color): Phaser.Display.Color {
    if (!this.fogOfWarComponent || this.fogOfWarComponent.getMode() === FogOfWarMode.ALL_VISIBLE) {
      return baseColor;
    }

    const visibility = this.fogOfWarComponent.getTileVisibility(tileX, tileY);

    switch (visibility) {
      case "visible":
        return baseColor;
      case "explored":
        return this.darken(baseColor);
      case "unexplored":
      default:
        const mode = this.fogOfWarComponent.getMode();
        if (mode === FogOfWarMode.PRE_EXPLORED) {
          return this.darken(baseColor);
        } else if (mode === FogOfWarMode.FULL_EXPLORATION) {
          // return black
          return new Phaser.Display.Color(51, 51, 51);
        } else {
          return baseColor;
        }
    }
  }

  private createIsometricMinimap(
    widthInPixels: number,
    widthInTiles: number,
    x: number,
    y: number,
    layerData: Phaser.Tilemaps.Tile[][]
  ) {
    const height = widthInPixels / 2;
    const pixelWidth = widthInPixels / widthInTiles;
    const pixelHeight = height / widthInTiles;
    const centerX = widthInPixels / 2;
    const offsetX = centerX - pixelWidth / 2;

    if (!this.hudProbableWaffle) throw new Error("Parent scene not set");
    const multiSelectionHandler = getSceneComponent(this.hudProbableWaffle, MultiSelectionHandler);
    if (!multiSelectionHandler) throw new Error("MultiSelectionHandler not found on parent");

    // Reuse existing diamonds if possible, only create/destroy as needed
    let diamondIndex = 0;
    for (let i = 0; i < widthInTiles; i++) {
      for (let j = 0; j < widthInTiles; j++) {
        const tile = layerData[i]![j]!;

        // Get or compute base color once
        const cacheKey = `${tile.x},${tile.y}`;
        let baseColor = this.tileColorCache.get(cacheKey);
        if (!baseColor) {
          baseColor = this.getColorFromTiledProperty(tile) ?? this.fallbackColor;
          this.tileColorCache.set(cacheKey, baseColor);
        }

        // Get tile visibility and apply appropriate color
        const color = this.getTileVisibilityColor(j, i, baseColor);

        const isoX = offsetX + (j - i) * (pixelWidth / 2);
        const isoY = (i + j) * (pixelHeight / 2);

        // Reuse existing diamond or create new one
        let diamond: Phaser.GameObjects.Polygon;
        const needsRecreate = diamondIndex >= this.minimapDiamonds.length;

        if (!needsRecreate) {
          diamond = this.minimapDiamonds[diamondIndex]!;
          // Update existing diamond's position, color, and points (in case size changed)
          this.updateDiamondShape(diamond, x, y, isoX, isoY, pixelWidth, pixelHeight, color);
        } else {
          // Create new diamond
          diamond = this.createDiamondShape(x, y, isoX, isoY, pixelWidth, pixelHeight, color);
          this.minimapDiamonds.push(diamond);
        }

        // Only update event handlers if tile coordinates changed or diamond was newly created
        const storedCoords = this.diamondTileCoords.get(diamond);
        if (needsRecreate || !storedCoords || storedCoords.i !== i || storedCoords.j !== j) {
          this.diamondTileCoords.set(diamond, { i, j });
          diamond.removeAllListeners();

          // Pointer over is needed for continuous camera movement while dragging
          diamond.on(Phaser.Input.Events.POINTER_OVER, (pointer: Phaser.Input.Pointer) => {
            if (this.playerActionsHandler?.isHandlingActions()) return;
            if (multiSelectionHandler?.multiSelecting) return;
            const minimapSignalController = getSceneService(this.probableWaffleScene!, MinimapSignalController);
            if (
              minimapSignalController?.isArmed() ||
              minimapSignalController?.isPointerConsumed(pointer) ||
              (pointer.event.altKey && minimapSignalController?.isAvailable())
            ) {
              return;
            }
            if (pointer.leftButtonDown()) {
              this.moveCameraToTileCoordinates({ x: i, y: j });
            }
          });
          // pointer down is needed for single minimap click to move camera or assign action
          diamond.on(
            Phaser.Input.Events.POINTER_DOWN,
            (
              pointer: Phaser.Input.Pointer,
              _localX: number,
              _localY: number,
              event: Phaser.Types.Input.EventData
            ) => {
              if (multiSelectionHandler?.multiSelecting) return;
              const minimapSignalController = getSceneService(this.probableWaffleScene!, MinimapSignalController);
              if (minimapSignalController?.isArmed() && pointer.rightButtonDown()) {
                minimapSignalController.cancelFromPointer(pointer);
                event.stopPropagation();
                return;
              }
              if (minimapSignalController?.trySignalMinimapTile({ x: j, y: i }, pointer)) {
                event.stopPropagation();
                return;
              }
              const isHandlingPlayerAction = this.playerActionsHandler?.isHandlingActions() === true;
              if (pointer.rightButtonDown() || isHandlingPlayerAction) {
                const tileVec3 = { x: j, y: i, z: 0 };
                const orderType = this.playerActionsHandler?.getCurrentOrderType() ?? OrderType.Move;
                this.assignActorActionToTileCoordinates(tileVec3, orderType);
              } else if (pointer.leftButtonDown()) {
                this.moveCameraToTileCoordinates({ x: i, y: j });
              }
              this.playerActionsHandler?.stopOrderCommand();
            }
          );
        }

        diamondIndex++;
      }
    }

    // Hide/destroy excess diamonds if minimap shrunk (e.g., smaller map / reload)
    while (diamondIndex < this.minimapDiamonds.length) {
      const diamond = this.minimapDiamonds[diamondIndex];
      if (diamond) {
        diamond.setVisible(false);
        this.diamondTileCoords.delete(diamond);
      }
      diamondIndex++;
    }
  }

  /**
   * Update an existing diamond's position and appearance
   */
  private updateDiamondShape(
    diamond: Phaser.GameObjects.Polygon,
    x: number,
    y: number,
    isoX: number,
    isoY: number,
    pixelWidth: number,
    pixelHeight: number,
    color: Phaser.Display.Color
  ): void {
    // Update position
    diamond.setPosition(x + pixelWidth / 2, y + pixelHeight / 2);

    // Update color
    diamond.setFillStyle(color.color, 1);

    // Update points to handle size changes (e.g., when minimap zooms)
    // Note: We recreate the points array here to handle dynamic size changes.
    // This is a trade-off - we accept the small cost of array creation to avoid
    // needing to track and compare previous dimensions.
    const diamondPoints = [
      { x: isoX, y: isoY + pixelHeight / 2 },
      { x: isoX + pixelWidth / 2, y: isoY },
      { x: isoX + pixelWidth, y: isoY + pixelHeight / 2 },
      { x: isoX + pixelWidth / 2, y: isoY + pixelHeight }
    ];
    diamond.setTo(diamondPoints);

    // Ensure it's visible
    diamond.setVisible(true);
  }

  private getIsometricCoordinates(tileXY: Vector2Simple): { isoX: number; isoY: number } | null {
    const { x, y } = tileXY;

    if (!this.probableWaffleScene) throw new Error("Parent scene not set");
    const tileMapComponent = getSceneComponent(this.probableWaffleScene, TilemapComponent);
    if (!tileMapComponent) throw new Error("Tilemap component not found on parent scene");

    const tile = tileMapComponent.tilemap.getTileAt(x, y);
    if (!tile) return null;

    const isoX = (y - x) * (tile.width / 2);
    const isoY = (x + y) * (tile.height / 2);

    return { isoX, isoY };
  }

  private moveCameraToTileCoordinates(tileXY: Vector2Simple) {
    if (!this.probableWaffleScene) throw new Error("Parent scene not set");
    const isoCoords = this.getIsometricCoordinates(tileXY);
    if (!isoCoords) return;

    const { isoX, isoY } = isoCoords;
    this.probableWaffleScene.cameras.main.pan(isoX, isoY, 50, Phaser.Math.Easing.Quadratic.InOut);
  }

  displaySignal(tile: Vector2Simple, color: number): void {
    if (!this.probableWaffleScene || !this.hudProbableWaffle) return;
    const tilemap = getSceneComponent(this.probableWaffleScene, TilemapComponent)?.tilemap;
    if (!tilemap) return;

    const graphics = this.hudProbableWaffle.add.graphics().setDepth(10_000);
    this.activeSignalGraphics.add(graphics);
    const tween = this.hudProbableWaffle.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 1_500,
      onUpdate: (activeTween) => {
        graphics.clear();
        if (!this.visible || !this.hudProbableWaffle) return;
        const point = projectMinimapTileToScreen(tile, {
          sceneWidth: this.hudProbableWaffle.scale.width,
          sceneHeight: this.hudProbableWaffle.scale.height,
          minimapWidth: this.minimapWidth,
          smallMinimapWidth: this.smallMinimapWidth,
          minimapSmallScreenBreakpoint: this.minimapSmallScreenBreakpoint,
          minimapHideBreakpoint: this.minimapHideBreakpoint,
          minimapMargin: this.minimapMargin,
          mapWidthTiles: tilemap.width,
          mapHeightTiles: tilemap.height
        });
        if (!point) return;

        const progress = activeTween.getValue() ?? 0;
        for (const delay of [0, 0.22, 0.44]) {
          const ringProgress = Math.max(0, (progress - delay) / (1 - delay));
          if (ringProgress === 0) continue;
          graphics.lineStyle(2, color, 1 - ringProgress);
          graphics.strokeCircle(point.x, point.y, 4 + ringProgress * 22);
        }
      },
      onComplete: () => {
        this.activeSignalTweens.delete(tween);
        this.activeSignalGraphics.delete(graphics);
        graphics.destroy();
      }
    });
    this.activeSignalTweens.add(tween);
  }

  private assignActorActionToTileCoordinates(tileVec3: Vector3Simple, orderType: OrderType) {
    if (!this.probableWaffleScene) throw new Error("Parent scene not set");
    // console.log("Assigning action to tile coordinates", tileVec3, "with order type", orderType);
    this.probableWaffleScene.events.emit(Minimap.assignActorActionToTileCoordinatesEvent, {
      tileVec3,
      orderType
    } satisfies GameObjectActionAssignerConfig);
  }

  private shouldShowActorOnMinimap(actor: Phaser.GameObjects.GameObject): boolean {
    if (this.probableWaffleScene instanceof BaseScene && !this.probableWaffleScene.isSpectator) {
      const currentPlayer = getCurrentPlayerNumber(this.probableWaffleScene);
      if (isActorConcealedFromPlayer(actor, currentPlayer)) {
        return false;
      }
    }

    if (!this.fogOfWarComponent) return true;

    // If fog-of-war is set to ALL_VISIBLE, always show actors
    if (this.fogOfWarComponent.getMode() === FogOfWarMode.ALL_VISIBLE) {
      return true;
    }

    // Get the vision component to check if the actor is visible
    const visionComponent = getActorComponent(actor, VisionComponent);
    if (visionComponent) {
      return visionComponent.visibilityByCurrentPlayer;
    }

    return true; // Default to showing if no visibility logic applies
  }

  private fillMinimapWithActors(widthInPixels: number, widthInTiles: number, x: number, y: number) {
    if (!this.probableWaffleScene) throw new Error("Parent scene not set");
    const tileMapComponent = getSceneComponent(this.probableWaffleScene, TilemapComponent);
    if (!tileMapComponent) throw new Error("Tilemap component not found on parent scene");

    const height = widthInPixels / 2;
    const pixelWidth = widthInPixels / widthInTiles;
    const pixelHeight = height / widthInTiles;
    const centerX = widthInPixels / 2;
    const offsetX = centerX - pixelWidth / 2;

    // Instead of destroying all diamonds, we'll reuse them
    let actorDiamondIndex = 0;

    // Use ActorIndexSystem to get all actors efficiently
    const actorIndexSystem = getSceneService(this.probableWaffleScene, ActorIndexSystem);
    if (!actorIndexSystem) {
      console.warn("ActorIndexSystem not found, skipping minimap actor rendering");
      // Hide unused diamonds
      for (let i = actorDiamondIndex; i < this.actorDiamonds.length; i++) {
        this.actorDiamonds[i]!.setVisible(false);
      }
      return;
    }

    const allActors = actorIndexSystem.getAllIdActors();

    // Get building counts per player to determine which buildings to highlight
    const buildingCounts = getBuildingCountsByPlayer(allActors);
    const currentPlayer = getCurrentPlayerNumber(this.probableWaffleScene);

    for (const child of allActors) {
      const objectDescriptor = getActorComponent(child, ObjectDescriptorComponent);
      if (!objectDescriptor) continue;

      // Check if this is a last enemy building that should be revealed
      const isLastBuilding = isLastEnemyBuilding(child, buildingCounts, currentPlayer, this.lastBuildingsThreshold);

      // Skip actors that shouldn't be visible due to fog-of-war, unless they are last enemy buildings
      if (!isLastBuilding && !this.shouldShowActorOnMinimap(child)) continue;

      const tilesUnderObject: Vector2Simple[] = getTileCoordsUnderObject(tileMapComponent.tilemap, child);
      const ownerColor = getActorComponent(child, OwnerComponent)?.ownerColor;
      const defaultColor = objectDescriptor.objectDescriptorDefinition?.color;

      const black = new Phaser.Display.Color(0, 0, 0);
      const fallbackColor =
        defaultColor === null ? null : defaultColor ? Phaser.Display.Color.IntegerToColor(defaultColor) : black;
      let color = ownerColor ?? fallbackColor;

      // Highlight last enemy buildings with a brighter/pulsing effect
      if (isLastBuilding && color) {
        // Make the color brighter for last buildings
        color = new Phaser.Display.Color(
          Math.min(255, color.red + 80),
          Math.min(255, color.green + 80),
          Math.min(255, color.blue + 80)
        );
      }

      if (color) {
        for (const tile of tilesUnderObject) {
          let shouldShow = true;

          // Apply visibility rules based on fog of war mode, unless it's a last building
          if (
            !isLastBuilding &&
            this.fogOfWarComponent &&
            this.fogOfWarComponent.getMode() === FogOfWarMode.FULL_EXPLORATION
          ) {
            const tileVisibility = this.fogOfWarComponent.getTileVisibility(tile.x, tile.y);

            if (tileVisibility === "unexplored") {
              shouldShow = false;
            }
          }

          if (shouldShow) {
            const isoX = offsetX + (tile.x - tile.y) * (pixelWidth / 2);
            const isoY = (tile.x + tile.y) * (pixelHeight / 2);
            // Use higher alpha for last buildings to make them stand out
            const alpha = isLastBuilding ? 1.0 : 1.0;

            // Reuse or create actor diamond
            let diamond: Phaser.GameObjects.Polygon;
            if (actorDiamondIndex < this.actorDiamonds.length) {
              diamond = this.actorDiamonds[actorDiamondIndex]!;
              this.updateDiamondShape(diamond, x, y, isoX, isoY, pixelWidth, pixelHeight, color);
              diamond.setAlpha(alpha);
            } else {
              diamond = this.createDiamondShape(x, y, isoX, isoY, pixelWidth, pixelHeight, color, alpha);
              this.actorDiamonds.push(diamond);
            }

            actorDiamondIndex++;
          }
        }
      }
    }

    // Hide excess actor diamonds instead of destroying them
    for (let i = actorDiamondIndex; i < this.actorDiamonds.length; i++) {
      this.actorDiamonds[i]!.setVisible(false);
    }
  }

  private getColorFromTiledProperty(tile: Phaser.Tilemaps.Tile): Phaser.Display.Color | null {
    const color = tile.properties["color"];
    if (color) {
      // removes leading "#" and "ff"
      return Phaser.Display.Color.HexStringToColor(color.substring(3));
    }
    return null;
  }

  override destroy(fromScene?: boolean) {
    this.minimapDiamonds.forEach((diamond) => diamond.destroy());
    this.actorDiamonds.forEach((diamond) => diamond.destroy());
    this.activeSignalTweens.forEach((tween) => tween.stop());
    this.activeSignalTweens.clear();
    this.activeSignalGraphics.forEach((graphics) => graphics.destroy());
    this.activeSignalGraphics.clear();
    this.tileColorCache.clear();
    this.diamondTileCoords.clear();
    this.probableWaffleScene?.events.off(NavigationService.UpdateNavigationEvent, this.throttleRedrawMinimapFrameNonDeterministic, this);
    this.probableWaffleScene?.events.off(Phaser.Scenes.Events.UPDATE, this.throttleRedrawMinimapFrameNonDeterministic, this);
    this.probableWaffleScene?.events.off(TRAP_VISIBILITY_CHANGED_EVENT, this.redrawMinimap, this);
    super.destroy(fromScene);
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
