import type { PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import type { ObjectNames } from "../game-instance/probable-waffle/object-names";
import type { ProbableWafflePlayerType } from "../game-instance/probable-waffle/player";

/** Supported AI diagnostic categories surfaced in the Angular debug drawer. */
export type DebugToolsAiCategory =
  | "overview"
  | "strategy"
  | "squads"
  | "resources"
  | "production"
  | "commands"
  | "transport"
  | "bases"
  | "logistics"
  | "intel"
  | "thresholds"
  | "runtime";

/** Active dev weather preview mode exposed by {@link DebugToolsState}. */
export type DebugToolsWeatherPreview = "scheduled" | "peak" | "zones" | "peak-and-zones";

/** Interactive map-click mode owned by the Phaser debug cursor controller. */
export type DebugToolsCursorMode =
  | { readonly kind: "none" }
  | { readonly kind: "teleport" }
  | { readonly kind: "spawn"; readonly actorName: ObjectNames };

/** Player option listed in the debug drawer target-player dropdown. */
export interface DebugToolsPlayerEntry {
  /** Authoritative player number in the active match. */
  readonly playerNumber: PlayerNumber;
  /** Display label combining player number, name, and controller type. */
  readonly label: string;
  /** Human or AI controller classification. */
  readonly playerType: ProbableWafflePlayerType;
  /** CSS hex color string for the player's team swatch. */
  readonly colorHex: string;
  /** Whether the player has left or been defeated. */
  readonly defeated: boolean;
}

/** Spawnable actor entry projected from the Phaser actor definition registry. */
export interface DebugToolsSpawnOption {
  /** Authoritative actor prefab identifier passed to `SceneActorCreator`. */
  readonly actorName: ObjectNames;
  /** Human-readable display label for search and list rendering. */
  readonly displayName: string;
}

/** Read-only AI diagnostic projection rendered by the Angular debug drawer. */
export interface DebugToolsAiState {
  /** Whether AI debugging (pawn lines and panel telemetry) is enabled. */
  readonly enabled: boolean;
  /** Currently inspected AI player number, or null when no AI player is selected. */
  readonly selectedPlayerNumber: PlayerNumber | null;
  /** Currently inspected telemetry category. */
  readonly category: DebugToolsAiCategory;
  /** History lookback offset (`0` = latest committed snapshot). */
  readonly historyOffset: number;
  /** Total retained committed planner snapshots for the selected AI player. */
  readonly historyLength: number;
  /** One-line strategic intent headline for the selected snapshot. */
  readonly headline: string;
  /** Formatted read-only telemetry lines for the selected category and snapshot. */
  readonly lines: readonly string[];
}

/** Authoritative read-only debug tools snapshot emitted from Phaser to the Angular drawer. */
export interface DebugToolsState {
  /** Whether the active scene has initialized and can accept debug commands. */
  readonly ready: boolean;
  /** Whether mutating cheats are allowed (single-player, non-spectator, non-replay). */
  readonly cheatsAllowed: boolean;
  /** Human-readable explanation when `cheatsAllowed` is false. */
  readonly cheatsDisabledReason: string | null;
  /** Whether the current match is a campaign mission with a campaign developer panel. */
  readonly isCampaign: boolean;
  /** Match players available for targeting economy, tech, spawn, and ownership tools. */
  readonly players: readonly DebugToolsPlayerEntry[];
  /** Currently selected target player number for scoped debug commands. */
  readonly targetPlayerNumber: PlayerNumber | null;
  /** Number of currently selected actors in the Phaser scene. */
  readonly selectedActorCount: number;
  /** Whether full-map vision (`FogOfWarMode.ALL_VISIBLE`) is currently active. */
  readonly mapVisionEnabled: boolean;
  /** Whether fast production/construction multiplier is active. */
  readonly fastProductionEnabled: boolean;
  /** Whether zero-cooldown spell casting is active. */
  readonly noCooldownsEnabled: boolean;
  /** Whether actor bounding-box and origin debug drawing is active. */
  readonly actorBoundsEnabled: boolean;
  /** Whether navigation grid and movement-occupancy collision overlay is active. */
  readonly navigationDebugEnabled: boolean;
  /** Whether the campaign developer diagnostics panel is currently visible. */
  readonly campaignPanelVisible: boolean;
  /** Active weather preview mode. */
  readonly weatherPreview: DebugToolsWeatherPreview;
  /** Active click-to-place cursor mode (`none`, `teleport`, or `spawn`). */
  readonly cursorMode: DebugToolsCursorMode;
  /** Sorted spawnable actor catalog from `pwActorDefinitions`. */
  readonly spawnOptions: readonly DebugToolsSpawnOption[];
  /** Read-only AI diagnostic state and telemetry lines. */
  readonly ai: DebugToolsAiState;
}

/** Discriminated command union sent from the Angular debug drawer to Phaser `DebugToolsService`. */
export type DebugToolsCommand =
  | { readonly type: "set-target-player"; readonly playerNumber: PlayerNumber }
  | { readonly type: "toggle-map-vision"; readonly enabled: boolean }
  | { readonly type: "give-resources"; readonly amount?: number }
  | { readonly type: "toggle-fast-production"; readonly enabled: boolean }
  | { readonly type: "toggle-no-cooldowns"; readonly enabled: boolean }
  | { readonly type: "unlock-tech" }
  | { readonly type: "destroy-selected" }
  | { readonly type: "remove-selected" }
  | { readonly type: "remove-not-selected" }
  | { readonly type: "restore-selected" }
  | { readonly type: "level-up-selected" }
  | { readonly type: "assign-selected-owner" }
  | { readonly type: "damage-selected"; readonly amount?: number }
  | { readonly type: "set-cursor-mode"; readonly mode: DebugToolsCursorMode }
  | { readonly type: "toggle-actor-bounds"; readonly enabled: boolean }
  | { readonly type: "toggle-navigation-debug"; readonly enabled: boolean }
  | { readonly type: "toggle-campaign-panel"; readonly visible: boolean }
  | { readonly type: "set-weather-preview"; readonly preview: DebugToolsWeatherPreview }
  | { readonly type: "toggle-ai-debug"; readonly enabled: boolean }
  | { readonly type: "select-ai-player"; readonly playerNumber: PlayerNumber | null }
  | { readonly type: "select-ai-category"; readonly category: DebugToolsAiCategory }
  | { readonly type: "step-ai-history"; readonly delta: number }
  | { readonly type: "reset-ai-history" };
