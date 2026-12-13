import Phaser from "phaser";
import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { OrderType } from "../../ai/order-type";
import type { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { MinimapSignalController } from "../../player/human-controller/minimap-signal-controller";
import { MultiSelectionHandler } from "../../player/human-controller/multi-selection.handler";
import type { PlayerActionsHandler } from "../../player/human-controller/player-actions-handler";
import type HudProbableWaffle from "../../world/scenes/hud-scenes/HudProbableWaffle";
import { getSceneComponent, getSceneService } from "../../world/services/scene-component-helpers";
import { FogOfWarMode, type FogOfWarComponent } from "../../world/tilemap/fog-of-war.component";
import type { MinimapLayout } from "./minimap-layout";
import type { MinimapReactiveControllerHost } from "./minimap-reactive-controller-host";

/**
 * Renders and incrementally recolors the isometric minimap terrain grid.
 * Diamond geometry is built or resized only when layout dimensions change; fog updates recolor dirty tiles in place.
 */
export class MinimapTerrainRenderer {
  private readonly terrainDiamonds: Phaser.GameObjects.Polygon[] = [];
  private readonly diamondTileCoords = new Map<Phaser.GameObjects.Polygon, { i: number; j: number }>();
  private readonly tileColorCache = new Map<string, Phaser.Display.Color>();
  private readonly darkenedColorCache = new Map<number, Phaser.Display.Color>();
  private readonly fallbackColor = new Phaser.Display.Color(128, 128, 128);
  private readonly unexploredColor = new Phaser.Display.Color(51, 51, 51);

  constructor(private readonly host: MinimapReactiveControllerHost) {}

  syncLayout(
    probableWaffleScene: ProbableWaffleScene,
    hudScene: HudProbableWaffle,
    fogOfWarComponent: FogOfWarComponent | undefined,
    playerActionsHandler: PlayerActionsHandler | undefined,
    layout: MinimapLayout,
    layerData: Phaser.Tilemaps.Tile[][],
    cellSizeChanged: boolean
  ): void {
    const multiSelectionHandler = getSceneComponent(hudScene, MultiSelectionHandler);
    if (!multiSelectionHandler) throw new Error("MultiSelectionHandler not found on parent");

    const localPoints = this.createLocalDiamondPoints(layout.pixelWidth, layout.pixelHeight);
    let diamondIndex = 0;

    for (let i = 0; i < layout.widthInTiles; i++) {
      for (let j = 0; j < layout.widthInTiles; j++) {
        const tile = layerData[i]?.[j];
        if (!tile) continue;
        const baseColor = this.getCachedBaseTileColor(tile);
        const color = this.getTileVisibilityColor(fogOfWarComponent, j, i, baseColor);
        const isoX = layout.offsetX + (j - i) * (layout.pixelWidth / 2);
        const isoY = (i + j) * (layout.pixelHeight / 2);
        const screenX = layout.x + isoX + layout.pixelWidth / 2;
        const screenY = layout.y + isoY + layout.pixelHeight / 2;

        const existingDiamond = this.terrainDiamonds[diamondIndex];
        const isNew = !existingDiamond;
        let diamond: Phaser.GameObjects.Polygon;
        if (isNew) {
          diamond = hudScene.add.polygon(screenX, screenY, localPoints, color.color, 1);
          diamond.setInteractive(new Phaser.Geom.Polygon(localPoints), Phaser.Geom.Polygon.Contains);
          this.terrainDiamonds.push(diamond);
        } else {
          diamond = existingDiamond;
          diamond.setPosition(screenX, screenY);
          diamond.setFillStyle(color.color, 1);
          if (cellSizeChanged) {
            diamond.setTo(localPoints);
            if (diamond.input) {
              diamond.input.hitArea = new Phaser.Geom.Polygon(localPoints);
            }
          }
          diamond.setVisible(true);
        }

        const storedCoords = this.diamondTileCoords.get(diamond);
        if (isNew || !storedCoords || storedCoords.i !== i || storedCoords.j !== j) {
          this.diamondTileCoords.set(diamond, { i, j });
          this.bindDiamondInput(probableWaffleScene, playerActionsHandler, multiSelectionHandler, diamond, i, j);
        }

        diamondIndex++;
      }
    }

    while (diamondIndex < this.terrainDiamonds.length) {
      const diamond = this.terrainDiamonds[diamondIndex];
      if (diamond) {
        diamond.setVisible(false);
        this.diamondTileCoords.delete(diamond);
      }
      diamondIndex++;
    }
  }

  recolorAll(
    fogOfWarComponent: FogOfWarComponent | undefined,
    layout: MinimapLayout,
    layerData: Phaser.Tilemaps.Tile[][]
  ): void {
    for (let i = 0; i < layout.widthInTiles; i++) {
      for (let j = 0; j < layout.widthInTiles; j++) {
        this.recolorTile(fogOfWarComponent, layout, layerData, j, i);
      }
    }
  }

  recolorTile(
    fogOfWarComponent: FogOfWarComponent | undefined,
    layout: MinimapLayout,
    layerData: Phaser.Tilemaps.Tile[][],
    tileX: number,
    tileY: number
  ): void {
    const diamond = this.terrainDiamonds[tileY * layout.widthInTiles + tileX];
    const tile = layerData[tileY]?.[tileX];
    if (!diamond || !tile) return;
    const baseColor = this.getCachedBaseTileColor(tile);
    const color = this.getTileVisibilityColor(fogOfWarComponent, tileX, tileY, baseColor);
    diamond.setFillStyle(color.color, 1);
  }

  destroy(): void {
    this.terrainDiamonds.forEach((diamond) => diamond.destroy());
    this.terrainDiamonds.length = 0;
    this.diamondTileCoords.clear();
    this.tileColorCache.clear();
    this.darkenedColorCache.clear();
  }

  private bindDiamondInput(
    probableWaffleScene: ProbableWaffleScene,
    playerActionsHandler: PlayerActionsHandler | undefined,
    multiSelectionHandler: MultiSelectionHandler,
    diamond: Phaser.GameObjects.Polygon,
    i: number,
    j: number
  ): void {
    diamond.removeAllListeners();
    diamond.on(Phaser.Input.Events.POINTER_OVER, (pointer: Phaser.Input.Pointer) => {
      if (playerActionsHandler?.isHandlingActions()) return;
      if (multiSelectionHandler.multiSelecting) return;
      const minimapSignalController = getSceneService(probableWaffleScene, MinimapSignalController);
      if (
        minimapSignalController?.isArmed() ||
        minimapSignalController?.isPointerConsumed(pointer) ||
        (pointer.event.altKey && minimapSignalController?.isAvailable())
      ) {
        return;
      }
      if (pointer.leftButtonDown()) {
        this.host.moveCameraToTileCoordinates({ x: i, y: j });
      }
    });

    diamond.on(
      Phaser.Input.Events.POINTER_DOWN,
      (pointer: Phaser.Input.Pointer, _localX: number, _localY: number, event: Phaser.Types.Input.EventData) => {
        if (multiSelectionHandler.multiSelecting) return;
        const minimapSignalController = getSceneService(probableWaffleScene, MinimapSignalController);
        if (minimapSignalController?.isArmed() && pointer.rightButtonDown()) {
          minimapSignalController.cancelFromPointer(pointer);
          event.stopPropagation();
          return;
        }
        if (minimapSignalController?.trySignalMinimapTile({ x: j, y: i }, pointer)) {
          event.stopPropagation();
          return;
        }
        const isHandlingPlayerAction = playerActionsHandler?.isHandlingActions() === true;
        if (pointer.rightButtonDown() || isHandlingPlayerAction) {
          const tileVec3: Vector3Simple = { x: j, y: i, z: 0 };
          const orderType = playerActionsHandler?.getCurrentOrderType() ?? OrderType.Move;
          this.host.assignActorActionToTileCoordinates(tileVec3, orderType);
        } else if (pointer.leftButtonDown()) {
          this.host.moveCameraToTileCoordinates({ x: i, y: j });
        }
        playerActionsHandler?.stopOrderCommand();
      }
    );
  }

  private getCachedBaseTileColor(tile: Phaser.Tilemaps.Tile): Phaser.Display.Color {
    const cacheKey = `${tile.x},${tile.y}`;
    let baseColor = this.tileColorCache.get(cacheKey);
    if (!baseColor) {
      const colorProp = tile.properties["color"];
      baseColor = colorProp ? Phaser.Display.Color.HexStringToColor(colorProp.substring(3)) : this.fallbackColor;
      this.tileColorCache.set(cacheKey, baseColor);
    }
    return baseColor;
  }

  private getTileVisibilityColor(
    fogOfWarComponent: FogOfWarComponent | undefined,
    tileX: number,
    tileY: number,
    baseColor: Phaser.Display.Color
  ): Phaser.Display.Color {
    if (!fogOfWarComponent || fogOfWarComponent.getMode() === FogOfWarMode.ALL_VISIBLE) {
      return baseColor;
    }
    const visibility = fogOfWarComponent.getTileVisibility(tileX, tileY);
    if (visibility === "visible") return baseColor;
    if (visibility === "explored") return this.darkenCached(baseColor);
    const mode = fogOfWarComponent.getMode();
    if (mode === FogOfWarMode.PRE_EXPLORED) return this.darkenCached(baseColor);
    if (mode === FogOfWarMode.FULL_EXPLORATION) return this.unexploredColor;
    return baseColor;
  }

  private darkenCached(color: Phaser.Display.Color): Phaser.Display.Color {
    const cached = this.darkenedColorCache.get(color.color);
    if (cached) return cached;
    const darkened = new Phaser.Display.Color(
      Math.floor(color.red * 0.6 + 40),
      Math.floor(color.green * 0.6 + 40),
      Math.floor(color.blue * 0.6 + 40)
    );
    this.darkenedColorCache.set(color.color, darkened);
    return darkened;
  }

  private createLocalDiamondPoints(pixelWidth: number, pixelHeight: number): Vector2Simple[] {
    return [
      { x: 0, y: pixelHeight / 2 },
      { x: pixelWidth / 2, y: 0 },
      { x: pixelWidth, y: pixelHeight / 2 },
      { x: pixelWidth / 2, y: pixelHeight }
    ];
  }
}
