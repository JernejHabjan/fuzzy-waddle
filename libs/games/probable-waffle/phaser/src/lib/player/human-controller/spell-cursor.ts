import Phaser from "phaser";
import { GameObjects, Input } from "phaser";
import { isFullscreenTopEdgeExit } from "./fullscreen-edge-guard";
import { GameEventEmitter as EventEmitter } from "@fuzzy-waddle/platform-game-host";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import type { SpellData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-data";
import { spellDefinitions } from "../../entity/components/combat/spell-definitions";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import GameProbableWaffleScene from "../../world/scenes/GameProbableWaffleScene";
import type { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { SpellCastingSystem } from "../../entity/systems/spell-casting.system";
import { getActorSystem } from "../../data/actor-system";
import { SelectableComponent } from "../../entity/components/selectable-component";
import { getActorComponent } from "../../data/actor-component";
import { SpellComponent } from "../../entity/components/combat/components/spell-component";
import { HealthComponent } from "../../entity/components/combat/components/health-component";
import { IsoHelper } from "../../world/tilemap/iso-helper";
import { DistanceHelper } from "../../library/distance-helper";
import { getSceneComponent, getSceneService } from "../../world/services/scene-component-helpers";
import { getCurrentPlayerNumber } from "../../data/scene-data";
import { OwnerComponent } from "../../entity/components/owner-component";
import { Subscription } from "rxjs";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { CommandBusService } from "../../world/services/multiplayer/command-bus.service";
import { NavigationService } from "../../world/services/navigation.service";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import {
  getGameObjectCurrentTile,
  getGameObjectRenderedTransform,
  getSelectableGameObject
} from "../../data/game-object-helper";
import { CursorHandler, CursorType } from "./cursor.handler";
import { DamageType } from "@fuzzy-waddle/probable-waffle-protocol";

export class SpellCursor {
  private aoeCircle?: GameObjects.Graphics;
  private rangeCircle?: GameObjects.Graphics;
  private spellType?: SpellType;
  private selectedCasters: Phaser.GameObjects.GameObject[] = [];
  private escKey?: Phaser.Input.Keyboard.Key;
  private externalModalOpen: boolean = false;
  private externalModalSubscription?: Subscription;
  private consumedPointerIds?: Set<number>;

  startCastingSpell = new EventEmitter<SpellType>();
  stopCastingSpell = new EventEmitter<void>();
  spellCast = new EventEmitter<{ spellType: SpellType; tileXYZ: Vector3Simple }>();

  constructor(
    private scene: GameProbableWaffleScene,
    private hudScene?: ProbableWaffleScene
  ) {
    this.consumedPointerIds = new Set();
    this.startCastingSpell.subscribe((type) => this.activate(type));
    this.stopCastingSpell.subscribe(() => this.deactivate());
    this.scene.input.on(Input.Events.POINTER_MOVE, this.handlePointerMove, this);
    this.scene.input.on(Input.Events.POINTER_DOWN, this.handlePointerDown, this);
    this.scene.input.on(Input.Events.POINTER_UP, this.handlePointerUp, this);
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

  isPointerConsumed(pointer: Phaser.Input.Pointer): boolean {
    return this.consumedPointerIds?.has(pointer.id) ?? false;
  }

  private consumePointer(pointer: Phaser.Input.Pointer): void {
    if (pointer.id === undefined) return;
    (this.consumedPointerIds ??= new Set()).add(pointer.id);
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.consumedPointerIds?.has(pointer.id)) return;
    setTimeout(() => this.consumedPointerIds?.delete(pointer.id));
  }

  private setCursor(cursorType: CursorType): void {
    if (!this.hudScene) return;
    getSceneComponent(this.hudScene, CursorHandler)?.setCursor(cursorType);
  }

  private getSpellCursorType(spellData: SpellData, valid: boolean): CursorType {
    if (!valid) return CursorType.CannotTarget;
    if (spellData.instantHeal || spellData.hotHeal) return CursorType.PotionGreen;
    if (spellData.type === SpellType.DigTunnel) return CursorType.Possible;
    if (spellData.targeting.mode === "teleport") return CursorType.MagicUseBlue;
    if (spellData.spawnPrefab) return CursorType.MagicUseGreen;
    if (spellData.damageType === DamageType.Fire) return CursorType.MagicUseRed;
    if (spellData.damageType === DamageType.Frost) return CursorType.MagicUseBlue;
    return CursorType.MagicUseViolet;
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

    // Self-centered spells (e.g. Stomp) execute immediately at each ready caster's location.
    const { targeting } = spellData;
    if (targeting.mode === "self") {
      this.castSelfImmediately(spellType);
      this.deactivate();
      return;
    }

    // Create AOE preview graphics (unit-targeted spells rely on cursor feedback instead of a ground ellipse)
    this.aoeCircle = this.scene.add.graphics().setDepth(1000).setVisible(false);

    // Create range ellipse for ranged spells (line and cone show their own reach from the caster)
    if (targeting.mode !== "line" && targeting.mode !== "cone") {
      const range = targeting.mode === "teleport" ? targeting.range / Math.SQRT2 : targeting.range;
      this.createRangeCircle(range, spellData.tintColor ?? 0x6666ff);
    }

    // Sync reticle and cursor immediately so hotkey activation displays targeting feedback before the mouse moves
    const activePointer = this.scene.input?.activePointer;
    if (activePointer && this.scene.cameras?.main) {
      this.handlePointerMove(activePointer);
    }
  }

  private castSelfImmediately(spellType: SpellType): void {
    const commandBus = getSceneService(this.scene, CommandBusService);
    const playerNumber = getCurrentPlayerNumber(this.scene);
    if (!commandBus || playerNumber === undefined) return;

    let firstTile: Vector3Simple | undefined;
    let castSuccess = false;
    for (const actor of this.selectedCasters) {
      if (!actor.active || getActorComponent(actor, OwnerComponent)?.getOwner() !== playerNumber) continue;
      if (getActorComponent(actor, HealthComponent)?.alive === false) continue;
      const actorId = getActorComponent(actor, IdComponent)?.id;
      const system = getActorSystem(actor, SpellCastingSystem);
      const currentTile = getGameObjectCurrentTile(actor);
      if (!actorId || !currentTile || !system?.canCastSpell(spellType)) continue;
      const tile = { ...currentTile, z: 0 } satisfies Vector3Simple;
      if (!system.isValidTarget(spellType, tile)) continue;
      const receipt = commandBus.dispatch({
        type: "CAST_SPELL",
        playerNumber,
        actorIds: [actorId],
        spellType,
        tileVec3: tile
      });
      if (receipt.status === "dispatched") {
        castSuccess = true;
        firstTile ??= tile;
      }
    }

    if (castSuccess && firstTile) {
      this.spellCast.emit({ spellType, tileXYZ: firstTile });
    }
  }

  private handleGameOut(): void {
    if (isFullscreenTopEdgeExit(this.scene.input)) return;
    this.deactivate();
  }

  deactivate(): void {
    const wasCasting = this.spellType !== undefined;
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

    if (wasCasting) {
      this.setCursor(CursorType.Default);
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
    const ellipseHeight = ellipseWidth * 0.5;

    this.rangeCircle.lineStyle(2, color, 0.4);
    this.rangeCircle.strokeEllipse(0, 0, ellipseWidth, ellipseHeight);

    this.rangeCircle.setDepth(999); // Below AOE circle
    this.rangeCircle.setVisible(false);
  }

  private refreshAdvancedPreview(): void {
    if (!this.spellType) return;
    const { mode } = spellDefinitions[this.spellType].targeting;
    if (mode === "line" || mode === "cone" || mode === "teleport") {
      this.handlePointerMove(this.scene.input.activePointer);
    }
  }

  private handlePointerMove(
    pointer: Phaser.Input.Pointer,
    gameObjectsUnderCursor?: Phaser.GameObjects.GameObject[]
  ): void {
    if (!this.spellType || !this.aoeCircle || this.externalModalOpen) return;

    const worldPosition = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const clickedTileXY = IsoHelper.isometricWorldToTileXY(this.scene, worldPosition.x, worldPosition.y, false);
    if (!clickedTileXY) return;
    const clickedTileXYZ = {
      ...clickedTileXY,
      z: 0
    } satisfies Vector3Simple;

    const spellData = spellDefinitions[this.spellType];
    const hoveredObjects = gameObjectsUnderCursor ?? this.scene.input?.hitTestPointer?.(pointer);
    const casters = this.findReadyCasters(clickedTileXYZ, this.spellType, hoveredObjects);
    const validCasters = casters.filter(({ valid }) => valid);
    const nearestCaster = validCasters[0] ?? casters[0];
    const { targeting } = spellData;

    if (this.rangeCircle) {
      const rangeOwner = nearestCaster?.actor ?? this.selectedCasters[0];
      const position = rangeOwner && getGameObjectRenderedTransform(rangeOwner);
      if (position) this.rangeCircle.setPosition(position.x, position.y);
      this.rangeCircle.setVisible(!!position);
    }

    this.setCursor(this.getSpellCursorType(spellData, validCasters.length > 0));

    // Unit-targeted spells (e.g. Healing Light) use cursor feedback without a ground ellipse.
    if (targeting.mode === "unit") {
      this.aoeCircle.clear().setVisible(false);
      return;
    }

    const tileCenter = spellData.spawnPrefab
      ? IsoHelper.isometricTileToWorldXY(this.scene, clickedTileXYZ.x, clickedTileXYZ.y)
      : getSceneService(this.scene, NavigationService)?.getTileWorldCenter(clickedTileXYZ);
    const center =
      targeting.mode === "self" && nearestCaster
        ? getGameObjectRenderedTransform(nearestCaster.actor)
        : (tileCenter ?? worldPosition);
    if (!center) return;
    this.aoeCircle.setPosition(0, 0).setVisible(true).clear();

    const color = validCasters.length ? (spellData.tintColor ?? 0x6666ff) : 0xff0000;
    this.aoeCircle.fillStyle(color, 0.2).lineStyle(2, color, 0.6);

    if (targeting.mode === "line") {
      const previewCasters = validCasters.length ? validCasters : casters.slice(0, 1);
      for (const { system, tile } of previewCasters) {
        const line = system.getLinePreview(this.spellType, tile);
        if (!line) continue;
        const points = line.corners.map(({ x, y }) => new Phaser.Math.Vector2(x, y));
        this.aoeCircle.fillPoints(points, true);
        this.aoeCircle.strokePoints(points, true);
      }
      return;
    }

    if (targeting.mode === "cone") {
      const previewCasters = validCasters.length ? validCasters : casters.slice(0, 1);
      for (const { system, tile } of previewCasters) {
        const cone = system.getConePreview(this.spellType, tile);
        if (!cone) continue;
        const points = cone.polygon.map(({ x, y }) => new Phaser.Math.Vector2(x, y));
        this.aoeCircle.fillPoints(points, true);
        this.aoeCircle.strokePoints(points, true);
      }
      return;
    }

    const tileWidth = TilemapComponent.tileWidth;
    const diameter = targeting.mode === "circle" ? targeting.radius * tileWidth * 2 : tileWidth;
    const height = diameter * 0.5;
    this.aoeCircle.fillEllipse(center.x, center.y, diameter, height);
    this.aoeCircle.strokeEllipse(center.x, center.y, diameter, height);
  }

  private handlePointerDown(
    pointer: Phaser.Input.Pointer,
    gameObjectsUnderCursor?: Phaser.GameObjects.GameObject[]
  ): void {
    if (!this.spellType || this.externalModalOpen) return;
    if (this.hudScene?.input?.hitTestPointer?.(pointer)?.length) return;

    if (pointer.button === 2) {
      this.consumePointer(pointer);
      this.deactivate();
      return;
    }
    if (pointer.button !== 0) return;

    // Consume left-click so selection handlers do not select the target actor on pointer up.
    this.consumePointer(pointer);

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
    const hoveredObjects = gameObjectsUnderCursor ?? this.scene.input?.hitTestPointer?.(pointer);
    const casters = this.findReadyCasters(clickedTileXYZ, spellType, hoveredObjects).filter(({ valid }) => valid);
    if (casters.length === 0) return;

    // Summons, blinks and trap scans use one caster per target click.
    const commandBus = getSceneService(this.scene, CommandBusService);
    const playerNumber = getCurrentPlayerNumber(this.scene);
    if (!commandBus || playerNumber === undefined) return;
    let castSuccess = false;
    const singleCaster = spellData.spawnPrefab || spellData.targeting.mode === "teleport" || spellData.revealTrapsForMs;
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
      this.handlePointerMove(pointer, hoveredObjects);
    }
  }

  private resolveUnitTarget(
    tile: Vector3Simple,
    spellType: SpellType,
    system: SpellCastingSystem,
    gameObjectsUnderCursor?: Phaser.GameObjects.GameObject[]
  ): { targetObjectId?: string; tile: Vector3Simple } {
    if (spellDefinitions[spellType].targeting.mode !== "unit") {
      return { tile };
    }

    // Prefer the actor directly under the pointer (so clicking a unit's sprite or self works reliably).
    if (gameObjectsUnderCursor?.length) {
      for (const raw of gameObjectsUnderCursor) {
        const selectable = getSelectableGameObject(raw);
        if (!selectable) continue;
        const id = getActorComponent(selectable, IdComponent)?.id;
        const actorTile = getGameObjectCurrentTile(selectable);
        if (!id || !actorTile) continue;
        const targetTile = { ...actorTile, z: 0 } satisfies Vector3Simple;
        if (system.isValidTarget(spellType, targetTile, id)) {
          return { targetObjectId: id, tile: targetTile };
        }
      }
    }

    const fallbackId = getSceneService(this.scene, ActorIndexSystem)
      ?.getActorsAtTile(tile)
      .map((actor) => getActorComponent(actor, IdComponent)?.id)
      .filter((id): id is string => !!id)
      .sort((left, right) => left.localeCompare(right))
      .find((id) => system.isValidTarget(spellType, tile, id));
    return { targetObjectId: fallbackId, tile };
  }

  /** Clamps directional (line/cone) aim tiles to the spell's length so pointing past range stays valid. */
  private clampDirectionalTile(
    actor: Phaser.GameObjects.GameObject,
    tileXYZ: Vector3Simple,
    spellType: SpellType
  ): Vector3Simple {
    const { targeting } = spellDefinitions[spellType];
    if (targeting.mode !== "line" && targeting.mode !== "cone") return tileXYZ;
    const origin = getGameObjectCurrentTile(actor);
    if (!origin) return tileXYZ;
    const dx = tileXYZ.x - origin.x;
    const dy = tileXYZ.y - origin.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= targeting.length || dist === 0) return tileXYZ;
    const scale = (targeting.length - 0.5) / dist;
    const clampedX = origin.x + Math.round(dx * scale);
    const clampedY = origin.y + Math.round(dy * scale);
    if (clampedX === origin.x && clampedY === origin.y) {
      return {
        x: origin.x + Math.sign(dx),
        y: origin.y + Math.sign(dy),
        z: 0
      };
    }
    return { x: clampedX, y: clampedY, z: 0 };
  }

  /** Rechecks readiness for the preview and click, including when Shift keeps targeting open. */
  private findReadyCasters(
    tileXYZ: Vector3Simple,
    spellType: SpellType,
    gameObjectsUnderCursor?: Phaser.GameObjects.GameObject[]
  ) {
    const playerNumber = getCurrentPlayerNumber(this.scene);
    if (playerNumber === undefined) return [];

    return this.selectedCasters
      .flatMap((actor) => {
        if (!actor.active || getActorComponent(actor, OwnerComponent)?.getOwner() !== playerNumber) return [];
        if (getActorComponent(actor, HealthComponent)?.alive === false) return [];
        const actorId = getActorComponent(actor, IdComponent)?.id;
        const system = getActorSystem(actor, SpellCastingSystem);
        if (!actorId || !system?.canCastSpell(spellType)) return [];
        const selfTile =
          spellDefinitions[spellType].targeting.mode === "self" ? getGameObjectCurrentTile(actor) : undefined;
        const baseTile = selfTile ? { ...selfTile, z: 0 } : this.clampDirectionalTile(actor, tileXYZ, spellType);
        const { targetObjectId, tile } = this.resolveUnitTarget(baseTile, spellType, system, gameObjectsUnderCursor);
        const distance = DistanceHelper.getTileDistanceBetweenGameObjectAndTile(actor, tile);
        if (distance === null) return [];
        const valid = system.isValidTarget(spellType, tile, targetObjectId);
        return [{ actor, actorId, system, distance, tile, targetObjectId, valid }];
      })
      .sort((left, right) => left.distance - right.distance || left.actorId.localeCompare(right.actorId));
  }

  private destroy(): void {
    this.deactivate();
    this.scene.input.off(Input.Events.POINTER_MOVE, this.handlePointerMove, this);
    this.scene.input.off(Input.Events.POINTER_DOWN, this.handlePointerDown, this);
    this.scene.input.off(Input.Events.POINTER_UP, this.handlePointerUp, this);
    this.scene.input.off(Input.Events.GAME_OUT, this.handleGameOut, this);
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.refreshAdvancedPreview, this);
    this.escKey?.destroy();
    this.externalModalSubscription?.unsubscribe();
  }
}
