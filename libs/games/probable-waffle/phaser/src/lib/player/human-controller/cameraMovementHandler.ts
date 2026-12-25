import Phaser from "phaser";
import { Cameras, Geom, Input, type Types } from "phaser";
import GameProbableWaffleScene from "../../world/scenes/GameProbableWaffleScene";
import { Subscription } from "rxjs";
import { getSceneExternalComponent } from "../../world/services/scene-component-helpers";
import { GameOptionsService } from "../../core/game-options.service";
import { GameSettings } from "../../core/gameSettings";
import type { CameraStateData } from "@fuzzy-waddle/probable-waffle-protocol";
import { FULLSCREEN_TOP_EDGE_PX, isFullscreenTopEdgeExit } from "./fullscreen-edge-guard";

/**
 * Defines the structured camera movement handler config contract for this module. Its declared surface makes
 * camera edge movement speed, camera keyboard movement speed, enabled mouse corner movement, cursor over game
 * explicit to every consumer. Use this shared shape rather than an ad-hoc object so adapters, persistence, and
 * callers remain compatible.
 */
export interface CameraMovementHandlerConfig {
  /**
   * numeric camera edge movement speed carried by {@link CameraMovementHandlerConfig}. Its units and valid range
   * are defined by {@link CameraMovementHandlerConfig} and must remain consistent across producers and
   * consumers.
   */
  cameraEdgeMovementSpeed: number;
  /**
   * numeric camera keyboard movement speed carried by {@link CameraMovementHandlerConfig}. Its units and valid
   * range are defined by {@link CameraMovementHandlerConfig} and must remain consistent across producers and
   * consumers.
   */
  cameraKeyboardMovementSpeed: number;
  /**
   * Optional boolean policy/value on {@link CameraMovementHandlerConfig} that explicitly controls whether the
   * associated behavior is active; do not infer it from unrelated state.
   */
  enabledMouseCornerMovement?: boolean;
  /** Documents the cursor over game member and its declared contract at this boundary. */
  cursorOverGame?: boolean;
  /** Zoom used for fresh games before a save or authored camera takes ownership. */
  defaultCameraDistance?: number;
  /** Smallest permitted zoom value, which is the farthest allowed camera distance. */
  maximumCameraDistance?: number;
}

export class CameraMovementHandler {
  private readonly input: Input.InputPlugin;
  private readonly mainCamera: Cameras.Scene2D.Camera;
  private cursorOverGameInstance: boolean;
  private keyboardMovementControls: Cameras.Controls.FixedKeyControl | null = null;
  private readonly cameraEdgeMargin = 30;
  private readonly cameraEdgeMarginTop = FULLSCREEN_TOP_EDGE_PX;
  private readonly cameraMinZoom = 30;
  private readonly cameraMaxZoom = 0.3;
  private readonly supportedZoomLevels = [0.5, 1, 2, 4, 8] as const;
  private readonly maxPinchZoom = 8;
  private readonly activeTouchPointers = new Map<number, { x: number; y: number }>();
  private lastPinchDistance: number | null = null;
  private lastPinchMidpoint: { x: number; y: number } | null = null;
  private optionsChangedSubscription?: Subscription;
  private cameraStateSetFromData: boolean = false;
  private enabled = true;

  constructor(
    private readonly scene: Phaser.Scene,
    private config: CameraMovementHandlerConfig = {
      cameraEdgeMovementSpeed: 30,
      cameraKeyboardMovementSpeed: 2
    }
  ) {
    this.cursorOverGameInstance = config.cursorOverGame ?? false;
    this.mainCamera = scene.cameras.main;
    this.input = scene.input;
    this.createKeyboardControls();
    this.createPointerControls();
    this.zoomListener();
    this.screenEdgeListener();
    this.scene.events.on(Phaser.Scenes.Events.CREATE, this.create, this);
    // Intentional frame update: camera movement is input/rendering behavior, not deterministic simulation state.
    this.scene.events.on(Phaser.Scenes.Events.UPDATE, this.updateFrameNonDeterministic, this);
    this.scene.events.on(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.subscribeToOptions();
  }

  setConfig(config: Partial<CameraMovementHandlerConfig>) {
    this.config = { ...this.config, ...config };
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.activeTouchPointers.clear();
      this.resetPinchState();
    }
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Detect if camera is out of bounds
   */
  get isCameraOutOfBounds(): boolean {
    // detect if camera is out of bounds
    const cameraBounds = this.mainCamera.getBounds();
    const cameraWorldView = this.recalculateCameraWorldView();
    return (
      cameraWorldView.right > cameraBounds.right ||
      cameraWorldView.bottom > cameraBounds.bottom ||
      cameraWorldView.left < cameraBounds.left ||
      cameraWorldView.top < cameraBounds.top
    );
  }

  updateFrameNonDeterministic(_: number, delta: number) {
    if (!this.enabled) return;
    this.keyboardMovementControls?.update(delta);
    this.screenEdgeMovementUpdate();
  }

  destroy() {
    this.input.off(Input.Events.GAME_OUT);
    this.input.off(Input.Events.GAME_OVER);
    this.input.off(Input.Events.POINTER_WHEEL, this.zoomWithScrollHandler, this);
    this.input.off(Input.Events.POINTER_DOWN, this.handlePointerDown, this);
    this.input.off(Input.Events.POINTER_MOVE, this.handlePointerMove, this);
    this.input.off(Input.Events.POINTER_UP, this.handlePointerUp, this);
    this.input.off(Input.Events.POINTER_UP_OUTSIDE, this.handlePointerUp, this);
    this.activeTouchPointers.clear();
    this.resetPinchState();
    this.keyboardMovementControls?.destroy();
    this.optionsChangedSubscription?.unsubscribe();
  }

  private createKeyboardControls() {
    if (!this.input.keyboard) return;
    const cursors = this.input.keyboard.createCursorKeys();
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    // WASD disabled for camera movement as it conflicts with player controls, but can be easily re-enabled if needed in the future
    // const wasdKeys = this.input.keyboard.addKeys({
    //   up: Input.Keyboard.KeyCodes.W,
    //   left: Input.Keyboard.KeyCodes.A,
    //   down: Input.Keyboard.KeyCodes.S,
    //   right: Input.Keyboard.KeyCodes.D
    // }) satisfies Partial<Types.Input.Keyboard.CursorKeys>;

    // wasdKey can also be used here
    const controlConfig: Types.Cameras.Controls.FixedKeyControlConfig = {
      camera: this.mainCamera,
      left: cursors.left,
      right: cursors.right,
      up: cursors.up,
      down: cursors.down,
      speed: this.config.cameraKeyboardMovementSpeed
    };

    this.keyboardMovementControls = new Cameras.Controls.FixedKeyControl(controlConfig);
  }

  /**
   * Creates pointer controls for camera pan and two-finger pinch-to-zoom on touch/mobile devices.
   */
  private createPointerControls() {
    const isMobileOrTouch =
      this.scene.game.device.os.android || this.scene.game.device.os.iOS || this.scene.game.device.input.touch;
    if (!isMobileOrTouch) return;
    // Phaser enables only 1 touch pointer by default; ensure at least 2 touch pointers exist for pinch zoom.
    const pointersTotal = this.input.manager?.pointersTotal ?? 2;
    if (pointersTotal < 3 && typeof this.input.addPointer === "function") {
      this.input.addPointer(3 - pointersTotal);
    }
    this.input.on(Input.Events.POINTER_DOWN, this.handlePointerDown, this);
    this.input.on(Input.Events.POINTER_MOVE, this.handlePointerMove, this);
    this.input.on(Input.Events.POINTER_UP, this.handlePointerUp, this);
    this.input.on(Input.Events.POINTER_UP_OUTSIDE, this.handlePointerUp, this);
  }

  private isTouchOrMobilePointer(pointer: Input.Pointer): boolean {
    const isMobile = this.scene.game.device.os.android || this.scene.game.device.os.iOS;
    return pointer.wasTouch || isMobile;
  }

  private handlePointerDown(pointer: Input.Pointer) {
    if (!this.enabled) return;
    if (!this.isTouchOrMobilePointer(pointer)) return;
    if (!pointer.wasTouch && !pointer.leftButtonDown()) return;

    this.activeTouchPointers.set(pointer.id, { x: pointer.x, y: pointer.y });
    if (this.activeTouchPointers.size === 2) {
      const metrics = this.computePinchMetrics();
      this.lastPinchDistance = metrics.distance;
      this.lastPinchMidpoint = metrics.midpoint;
    } else if (this.activeTouchPointers.size > 2) {
      this.resetPinchState();
    }
  }

  private handlePointerMove(pointer: Input.Pointer) {
    if (!this.enabled) return;
    if (!pointer.isDown || !this.activeTouchPointers.has(pointer.id)) return;

    const prevPos = this.activeTouchPointers.get(pointer.id)!;
    this.activeTouchPointers.set(pointer.id, { x: pointer.x, y: pointer.y });

    if (this.activeTouchPointers.size === 2) {
      const metrics = this.computePinchMetrics();
      if (this.lastPinchDistance !== null && this.lastPinchDistance > 0 && metrics.distance > 0) {
        const scale = metrics.distance / this.lastPinchDistance;
        const minimumZoom = this.config.maximumCameraDistance ?? this.cameraMaxZoom;
        const previousZoom = this.mainCamera.zoom;
        const nextZoom = Phaser.Math.Clamp(previousZoom * scale, minimumZoom, this.maxPinchZoom);

        this.mainCamera.zoom = nextZoom;
        if (this.lastPinchMidpoint) {
          const midDeltaX = metrics.midpoint.x - this.lastPinchMidpoint.x;
          const midDeltaY = metrics.midpoint.y - this.lastPinchMidpoint.y;
          this.mainCamera.scrollX -= midDeltaX / this.mainCamera.zoom;
          this.mainCamera.scrollY -= midDeltaY / this.mainCamera.zoom;
        }
        this.clampCameraToBounds();
        if (this.mainCamera.useBounds && nextZoom < previousZoom && this.isCameraOutOfBounds) {
          this.mainCamera.zoom = previousZoom;
          this.clampCameraToBounds();
        }
      }
      this.lastPinchDistance = metrics.distance;
      this.lastPinchMidpoint = metrics.midpoint;
      return;
    }

    if (this.activeTouchPointers.size === 1) {
      const deltaX = pointer.x - prevPos.x;
      const deltaY = pointer.y - prevPos.y;
      this.mainCamera.scrollX -= deltaX / this.mainCamera.zoom;
      this.mainCamera.scrollY -= deltaY / this.mainCamera.zoom;
    }
  }

  private handlePointerUp(pointer: Input.Pointer) {
    this.activeTouchPointers.delete(pointer.id);
    if (this.activeTouchPointers.size === 2) {
      const metrics = this.computePinchMetrics();
      this.lastPinchDistance = metrics.distance;
      this.lastPinchMidpoint = metrics.midpoint;
    } else {
      this.resetPinchState();
    }
  }

  private computePinchMetrics(): { distance: number; midpoint: { x: number; y: number } } {
    const [p1, p2] = Array.from(this.activeTouchPointers.values());
    if (!p1 || !p2) {
      return { distance: 0, midpoint: { x: 0, y: 0 } };
    }
    const distance = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const midpoint = { x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 };
    return { distance, midpoint };
  }

  private resetPinchState(): void {
    this.lastPinchDistance = null;
    this.lastPinchMidpoint = null;
  }

  /** Edge scrolling reads the same game-space pointer position in locked and unlocked modes. */
  private screenEdgeMovementUpdate() {
    if (!this.config.enabledMouseCornerMovement || !this.cursorOverGameInstance) return;

    const pointer = this.input.activePointer;
    const margin = this.cameraEdgeMargin;
    const speed = this.config.cameraEdgeMovementSpeed;
    const { width, height } = this.mainCamera;

    // Left
    if (pointer.x < margin) {
      const factor = 1 - pointer.x / margin;
      this.mainCamera.scrollX -= speed * factor;
    }
    // Right
    if (pointer.x > width - margin) {
      const factor = (pointer.x - (width - margin)) / margin;
      this.mainCamera.scrollX += speed * factor;
    }
    // Top
    const topMargin = this.cameraEdgeMarginTop;
    if (pointer.y < topMargin) {
      const factor = 1 - pointer.y / topMargin;
      this.mainCamera.scrollY -= speed * factor;
    }
    // Bottom
    if (pointer.y > height - margin) {
      const factor = (pointer.y - (height - margin)) / margin;
      this.mainCamera.scrollY += speed * factor;
    }
  }

  private zoomListener() {
    this.input.on(Input.Events.POINTER_WHEEL, this.zoomWithScrollHandler, this);
  }

  private zoomWithScrollHandler(
    pointer: Input.Pointer,
    gameObjects: unknown,
    deltaX: number,
    deltaY: number,
    deltaZ: number
  ) {
    if (!this.enabled) return;
    if (deltaY > 0) {
      this.zoomOut();
    }

    if (deltaY < 0) {
      this.zoomIn();
    }
  }

  private zoomIn(): void {
    const newZoom = this.mainCamera.zoom * 2;
    const validZoom = this.findNearestValidZoom(newZoom);

    if (validZoom <= this.cameraMinZoom) {
      this.mainCamera.zoom = validZoom;
    }
  }

  private zoomOut(): void {
    const newZoom = this.mainCamera.zoom * 0.5;
    const validZoom = this.findNearestValidZoom(newZoom);

    const minimumZoom = this.config.maximumCameraDistance ?? this.cameraMaxZoom;
    if (validZoom >= minimumZoom) {
      this.mainCamera.zoom = validZoom;
    }
    if (this.isCameraOutOfBounds) {
      this.zoomIn();
    }
  }

  private findNearestValidZoom(zoom: number): number {
    let nearest: number = this.supportedZoomLevels[0];
    for (const power of this.supportedZoomLevels) {
      if (Math.abs(zoom - power) < Math.abs(zoom - nearest)) {
        nearest = power;
      }
    }
    return nearest;
  }

  /**
   * Zoom related
   * So when the camera is zoomed out, we re-calc camera "worldView" so bounds can be checked.
   * This worldView is recalculated in Phaser.Cameras.Scene2D.Camera#preRender, but that is too late.
   * This is where the code is taken from.
   */
  private recalculateCameraWorldView(): Geom.Rectangle {
    const width = this.mainCamera.width;
    const height = this.mainCamera.height;

    const halfWidth = width * 0.5;
    const halfHeight = height * 0.5;

    const zoomX = this.mainCamera.zoomX;
    const zoomY = this.mainCamera.zoomY;

    let sx = this.mainCamera.scrollX;
    let sy = this.mainCamera.scrollY;

    if (this.mainCamera.useBounds) {
      sx = this.mainCamera.clampX(sx);
      sy = this.mainCamera.clampY(sy);
    }

    const midX = sx + halfWidth;
    const midY = sy + halfHeight;

    const displayWidth = width / zoomX;
    const displayHeight = height / zoomY;

    return new Geom.Rectangle(midX - displayWidth / 2, midY - displayHeight / 2, displayWidth, displayHeight);
  }

  private screenEdgeListener() {
    this.input.on(Input.Events.GAME_OUT, () => {
      if (isFullscreenTopEdgeExit(this.input)) return;
      this.cursorOverGameInstance = false;
      this.activeTouchPointers.clear();
      this.resetPinchState();
    });
    this.input.on(Input.Events.GAME_OVER, () => {
      this.cursorOverGameInstance = true;
    });
  }

  private subscribeToOptions() {
    const optionsService = getSceneExternalComponent(this.scene, GameOptionsService);
    this.optionsChangedSubscription = optionsService?.settingsChanged.subscribe((change) => {
      if (change.type === "game") {
        const newGameSettings = change.payload;
        this.setConfig({
          enabledMouseCornerMovement: newGameSettings.enabledMouseCornerMovement,
          defaultCameraDistance: newGameSettings.defaultCameraDistance,
          maximumCameraDistance: newGameSettings.maximumCameraDistance
        });
        if (this.mainCamera.zoom < newGameSettings.maximumCameraDistance) {
          this.mainCamera.zoom = newGameSettings.maximumCameraDistance;
          this.clampCameraToBounds();
        }
      }
    });
  }

  private create() {
    if (this.cameraStateSetFromData) return;
    this.mainCamera.zoom = Math.max(
      this.config.defaultCameraDistance ?? 1,
      this.config.maximumCameraDistance ?? this.cameraMaxZoom
    );
    this.centerCameraOnSpawnPoint();
  }

  private centerCameraOnSpawnPoint() {
    if (!(this.scene instanceof GameProbableWaffleScene)) return;
    const gameScene = this.scene as GameProbableWaffleScene;
    const player = gameScene.playerOrNull;
    if (!player) return;
    const initialWorldSpawnPosition = player.playerController.data.playerDefinition?.initialWorldLogicalSpawnPosition;
    if (initialWorldSpawnPosition) {
      this.mainCamera.scrollX = initialWorldSpawnPosition.x - this.mainCamera.width / 2;
      this.mainCamera.scrollY = initialWorldSpawnPosition.y - this.mainCamera.height / 2;
      this.clampCameraToBounds();
    }
  }

  /**
   * Clamps the camera position to stay within the defined bounds.
   * Uses isCameraOutOfBounds to check if clamping is needed.
   */
  private clampCameraToBounds(): void {
    if (!this.mainCamera.useBounds) return;
    if (!this.isCameraOutOfBounds) return;

    const bounds = this.mainCamera.getBounds();
    const worldView = this.recalculateCameraWorldView();

    // Clamp camera position to bounds
    if (worldView.left < bounds.left) {
      this.mainCamera.scrollX = bounds.left + worldView.width / 2;
    }
    if (worldView.right > bounds.right) {
      this.mainCamera.scrollX = bounds.right - worldView.width / 2;
    }
    if (worldView.top < bounds.top) {
      this.mainCamera.scrollY = bounds.top + worldView.height / 2;
    }
    if (worldView.bottom > bounds.bottom) {
      this.mainCamera.scrollY = bounds.bottom - worldView.height / 2;
    }
  }

  /**
   * Get the current camera state for saving.
   */
  getCameraState(): CameraStateData {
    return {
      scrollX: this.mainCamera.scrollX,
      scrollY: this.mainCamera.scrollY,
      zoom: this.mainCamera.zoom
    };
  }

  /**
   * Set camera state from saved data.
   * Validates camera bounds to ensure the camera is within valid range.
   */
  setCameraState(state: CameraStateData): void {
    if (state.scrollX !== undefined) this.mainCamera.scrollX = state.scrollX;
    if (state.scrollY !== undefined) this.mainCamera.scrollY = state.scrollY;
    if (state.zoom !== undefined) {
      this.mainCamera.zoom = Math.max(state.zoom, this.config.maximumCameraDistance ?? this.cameraMaxZoom);
    }
    if (state.scrollX !== undefined || state.scrollY !== undefined || state.zoom !== undefined) {
      this.cameraStateSetFromData = true;
    }
  }
}
