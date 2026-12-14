import Phaser from "phaser";
import { GameObjects, Input } from "phaser";
import { isFullscreenTopEdgeExit } from "./fullscreen-edge-guard";
import { GameEventEmitter as EventEmitter } from "@fuzzy-waddle/platform-game-host";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { spellDefinitions } from "../../entity/components/combat/spell-definitions";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import GameProbableWaffleScene from "../../world/scenes/GameProbableWaffleScene";
import { SpellCastingSystem } from "../../entity/systems/spell-casting.system";
import { getActorSystem } from "../../data/actor-system";
import { SelectableComponent } from "../../entity/components/selectable-component";
import { getActorComponent } from "../../data/actor-component";
import { SpellComponent } from "../../entity/components/combat/components/spell-component";
import { HealthComponent } from "../../entity/components/combat/components/health-component";
import { IsoHelper } from "../../world/tilemap/iso-helper";
import { DistanceHelper } from "../../library/distance-helper";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { getCurrentPlayerNumber } from "../../data/scene-data";
import { OwnerComponent } from "../../entity/components/owner-component";
import { Subscription } from "rxjs";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { CommandBusService } from "../../world/services/multiplayer/command-bus.service";
import { NavigationService } from "../../world/services/navigation.service";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { getGameObjectCurrentTile, getGameObjectRenderedTransform } from "../../data/game-object-helper";

export class SpellCursor {
  private aoeCircle?: GameObjects.Graphics;
  private rangeCircle?: GameObjects.Graphics;
  private spellType?: SpellType;
  private selectedCasters: Phaser.GameObjects.GameObject[] = [];
  private escKey?: Phaser.Input.Keyboard.Key;
  private externalModalOpen: boolean = false;
  private externalModalSubscription?: Subscription;

  startCastingSpell = new EventEmitter<SpellType>();
  stopCastingSpell = new EventEmitter<void>();
  spellCast = new EventEmitter<{ spellType: SpellType; tileXYZ: Vector3Simple }>();

  constructor(private scene: GameProbableWaffleScene) {
    this.startCastingSpell.subscribe((type) => this.activate(type));
    this.stopCastingSpell.subscribe(() => this.deactivate());
    this.scene.input.on(Input.Events.POINTER_MOVE, this.handlePointerMove, this);
    this.scene.input.on(Input.Events.POINTER_DOWN, this.handlePointerDown, this);
    this.scene.input.on(Input.Events.GAME_OUT, this.handleGameOut, this);
    this.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.refreshAdvancedPreview, this);
    scene.onShutdown.subscribe(() => this.destroy());
    this.subscribeToCancelAction();
    this.subscribeToExternalModalEvents();
  }

  private subscribeToExternalModalEvents(): void {
    // Listen to chat modal state changes
    this.externalModalSubscription = this.scene.communicator.allScenes.subscribe((event) => {
      if (event.name === "external-modal-opened") {
        this.externalModalOpen = true;
        this.deactivate();
      } else if (event.name === "external-modal-closed") {
        this.externalModalOpen = false;
      }
    });
  }

  private subscribeToCancelAction(): void {
    this.escKey = this.scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.escKey?.on("down", this.deactivate, this);
  }

  get isCasting(): boolean {
    return this.spellType !== undefined;
  }

  activate(spellType: SpellType): void {
    if (this.externalModalOpen) return;
    if (this.spellType) {
      this.deactivate();
    }

    const spellData = spellDefinitions[spellType];
    if (!spellData) return;

    this.spellType = spellType;

    // Find selected casters that have this spell
    this.selectedCasters = this.findSelectedCastersWithSpell(spellType);
    if (this.selectedCasters.length === 0) {
      this.deactivate();
      return;
    }

    // Create AOE circle visualization
    this.aoeCircle = this.scene.add.graphics().setDepth(1000).setVisible(false);

    // Create range circle (optional - shows max range)
    const { targeting } = spellData;
    if (targeting.mode !== "self" && targeting.mode !== "line") {
      const range = targeting.mode === "teleport" ? targeting.range / Math.SQRT2 : targeting.range;
      this.createRangeCircle(range, spellData.tintColor ?? 0x6666ff);
    }

    // Sync reticle immediately so hotkey activation displays targeting feedback before the mouse moves
    const activePointer = this.scene.input?.activePointer;
    if (activePointer && this.scene.cameras?.main) {
      this.handlePointerMove(activePointer);
    }
  }

  private handleGameOut(): void {
    if (isFullscreenTopEdgeExit(this.scene.input)) return;
    this.deactivate();
  }

  deactivate(): void {
    this.spellType = undefined;
    this.selectedCasters = [];

    if (this.aoeCircle) {
      this.aoeCircle.destroy();
      this.aoeCircle = undefined;
    }

    if (this.rangeCircle) {
      this.rangeCircle.destroy();
      this.rangeCircle = undefined;
    }
  }

  private findSelectedCastersWithSpell(spellType: SpellType): Phaser.GameObjects.GameObject[] {
    const casters: Phaser.GameObjects.GameObject[] = [];

    for (const gameObject of this.scene.children.list) {
      const selectableComponent = getActorComponent(gameObject, SelectableComponent);
      if (!selectableComponent?.getSelected()) continue;

      const spellComponent = getActorComponent(gameObject, SpellComponent);
      if (!spellComponent) continue;

      if (spellComponent.availableSpells.includes(spellType)) {
        casters.push(gameObject);
      }
    }

    return casters;
  }

  private createRangeCircle(rangeTiles: number, color: number): void {
    // Range circle shows the maximum range from caster
    this.rangeCircle = this.scene.add.graphics();
    const rangePixels = rangeTiles * TilemapComponent.tileWidth;

    // Use ellipse for isometric perspective - thin line
    // Phaser's strokeEllipse uses width/height (diameter), not radius
    const ellipseWidth = rangePixels * 2;
    const ellipseHeight = rangePixels * 2 * 0.5; // Compressed for isometric

    this.rangeCircle.lineStyle(2, color, 0.4);
    this.rangeCircle.strokeEllipse(0, 0, ellipseWidth, ellipseHeight);

    this.rangeCircle.setDepth(999); // Below AOE circle
    this.rangeCircle.setVisible(false);
  }

  private refreshAdvancedPreview(): void {
    if (!this.spellType) return;
    const { mode } = spellDefinitions[this.spellType].targeting;
    if (mode === "line" || mode === "teleport") {
      this.handlePointerMove(this.scene.input.activePointer);
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.spellType || !this.aoeCircle || this.externalModalOpen) return;

    const worldPosition = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const clickedTileXY = IsoHelper.isometricWorldToTileXY(this.scene, worldPosition.x, worldPosition.y, false);
    if (!clickedTileXY) return;
    const clickedTileXYZ = {
      ...clickedTileXY,
      z: 0
    } satisfies Vector3Simple;

    const spellData = spellDefinitions[this.spellType];
    const casters = this.findReadyCasters(clickedTileXYZ, this.spellType);
    const validCasters = casters.filter(({ valid }) => valid);
    const nearestCaster = validCasters[0] ?? casters[0];
    const { targeting } = spellData;
    const tileCenter = spellData.spawnPrefab
      ? IsoHelper.isometricTileToWorldXY(this.scene, clickedTileXYZ.x, clickedTileXYZ.y)
      : getSceneService(this.scene, NavigationService)?.getTileWorldCenter(clickedTileXYZ);
    const center =
      targeting.mode === "self" && nearestCaster
        ? getGameObjectRenderedTransform(nearestCaster.actor)
        : (tileCenter ?? worldPosition);
    if (!center) return;
    this.aoeCircle.setPosition(0, 0).setVisible(true).clear();

    if (this.rangeCircle) {
      const position = nearestCaster && getGameObjectRenderedTransform(nearestCaster.actor);
      if (position) this.rangeCircle.setPosition(position.x, position.y);
      this.rangeCircle.setVisible(!!position);
    }

    const color = validCasters.length ? (spellData.tintColor ?? 0x6666ff) : 0xff0000;
    this.aoeCircle.fillStyle(color, 0.2).lineStyle(2, color, 0.6);
    if (targeting.mode === "line") {
      const previewCasters = validCasters.length ? validCasters : casters.slice(0, 1);
      for (const { system } of previewCasters) {
        const line = system.getLinePreview(this.spellType, clickedTileXYZ);
        if (!line) continue;
        const points = line.corners.map(({ x, y }) => new Phaser.Math.Vector2(x, y));
        this.aoeCircle.fillPoints(points, true);
        this.aoeCircle.strokePoints(points, true);
      }
      return;
    }

    const tileWidth = TilemapComponent.tileWidth;
    const diameter = targeting.mode === "circle" ? targeting.radius * tileWidth * 2 : tileWidth;
    const height = targeting.mode === "circle" ? diameter : diameter / 2;
    this.aoeCircle.fillEllipse(center.x, center.y, diameter, height);
    this.aoeCircle.strokeEllipse(center.x, center.y, diameter, height);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.spellType || this.externalModalOpen || pointer.button !== 0) return;

    // convert pointerXY to worldXY including camera zoom
    const worldPosition = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const clickedTileXY = IsoHelper.isometricWorldToTileXY(this.scene, worldPosition.x, worldPosition.y, false);
    if (!clickedTileXY) return;

    const clickedTileXYZ = {
      ...clickedTileXY,
      z: 0
    } satisfies Vector3Simple;

    const spellType = this.spellType;
    const spellData = spellDefinitions[spellType];
    const casters = this.findReadyCasters(clickedTileXYZ, spellType).filter(({ valid }) => valid);
    if (casters.length === 0) return;

    // A summon or blink claims a single destination. Other spells keep multi-caster casting.
    const commandBus = getSceneService(this.scene, CommandBusService);
    const playerNumber = getCurrentPlayerNumber(this.scene);
    if (!commandBus || playerNumber === undefined) return;
    let castSuccess = false;
    const singleCaster = spellData.spawnPrefab || spellData.targeting.mode === "teleport";
    for (const { actorId, targetObjectId, tile } of singleCaster ? casters.slice(0, 1) : casters) {
      const receipt = commandBus.dispatch({
        type: "CAST_SPELL",
        playerNumber,
        actorIds: [actorId],
        spellType,
        ...(targetObjectId ? { targetObjectId } : {}),
        tileVec3: tile
      });
      if (receipt.status === "dispatched") castSuccess = true;
    }

    if (castSuccess) {
      this.spellCast.emit({ spellType, tileXYZ: clickedTileXYZ });
    }

    // Deactivate cursor after cast (or keep active with shift key)
    const shiftKey = this.scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    if (!shiftKey?.isDown) {
      this.deactivate();
    } else {
      this.handlePointerMove(pointer);
    }
  }

  private getTargetObjectId(tile: Vector3Simple, spellType: SpellType, system: SpellCastingSystem): string | undefined {
    if (spellDefinitions[spellType].targeting.mode !== "unit") return undefined;
    return getSceneService(this.scene, ActorIndexSystem)
      ?.getActorsAtTile(tile)
      .map((actor) => getActorComponent(actor, IdComponent)?.id)
      .filter((id): id is string => !!id)
      .sort((left, right) => left.localeCompare(right))
      .find((id) => system.isValidTarget(spellType, tile, id));
  }

  /** Rechecks readiness for the preview and click, including when Shift keeps targeting open. */
  private findReadyCasters(tileXYZ: Vector3Simple, spellType: SpellType) {
    const playerNumber = getCurrentPlayerNumber(this.scene);
    if (playerNumber === undefined) return [];

    return this.selectedCasters
      .flatMap((actor) => {
        if (!actor.active || getActorComponent(actor, OwnerComponent)?.getOwner() !== playerNumber) return [];
        if (getActorComponent(actor, HealthComponent)?.alive === false) return [];
        const actorId = getActorComponent(actor, IdComponent)?.id;
        const system = getActorSystem(actor, SpellCastingSystem);
        if (!actorId || !system?.canCastSpell(spellType)) return [];
        const distance = DistanceHelper.getTileDistanceBetweenGameObjectAndTile(actor, tileXYZ);
        if (distance === null) return [];
        const selfTile =
          spellDefinitions[spellType].targeting.mode === "self" ? getGameObjectCurrentTile(actor) : undefined;
        const tile = selfTile ? { ...selfTile, z: 0 } : tileXYZ;
        const targetObjectId = this.getTargetObjectId(tile, spellType, system);
        const valid = system.isValidTarget(spellType, tile, targetObjectId);
        return [{ actor, actorId, system, distance, tile, targetObjectId, valid }];
      })
      .sort((left, right) => left.distance - right.distance || left.actorId.localeCompare(right.actorId));
  }

  private destroy(): void {
    this.deactivate();
    this.scene.input.off(Input.Events.POINTER_MOVE, this.handlePointerMove, this);
    this.scene.input.off(Input.Events.POINTER_DOWN, this.handlePointerDown, this);
    this.scene.input.off(Input.Events.GAME_OUT, this.handleGameOut, this);
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.refreshAdvancedPreview, this);
    this.escKey?.destroy();
    this.externalModalSubscription?.unsubscribe();
  }
}
