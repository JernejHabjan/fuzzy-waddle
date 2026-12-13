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

/** Projects a one-pixel-per-tile color grid into one interactive isometric texture. */
export class MinimapTerrainRenderer {
  private static nextTextureId = 0;
  private texture?: Phaser.Textures.CanvasTexture;
  private image?: Phaser.GameObjects.Image;
  private grid?: HTMLCanvasElement;
  private gridContext?: CanvasRenderingContext2D;
  private layout?: MinimapLayout;
  private layerData?: Phaser.Tilemaps.Tile[][];
  private hoveredTile?: Vector2Simple;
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
    layerData: Phaser.Tilemaps.Tile[][]
  ): void {
    this.layout = layout;
    if (!this.texture) {
      const key = `minimap-terrain-${MinimapTerrainRenderer.nextTextureId++}`;
      const texture = hudScene.textures.createCanvas(key, layout.widthInPixels, layout.widthInPixels / 2);
      if (!texture) throw new Error("Could not create minimap terrain texture");
      this.texture = texture;
      this.grid = texture.canvas.ownerDocument.createElement("canvas");
      this.gridContext = this.grid.getContext("2d") ?? undefined;
      const selection = getSceneComponent(hudScene, MultiSelectionHandler);
      if (!selection) throw new Error("MultiSelectionHandler not found on parent");
      this.image = hudScene.add.image(layout.x, layout.y, texture).setOrigin(0);
      this.bindInput(this.image, probableWaffleScene, playerActionsHandler, selection);
    } else {
      this.texture.setSize(layout.widthInPixels, layout.widthInPixels / 2);
      this.image?.setSizeToFrame().setPosition(layout.x, layout.y);
    }

    if (this.grid && this.grid.width !== layout.widthInTiles) this.grid.width = layout.widthInTiles;
    if (this.grid && this.grid.height !== layout.widthInTiles) this.grid.height = layout.widthInTiles;
    this.hoveredTile = undefined;
    this.setVisible(true);
    this.recolorAll(fogOfWarComponent, layout, layerData);
  }

  setVisible(visible: boolean): void {
    this.image?.setVisible(visible);
    if (!visible) this.hoveredTile = undefined;
  }

  recolorAll(
    fogOfWarComponent: FogOfWarComponent | undefined,
    layout: MinimapLayout,
    layerData: Phaser.Tilemaps.Tile[][]
  ): void {
    this.layerData = layerData;
    this.gridContext?.clearRect(0, 0, layout.widthInTiles, layout.widthInTiles);
    for (let y = 0; y < layout.widthInTiles; y++) {
      for (let x = 0; x < layout.widthInTiles; x++) this.recolorTile(fogOfWarComponent, layerData, x, y);
    }
    this.refreshTexture();
  }

  recolorTile(
    fogOfWarComponent: FogOfWarComponent | undefined,
    layerData: Phaser.Tilemaps.Tile[][],
    tileX: number,
    tileY: number
  ): void {
    const tile = layerData[tileY]?.[tileX];
    if (!tile || !this.gridContext) return;
    const color = this.getTileVisibilityColor(fogOfWarComponent, tileX, tileY, this.getCachedBaseTileColor(tile));
    this.gridContext.fillStyle = `#${color.color.toString(16).padStart(6, "0")}`;
    this.gridContext.fillRect(tileX, tileY, 1, 1);
  }

  /** The controller coalesces tile edits before projecting and uploading the texture once. */
  refreshTexture(): void {
    const { texture, grid, layout } = this;
    if (!texture || !grid || !layout) return;
    const context = texture.getContext();
    context.clearRect(0, 0, texture.width, texture.height);
    context.save();
    context.imageSmoothingEnabled = false;
    const halfWidth = layout.pixelWidth / 2;
    const halfHeight = layout.pixelHeight / 2;
    context.setTransform(halfWidth, halfHeight, -halfWidth, halfHeight, layout.widthInPixels / 2, 0);
    context.drawImage(grid, 0, 0);
    context.restore();
    texture.refresh();
  }

  destroy(): void {
    this.image?.destroy();
    if (this.texture) this.texture.manager.remove(this.texture.key);
    this.image = undefined;
    this.texture = undefined;
    this.grid = undefined;
    this.gridContext = undefined;
    this.layout = undefined;
    this.layerData = undefined;
    this.hoveredTile = undefined;
    this.tileColorCache.clear();
    this.darkenedColorCache.clear();
  }

  private tileAt(localX: number, localY: number): Vector2Simple | undefined {
    const layout = this.layout;
    if (!layout) return undefined;
    const across = (localX - layout.widthInPixels / 2) / (layout.pixelWidth / 2);
    const down = localY / (layout.pixelHeight / 2);
    const x = Math.floor((down + across) / 2);
    const y = Math.floor((down - across) / 2);
    if (x < 0 || y < 0 || x >= layout.widthInTiles || y >= layout.widthInTiles) return undefined;
    return this.layerData?.[y]?.[x] ? { x, y } : undefined;
  }

  private bindInput(
    image: Phaser.GameObjects.Image,
    probableWaffleScene: ProbableWaffleScene,
    playerActionsHandler: PlayerActionsHandler | undefined,
    multiSelectionHandler: MultiSelectionHandler
  ): void {
    image.setInteractive(
      new Phaser.Geom.Rectangle(),
      (_area: Phaser.Geom.Rectangle, x: number, y: number) => this.tileAt(x, y) !== undefined
    );
    const onHover = (pointer: Phaser.Input.Pointer, x: number, y: number) => {
      const tile = this.tileAt(x, y);
      const previous = this.hoveredTile;
      this.hoveredTile = tile;
      if (!tile || (previous?.x === tile.x && previous.y === tile.y)) return;
      if (playerActionsHandler?.isHandlingActions() || multiSelectionHandler.multiSelecting) return;
      const signal = getSceneService(probableWaffleScene, MinimapSignalController);
      if (signal?.isArmed() || signal?.isPointerConsumed(pointer) || (pointer.event.altKey && signal?.isAvailable()))
        return;
      if (pointer.leftButtonDown()) this.host.moveCameraToTileCoordinates({ x: tile.y, y: tile.x });
    };
    image.on(Phaser.Input.Events.POINTER_OVER, onHover);
    image.on(Phaser.Input.Events.POINTER_MOVE, onHover);
    image.on(Phaser.Input.Events.POINTER_OUT, () => {
      this.hoveredTile = undefined;
    });
    image.on(
      Phaser.Input.Events.POINTER_DOWN,
      (pointer: Phaser.Input.Pointer, x: number, y: number, event: Phaser.Types.Input.EventData) => {
        const tile = this.tileAt(x, y);
        if (!tile || multiSelectionHandler.multiSelecting) return;
        this.hoveredTile = tile;
        const signal = getSceneService(probableWaffleScene, MinimapSignalController);
        if (signal?.isArmed() && pointer.rightButtonDown()) {
          signal.cancelFromPointer(pointer);
          event.stopPropagation();
          return;
        }
        if (signal?.trySignalMinimapTile(tile, pointer)) {
          event.stopPropagation();
          return;
        }
        if (pointer.rightButtonDown() || playerActionsHandler?.isHandlingActions()) {
          const tileVec3: Vector3Simple = { ...tile, z: 0 };
          this.host.assignActorActionToTileCoordinates(
            tileVec3,
            playerActionsHandler?.getCurrentOrderType() ?? OrderType.Move
          );
        } else if (pointer.leftButtonDown()) {
          this.host.moveCameraToTileCoordinates({ x: tile.y, y: tile.x });
        }
        playerActionsHandler?.stopOrderCommand();
      }
    );
  }

  private getCachedBaseTileColor(tile: Phaser.Tilemaps.Tile): Phaser.Display.Color {
    const colorProp = tile.properties["color"];
    if (!colorProp) return this.fallbackColor;
    let baseColor = this.tileColorCache.get(colorProp);
    if (!baseColor) {
      baseColor = Phaser.Display.Color.HexStringToColor(colorProp.substring(3));
      this.tileColorCache.set(colorProp, baseColor);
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
}
