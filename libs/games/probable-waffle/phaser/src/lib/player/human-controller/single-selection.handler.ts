import Phaser from "phaser";
import { GameObjects, Input } from "phaser";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { getActorComponent } from "../../data/actor-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { MULTI_SELECTING } from "./multi-selection.handler";
import type { ActorId, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import type {
  ProbableWaffleDoubleSelectionData,
  ProbableWaffleSelectionData
} from "@fuzzy-waddle/probable-waffle-protocol";
import { getSelectableGameObject, onSceneInitialized } from "../../data/game-object-helper";
import { IsoHelper } from "../../world/tilemap/iso-helper";
import { getSceneComponent, getSceneService } from "../../world/services/scene-component-helpers";
import { BuildingCursor } from "./building-cursor";
import { SpellCursor } from "./spell-cursor";
type Pointer = Phaser.Input.Pointer;
type GameObject = Phaser.GameObjects.GameObject;
import { PlayerActionsHandler } from "./player-actions-handler";
import { MinimapSignalController } from "./minimap-signal-controller";
import { GateComponent } from "../../entity/components/building/gate-component";
import { ConstructionSiteComponent } from "../../entity/components/construction/construction-site-component";
import { OwnerComponent } from "../../entity/components/owner-component";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { getCurrentPlayerNumber, getVisibilityViewerPlayerNumber, getPlayer } from "../../data/scene-data";
import { dispatchGateControlCommand } from "../../data/commands/queue-command-dispatch";
import { BaseScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import { isActorConcealedFromPlayer } from "../../entity/components/building/trap-visibility.helper";

export class SingleSelectionHandler {
  private readonly debug = false;
  private multiSelecting: boolean = false;
  private lastClickTime: number = 0;
  private lastClickedObjectId?: string;
  private readonly doubleClickThreshold: number = 300; // ms
  private playerActionsHandler!: PlayerActionsHandler;
  constructor(
    private readonly scene: ProbableWaffleScene,
    private readonly hudScene: ProbableWaffleScene,
    private readonly tilemap: Phaser.Tilemaps.Tilemap
  ) {
    onSceneInitialized(scene, this.init, this);
    this.bindSceneInput();
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    hudScene.events.on(MULTI_SELECTING, this.onMultiSelecting, this);
  }

  private init() {
    this.playerActionsHandler = getSceneService(this.scene, PlayerActionsHandler)!;
  }

  private onMultiSelecting(multiSelecting: boolean) {
    // timeout so this is executed after this pointer up event
    setTimeout(() => {
      this.multiSelecting = multiSelecting;
      if (this.debug) {
        console.log("multiSelecting", multiSelecting);
      }
    });
  }

  private bindSceneInput() {
    this.scene.input.on(
      Phaser.Input.Events.POINTER_UP,
      (pointer: Input.Pointer, gameObjectsUnderCursor: GameObjects.GameObject[]) => {
        if (getSceneService(this.scene, MinimapSignalController)?.isPointerConsumed(pointer)) return;
        const spellCursor = getSceneService(this.scene, SpellCursor);
        if (spellCursor?.isCasting || spellCursor?.isPointerConsumed(pointer)) return;
        if (this.multiSelecting || this.playerActionsHandler.isHandlingActions()) return;

        const buildingCursor = getSceneComponent(this.scene, BuildingCursor);
        if (buildingCursor && buildingCursor.placingBuilding) return; // don't allow selection while placing a building

        // Check if an interactive object was clicked
        const isLeftClick = pointer.leftButtonReleased();
        const isRightClick = pointer.rightButtonReleased();
        if (!isRightClick && !isLeftClick) return;
        const isShiftDown = pointer.event.shiftKey; // shift removes from selection
        const isCtrlDown = pointer.event.ctrlKey; // ctrl adds to selection
        const { worldPosition, clickedTileXY, interactiveObjectIds } =
          SingleSelectionHandler.getTileAndGameObjectsOnPointerClick(this.scene, pointer, gameObjectsUnderCursor);
        if (interactiveObjectIds.length > 0) {
          if (this.debug) {
            console.log("clicked on interactive objects", gameObjectsUnderCursor.length, interactiveObjectIds);
          }
          // Double-click detection for interactive objects
          const now = Date.now();
          const objectId = interactiveObjectIds[0]!;
          // Only left-clicks select a viewport group. Right-clicks remain commands so a quick repeat never
          // replaces selection.
          const isDoubleClick =
            isLeftClick &&
            now - this.lastClickTime < this.doubleClickThreshold &&
            this.lastClickedObjectId === objectId;
          this.lastClickTime = now;
          this.lastClickedObjectId = objectId;

          if (isLeftClick && !isShiftDown && !isCtrlDown && this.tryToggleSelectedGate(objectId)) {
            return;
          }
          if (isDoubleClick) {
            this.sendDoubleClick(objectId);
            return;
          }
          // if we clicked on top of terrain object, then emit terrain selection -- todo wall
          const clickedOnTopOfTerrain = false;
          if (clickedOnTopOfTerrain) {
            this.sendTerrainSelection(
              isLeftClick ? "left" : "right",
              {
                x: 0,
                y: 0,
                z: 0
              },
              {
                x: 0,
                y: 0,
                z: 0
              },
              isShiftDown,
              isCtrlDown
            );
          } else {
            this.sendSelection(isLeftClick ? "left" : "right", interactiveObjectIds, isShiftDown, isCtrlDown);
          }
        } else {
          // No interactive object was clicked, handle tilemap click
          const maxTileX = this.tilemap.width;
          const maxTileY = this.tilemap.height;
          const minTileX = 0;
          const minTileY = 0;
          if (
            clickedTileXY.x < minTileX ||
            clickedTileXY.x > maxTileX ||
            clickedTileXY.y < minTileY ||
            clickedTileXY.y > maxTileY
          ) {
            this.sendDeselect();
            return;
          }
          this.sendTerrainSelection(
            isLeftClick ? "left" : "right",
            { x: clickedTileXY.x, y: clickedTileXY.y, z: 0 },
            { x: worldPosition.x, y: worldPosition.y, z: 0 },
            isShiftDown,
            isCtrlDown
          );
        }
      },
      this
    );
  }

  static getTileAndGameObjectsOnPointerClick(
    scene: Phaser.Scene,
    pointer: Pointer,
    gameObjectsUnderCursor: GameObject[]
  ) {
    // convert pointerXY to worldXY including camera zoom
    const worldPosition = scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const clickedTileXY = IsoHelper.isometricWorldToTileXY(scene, worldPosition.x, worldPosition.y, false);

    const currentPlayerNumber = scene instanceof BaseScene ? getVisibilityViewerPlayerNumber(scene) : undefined;
    const interactiveObjectIds = gameObjectsUnderCursor
      .map((go) => getSelectableGameObject(go))
      .filter((go): go is NonNullable<typeof go> => !!go && !isActorConcealedFromPlayer(go, currentPlayerNumber))
      .map((go) => getActorComponent(go, IdComponent)!.id);
    return { worldPosition, clickedTileXY, interactiveObjectIds };
  }

  public sendSelection(
    button: "left" | "right",
    objectIds: ActorId[],
    shiftKey: boolean = false,
    ctrlKey: boolean = false
  ) {
    this.scene.communicator.allScenes!.emit({
      name: "selection.singleSelect",
      data: {
        button,
        objectIds,
        shiftKey,
        ctrlKey
      } satisfies ProbableWaffleSelectionData
    });
  }

  public sendDoubleClick(objectId: ActorId) {
    this.scene.communicator.allScenes!.emit({
      name: "selection.doubleSelect",
      data: {
        objectId
      } satisfies ProbableWaffleDoubleSelectionData
    });
  }

  private sendDeselect() {
    this.scene.communicator.allScenes!.emit({
      name: "selection.deselect"
    });
  }

  private sendTerrainSelection(
    button: "left" | "right",
    terrainSelectedTileVec3: Vector3Simple,
    terrainSelectedWorldVec3: Vector3Simple,
    shiftKey: boolean = false,
    ctrlKey: boolean = false
  ) {
    this.scene.communicator.allScenes!.emit({
      name: "selection.terrainSelect",
      data: {
        button,
        terrainSelectedTileVec3,
        terrainSelectedWorldVec3,
        shiftKey,
        ctrlKey
      } satisfies ProbableWaffleSelectionData
    });
  }

  private tryToggleSelectedGate(objectId: ActorId): boolean {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    const gate = actorIndex?.getActorById(objectId);
    if (!gate || !getActorComponent(gate, GateComponent)) return false;

    const currentPlayer = getCurrentPlayerNumber(this.scene);
    if (!currentPlayer) return false;
    const currentSelection = getPlayer(this.scene)?.getSelection() ?? [];
    if (currentSelection.length !== 1 || currentSelection[0] !== objectId) return false;
    if (getActorComponent(gate, OwnerComponent)?.getOwner() !== currentPlayer) return false;
    const constructionSite = getActorComponent(gate, ConstructionSiteComponent);
    if (constructionSite && !constructionSite.isFinished) return false;

    return dispatchGateControlCommand(this.scene, [gate], currentPlayer, "toggle");
  }

  private destroy() {
    this.scene.input.off(Phaser.Input.Events.POINTER_UP);
    this.hudScene.events.off(MULTI_SELECTING);
  }
}
