import Phaser from "phaser";
import { type Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { GameSetupHelpers, getMapMaxPlayers, ProbableWafflePlayerType } from "@fuzzy-waddle/probable-waffle-protocol";
import { getCurrentPlayerNumber, getPlayers } from "../../data/scene-data";
import { IsoHelper } from "../../world/tilemap/iso-helper";
import { getSceneComponent, getSceneService } from "../../world/services/scene-component-helpers";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import { AudioService } from "../../world/services/audio.service";
import { AudioSprites } from "../../sfx/audio-sprites";
import { UiFeedbackSfx } from "../../hud/UiFeedbackSfx";
import { CursorHandler, CursorType } from "./cursor.handler";
import type HudProbableWaffle from "../../world/scenes/hud-scenes/HudProbableWaffle";
import type { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import type { Subscription } from "rxjs";

/**
 * Owns the non-deterministic minimap-signal interaction. It intentionally uses
 * the ordinary communicator instead of lockstep commands so a ping cannot
 * affect simulation, saves, or replays.
 */
export class MinimapSignalController {
  private static readonly LOCAL_COOLDOWN_MS = 2_000;
  private static readonly FALLBACK_SIGNAL_COLOR = 0xffd166;
  private armed = false;
  private readonly consumedPointerIds = new Set<number>();
  private readonly activeWorldGraphics = new Set<Phaser.GameObjects.Graphics>();
  private readonly activeWorldTweens = new Set<Phaser.Tweens.Tween>();
  private cooldownRefreshTimer?: Phaser.Time.TimerEvent;
  private nextSignalAt = 0;
  private signalSubscription?: Subscription;
  private modalSubscription?: Subscription;
  private externalModalOpen = false;

  constructor(
    private readonly scene: ProbableWaffleScene,
    private readonly hud: HudProbableWaffle
  ) {
    this.scene.input.on(Phaser.Input.Events.POINTER_UP, this.handleWorldPointerUp, this);
    this.hud.input.keyboard?.on("keydown-G", this.handleSignalShortcut, this);
    this.hud.input.keyboard?.on("keydown-ESC", this.cancel, this);
    this.scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.handleRightClickCancel, this);
    this.signalSubscription = this.scene.communicator.minimapSignal?.on.subscribe((signal) =>
      this.renderSignal(signal.tile, signal.playerNumber)
    );
    this.modalSubscription = this.scene.communicator.allScenes.subscribe((event) => {
      if (event.name === "external-modal-opened") {
        this.externalModalOpen = true;
        if (this.armed) this.cancel();
      } else if (event.name === "external-modal-closed") {
        this.externalModalOpen = false;
      }
    });
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  isArmed(): boolean {
    return this.armed;
  }

  /** True while the local player is eligible to send signals in this match (ignoring transient cooldown). */
  isAvailable(): boolean {
    if (this.scene.isSpectator || this.scene.baseGameData.gameInstance.gameInstanceMetadata.isReplay()) return false;
    if (this.externalModalOpen) return false;
    if (!this.scene.communicator.activeSocket || !this.scene.communicator.minimapSignal) return false;
    const currentPlayerNumber = getCurrentPlayerNumber(this.scene);
    if (currentPlayerNumber === undefined) return false;
    const currentPlayer = this.scene.baseGameData.gameInstance.getPlayerByNumber(currentPlayerNumber);
    const currentDefinition = currentPlayer?.playerController.data.playerDefinition;
    if (currentDefinition?.playerType !== ProbableWafflePlayerType.Human) return false;
    if (currentPlayer?.playerController.data.leftOrKilled) return false;
    const currentTeam = currentDefinition.team ?? currentPlayerNumber;
    return getPlayers(this.scene).some((player) => {
      const definition = player.playerController.data.playerDefinition;
      return (
        player.playerNumber !== currentPlayerNumber &&
        definition?.playerType === ProbableWafflePlayerType.Human &&
        !player.playerController.data.leftOrKilled &&
        (definition?.team ?? player.playerNumber) === currentTeam
      );
    });
  }

  isOnCooldown(): boolean {
    return Date.now() < this.nextSignalAt;
  }

  canSignal(): boolean {
    return this.isAvailable() && !this.isOnCooldown();
  }

  toggle(): void {
    if (this.armed) {
      this.cancel();
      return;
    }
    this.arm();
  }

  arm(): void {
    if (!this.canSignal()) return;
    this.armed = true;
    this.setCursor(CursorType.TargetMoveB);
    this.hud.refreshMinimapSignalButton();
  }

  cancel(): void {
    if (!this.armed) return;
    this.armed = false;
    this.setCursor(CursorType.Default);
    this.hud.refreshMinimapSignalButton();
  }

  /** Cancels armed targeting from a pointer event and consumes that pointer through POINTER_UP. */
  cancelFromPointer(pointer: Phaser.Input.Pointer): void {
    if (!this.armed) return;
    this.consumedPointerIds.add(pointer.id);
    this.cancel();
  }

  /** Called by Minimap before its camera/order behavior handles a left click. */
  trySignalMinimapTile(tile: Vector2Simple, pointer: Phaser.Input.Pointer): boolean {
    const altSignal = pointer.leftButtonDown() && pointer.event.altKey && this.isAvailable();
    if (!this.armed && !altSignal) return false;
    if (!pointer.leftButtonDown()) return false;
    this.consumedPointerIds.add(pointer.id);
    if (this.isTileWithinMap(tile)) {
      this.sendSignal(tile);
    }
    // Targeting input is consumed even during the mirrored cooldown so it
    // cannot unexpectedly turn into a camera movement or unit order.
    return true;
  }

  isPointerConsumed(pointer: Phaser.Input.Pointer): boolean {
    return this.consumedPointerIds.has(pointer.id);
  }

  private consumePointerForCurrentEvent(pointerId: number): void {
    this.consumedPointerIds.add(pointerId);
    setTimeout(() => this.consumedPointerIds.delete(pointerId));
  }

  private setCursor(cursorType: CursorType): void {
    getSceneComponent(this.hud, CursorHandler)?.setCursor(cursorType);
  }

  private handleSignalShortcut(event: KeyboardEvent): void {
    if (!event.altKey || !this.isAvailable()) return;
    event.preventDefault();
    this.toggle();
  }

  private handleRightClickCancel(pointer: Phaser.Input.Pointer): void {
    if (this.armed && pointer.rightButtonDown()) this.cancelFromPointer(pointer);
  }

  private handleWorldPointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.isPointerConsumed(pointer)) {
      setTimeout(() => this.consumedPointerIds.delete(pointer.id));
      return;
    }
    const altSignal = pointer.leftButtonReleased() && pointer.event.altKey && this.isAvailable();
    if ((!this.armed && !altSignal) || !pointer.leftButtonReleased()) return;
    if (this.hud.input.hitTestPointer(pointer).length > 0) return;

    this.consumePointerForCurrentEvent(pointer.id);
    const worldPosition = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const clickedTile = IsoHelper.isometricWorldToTileXY(this.scene, worldPosition.x, worldPosition.y, false);
    const tile = { x: Math.floor(clickedTile.x), y: Math.floor(clickedTile.y) };
    if (!this.isTileWithinMap(tile)) return;
    this.sendSignal(tile);
  }

  private isTileWithinMap(tile: Vector2Simple): boolean {
    const tilemap = getSceneComponent(this.scene, TilemapComponent)?.tilemap;
    if (!tilemap) return false;
    return (
      Number.isInteger(tile.x) &&
      Number.isInteger(tile.y) &&
      tile.x >= 0 &&
      tile.y >= 0 &&
      tile.x < tilemap.width &&
      tile.y < tilemap.height
    );
  }

  private sendSignal(tile: Vector2Simple): boolean {
    if (!this.canSignal()) return false;
    const currentPlayerNumber = getCurrentPlayerNumber(this.scene);
    if (currentPlayerNumber === undefined) return false;

    const wasArmed = this.armed;
    this.nextSignalAt = Date.now() + MinimapSignalController.LOCAL_COOLDOWN_MS;
    this.armed = false;
    if (wasArmed) this.setCursor(CursorType.Default);
    this.scene.communicator.minimapSignal!.sendToServer({
      gameInstanceId: this.scene.gameInstanceId,
      emitterUserId: null,
      playerNumber: currentPlayerNumber,
      tile
    });
    this.renderSignal(tile, currentPlayerNumber);
    this.hud.refreshMinimapSignalButton();
    this.cooldownRefreshTimer?.remove(false);
    this.cooldownRefreshTimer = this.hud.time.delayedCall(MinimapSignalController.LOCAL_COOLDOWN_MS, () => {
      this.cooldownRefreshTimer = undefined;
      this.hud.refreshMinimapSignalButton();
    });
    return true;
  }

  private resolvePlayerColor(playerNumber: number): number {
    const mapInfo = this.scene.mapInfo?.mapInfo;
    if (!mapInfo) return MinimapSignalController.FALLBACK_SIGNAL_COLOR;
    const totalPlayers = getMapMaxPlayers(mapInfo);
    const { hue, saturation, lightness } = GameSetupHelpers.getHslColorForPlayer(
      playerNumber,
      totalPlayers,
      this.scene.gameInstanceId
    );
    return Phaser.Display.Color.HSLToColor(hue / 360, saturation / 100, lightness / 100).color;
  }

  private renderSignal(tile: Vector2Simple, playerNumber: number): void {
    const color = this.resolvePlayerColor(playerNumber);
    const world = IsoHelper.isometricTileToWorldXY(this.scene, tile.x, tile.y);
    const graphics = this.scene.add.graphics().setDepth(100_000);
    this.activeWorldGraphics.add(graphics);
    const tween = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 1_500,
      onUpdate: (activeTween) => {
        const progress = activeTween.getValue() ?? 0;
        graphics.clear();
        for (const delay of [0, 0.22, 0.44]) {
          const ringProgress = Math.max(0, (progress - delay) / (1 - delay));
          if (ringProgress === 0) continue;
          graphics.lineStyle(3, color, 1 - ringProgress);
          graphics.strokeCircle(world.x, world.y, 12 + ringProgress * 48);
        }
      },
      onComplete: () => {
        this.activeWorldTweens.delete(tween);
        this.activeWorldGraphics.delete(graphics);
        graphics.destroy();
      }
    });
    this.activeWorldTweens.add(tween);
    this.hud.displayMinimapSignal(tile, color);
    getSceneService(this.scene, AudioService)?.playAudioSprite(AudioSprites.UI_FEEDBACK, UiFeedbackSfx.BUTTON_CLICK);
  }

  private destroy(): void {
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.handleWorldPointerUp, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_DOWN, this.handleRightClickCancel, this);
    this.hud.input.keyboard?.off("keydown-G", this.handleSignalShortcut, this);
    this.hud.input.keyboard?.off("keydown-ESC", this.cancel, this);
    this.signalSubscription?.unsubscribe();
    this.modalSubscription?.unsubscribe();
    this.cooldownRefreshTimer?.remove(false);
    this.cooldownRefreshTimer = undefined;
    for (const tween of this.activeWorldTweens) tween.stop();
    this.activeWorldTweens.clear();
    for (const graphics of this.activeWorldGraphics) graphics.destroy();
    this.activeWorldGraphics.clear();
    this.consumedPointerIds.clear();
    if (this.armed) this.setCursor(CursorType.Default);
    this.armed = false;
  }
}
