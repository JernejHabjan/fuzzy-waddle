import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { OrderType } from "../../ai/order-type";

/** Configuration and callbacks connecting {@link MinimapReactiveController} to its owning HUD minimap prefab. */
export interface MinimapReactiveControllerHost {
  readonly minimapWidth: number;
  readonly smallMinimapWidth: number;
  readonly minimapHideBreakpoint: number;
  readonly minimapSmallScreenBreakpoint: number;
  readonly minimapMargin: number;
  readonly lastBuildingsThreshold: number;
  readonly flushDelayMs?: number;
  getContentScale?(): number;
  moveCameraToTileCoordinates(tileXY: Vector2Simple): void;
  assignActorActionToTileCoordinates(tileVec3: Vector3Simple, orderType: OrderType): void;
}
