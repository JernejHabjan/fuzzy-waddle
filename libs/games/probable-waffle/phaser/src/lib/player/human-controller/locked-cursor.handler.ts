import Phaser, { type Input } from "phaser";
import { CursorHandler, CursorType } from "./cursor.handler";
import { Subscription } from "rxjs";
import { getSceneExternalComponent } from "../../world/services/scene-component-helpers";
import { GameOptionsService } from "../../core/game-options.service";
import { GameSettings } from "../../core/gameSettings";

export class LockedCursorHandler {
  private lockToScreen: boolean;
  private readonly input: Input.InputPlugin;

  private customCursor: Phaser.GameObjects.Image | null = null;
  private mouseTarget: HTMLElement | null = null;
  private worldCamera?: Phaser.Cameras.Scene2D.Camera;
  private optionsChangedSubscription?: Subscription;
  private currentCursorType: CursorType = CursorType.Default;
  private readonly assetsKey = "cursors";
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly cursorHandler: CursorHandler,
    lockToScreen: boolean = false
  ) {
    this.lockToScreen = lockToScreen;
    this.input = scene.input;
    this.setupListeners();
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.subscribeToOptions();
  }

  setConfig(config: { lockToScreen: boolean }) {
    if (this.lockToScreen === config.lockToScreen) return;
    this.lockToScreen = config.lockToScreen;
    if (this.lockToScreen) {
      this.setupListeners();
    } else {
      this.removeListeners();
      this.destroyCustomCursor();
      LockedCursorHandler.releasePointerLock(this.input);
    }
  }

  /** The cursor is drawn in the HUD, but its world point belongs to the map camera. */
  setWorldCamera(camera: Phaser.Cameras.Scene2D.Camera) {
    this.worldCamera = camera;
  }

  private setupListeners() {
    if (!this.lockToScreen) return;
    if (!this.input.keyboard || !this.input.mouse) return;
    this.mouseTarget = this.input.mouse.target;
    this.mouseTarget?.addEventListener("mousemove", this.onLockedMouseMove, true);
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.manager.events.on("pointerlockchange", this.pointerLockChangeHandler, this);
    this.input.keyboard.on("keydown-ESC", this.onEscKeyDown, this);
  }

  private removeListeners() {
    this.mouseTarget?.removeEventListener("mousemove", this.onLockedMouseMove, true);
    this.mouseTarget = null;
    this.input.off("pointerdown", this.onPointerDown, this);
    this.input.manager.events.off("pointerlockchange", this.pointerLockChangeHandler, this);
    this.input.keyboard?.off("keydown-ESC", this.onEscKeyDown, this);
  }

  private onEscKeyDown() {
    LockedCursorHandler.releasePointerLock(this.input);
  }

  /**
   * Request pointer lock on pointer down
   */
  private onPointerDown() {
    if (!this.input.mouse || this.input.mouse.locked) return;
    this.input.mouse.requestPointerLock();
  }

  /**
   * Phaser 4.3 preserves the assigned pointer position during lock. Set it in
   * DOM capture so Phaser's hit tests see it before any scene pointer events.
   */
  private readonly onLockedMouseMove = (event: MouseEvent) => {
    const pointer = this.input.manager.mousePointer;
    if (!pointer?.locked || event.defaultPrevented) return;

    const { displayScale, width, height } = this.scene.scale;
    const movementFactor = pointer.smoothFactor || 1;
    const dx = (event.movementX || 0) * displayScale.x * movementFactor;
    const dy = (event.movementY || 0) * displayScale.y * movementFactor;
    pointer.prevPosition.set(pointer.x, pointer.y);
    pointer.x = Phaser.Math.Clamp(pointer.x + dx, 0, width);
    pointer.y = Phaser.Math.Clamp(pointer.y + dy, 0, height);
    pointer.updateWorldPoint(this.worldCamera ?? this.scene.cameras.main);
    this.customCursor?.setPosition(pointer.x, pointer.y);
  };

  private getTextureKeyForCursorType(cursorType: CursorType): string {
    return `${this.cursorHandler.cursors[cursorType]}.png`;
  }

  /**
   * Called by CursorHandler whenever the cursor type changes
   * Updates the custom cursor image to match the new cursor type
   */
  onCursorChanged() {
    if (!this.lockToScreen || !this.input.mouse?.locked) return;
    const newCursorType = this.cursorHandler.getCurrentCursorType();
    if (newCursorType !== this.currentCursorType) {
      this.currentCursorType = newCursorType;
      this.updateCustomCursorImage();
    }
  }

  /**
   * Listen for pointer lock change event
   */
  private pointerLockChangeHandler() {
    const pointerIsLocked = this.input.mouse?.locked;

    if (pointerIsLocked) {
      this.currentCursorType = this.cursorHandler.getCurrentCursorType();
      this.createCustomCursor();
    } else {
      this.destroyCustomCursor();
    }
  }

  private destroyCustomCursor() {
    if (!this.customCursor) return;
    this.customCursor.destroy();
    this.customCursor = null;
  }

  private createCustomCursor() {
    this.destroyCustomCursor();
    const pointer = this.input.manager.mousePointer;
    if (!pointer) return;
    this.customCursor = this.scene.add.image(
      pointer.x,
      pointer.y,
      this.assetsKey,
      this.getTextureKeyForCursorType(this.currentCursorType)
    );
    this.customCursor.setOrigin(0, 0);
    this.customCursor.setDepth(Number.MAX_SAFE_INTEGER);
  }

  private updateCustomCursorImage() {
    const textureKey = this.assetsKey;
    const frameKey = this.getTextureKeyForCursorType(this.currentCursorType);
    // update custom cursor texture
    if (this.customCursor) {
      this.customCursor.setTexture(textureKey, frameKey);
    } else {
      this.createCustomCursor();
    }
  }

  destroy() {
    this.destroyCustomCursor();
    this.removeListeners();
    if (this.lockToScreen) LockedCursorHandler.releasePointerLock(this.input);
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.optionsChangedSubscription?.unsubscribe();
  }

  private subscribeToOptions() {
    const optionsService = getSceneExternalComponent(this.scene, GameOptionsService);
    this.optionsChangedSubscription = optionsService?.settingsChanged.subscribe((change) => {
      if (change.type === "game") {
        const newGameSettings = change.payload as GameSettings;
        this.setConfig({
          lockToScreen: newGameSettings.lockToScreen
        });
      }
    });
  }

  /**
   * The lock needs to be released when opening a dialog to allow the user to interact with it
   * Note that there's also a jump when lock is disabled, which may cause discomfort
   * The native cursor will be shown on the point where the locked cursor was before releasing the lock
   */
  static releasePointerLock(input: Input.InputPlugin) {
    if (!input.mouse?.locked) return;
    input.mouse.releasePointerLock();
  }
}
