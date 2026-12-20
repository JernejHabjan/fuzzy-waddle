import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import OnPointerDownScript from "@fuzzy-waddle/platform-game-host/phaser/script-nodes-basic/OnPointerDownScript";
/* START-USER-IMPORTS */
import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { OrderType } from "../../ai/order-type";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import HudProbableWaffle from "../../world/scenes/hud-scenes/HudProbableWaffle";
import { getSceneComponent } from "../../world/services/scene-component-helpers";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import { type GameObjectActionAssignerConfig } from "./game-object-action-assigner";
import { MinimapReactiveController } from "./minimap-reactive-controller";
import { projectMinimapTileToScreen } from "./minimap-signal-projection";
import { FactionHudPanel } from "./faction-hud-panel";
import type { HudFactionSkin } from "./hud-faction-skin";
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
    this.frame = minimap_border;
    this.factionPanel = new FactionHudPanel(this, minimap_bg, "minimap", minimap_border);
    /* END-USER-CTR-CODE */
  }

  /* START-USER-CODE */
  private readonly frame: Phaser.GameObjects.NineSlice;
  private readonly factionPanel: FactionHudPanel;
  private readonly minimapWidth = 400;
  private readonly smallMinimapWidth = 200;
  readonly minimapHideBreakpoint = 500;
  readonly minimapSmallScreenBreakpoint = 800;
  private readonly minimapMargin = 20;
  private minimapContentScale = 1;
  // Threshold for revealing last enemy buildings on minimap
  private readonly lastBuildingsThreshold = 3;
  private probableWaffleScene?: ProbableWaffleScene;
  private hudProbableWaffle?: HudProbableWaffle;
  private readonly activeSignalGraphics = new Set<Phaser.GameObjects.Graphics>();
  private readonly activeSignalTweens = new Set<Phaser.Tweens.Tween>();
  private readonly reactiveController = new MinimapReactiveController({
    minimapWidth: this.minimapWidth,
    smallMinimapWidth: this.smallMinimapWidth,
    minimapHideBreakpoint: this.minimapHideBreakpoint,
    minimapSmallScreenBreakpoint: this.minimapSmallScreenBreakpoint,
    minimapMargin: this.minimapMargin,
    getContentScale: () => this.minimapContentScale,
    lastBuildingsThreshold: this.lastBuildingsThreshold,
    moveCameraToTileCoordinates: (tileXY) => this.moveCameraToTileCoordinates(tileXY),
    assignActorActionToTileCoordinates: (tileVec3, orderType) =>
      this.assignActorActionToTileCoordinates(tileVec3, orderType)
  });

  initializeWithParentScene(probableWaffleScene: ProbableWaffleScene, hudProbableWaffle: HudProbableWaffle) {
    this.probableWaffleScene = probableWaffleScene;
    this.hudProbableWaffle = hudProbableWaffle;
    this.reactiveController.initialize(probableWaffleScene, hudProbableWaffle);
  }

  getFrameBounds(): Phaser.Geom.Rectangle {
    return this.frame.getBounds();
  }

  setFactionSkin(skin: HudFactionSkin | undefined): void {
    const scale = this.factionPanel.setSkin(skin) ? 0.88 : 1;
    if (scale === this.minimapContentScale) return;
    this.minimapContentScale = scale;
    this.redrawMinimap();
  }

  redrawMinimap() {
    this.reactiveController?.redrawFull();
  }

  flushPendingMinimapUpdates() {
    this.reactiveController?.flushPendingUpdates();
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
          minimapContentScale: this.minimapContentScale,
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
    this.probableWaffleScene.events.emit(Minimap.assignActorActionToTileCoordinatesEvent, {
      tileVec3,
      orderType
    } satisfies GameObjectActionAssignerConfig);
  }

  override destroy(fromScene?: boolean) {
    this.reactiveController?.destroy();
    this.activeSignalTweens.forEach((tween) => tween.stop());
    this.activeSignalTweens.clear();
    this.activeSignalGraphics.forEach((graphics) => graphics.destroy());
    this.activeSignalGraphics.clear();
    super.destroy(fromScene);
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
