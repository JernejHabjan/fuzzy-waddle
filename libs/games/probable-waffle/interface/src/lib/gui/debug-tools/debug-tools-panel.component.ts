import {
  ChangeDetectionStrategy,
  Component,
  computed,
  HostListener,
  inject,
  type OnDestroy,
  type OnInit,
  signal
} from "@angular/core";
import { filter, type Subscription } from "rxjs";
import type { PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import {
  type AllScenesEventData,
  type DebugToolsAiCategory,
  type DebugToolsCommand,
  type DebugToolsState,
  type DebugToolsWeatherPreview,
  type ObjectNames,
  ProbableWafflePlayerType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleCommunicatorService } from "../../communicators/probable-waffle-communicator.service";

/** Active section tab inside {@link DebugToolsPanelComponent}. */
export type DebugToolsTab = "tools" | "spawn" | "ai";

/** Static metadata for AI telemetry categories rendered in the AI tab dropdown. */
export interface DebugToolsAiCategoryOption {
  /** Authoritative category identifier sent to Phaser. */
  readonly id: DebugToolsAiCategory;
  /** Human-readable dropdown label. */
  readonly label: string;
}

const AI_CATEGORIES: readonly DebugToolsAiCategoryOption[] = [
  { id: "overview", label: "Overview & Reasons" },
  { id: "strategy", label: "Strategy & Combat" },
  { id: "squads", label: "Squads & Support" },
  { id: "resources", label: "Resources & Economy" },
  { id: "production", label: "Production & Tech" },
  { id: "commands", label: "Command Authority" },
  { id: "transport", label: "Routes & Transport" },
  { id: "bases", label: "Bases & Placement" },
  { id: "logistics", label: "Logistics & Workers" },
  { id: "intel", label: "Enemy Intel & Scouting" },
  { id: "thresholds", label: "Adaptive Thresholds" },
  { id: "runtime", label: "Runtime & Limits" }
];

const WEATHER_OPTIONS: readonly DebugToolsWeatherPreview[] = ["scheduled", "peak", "zones", "peak-and-zones"];

const INITIAL_STATE: DebugToolsState = {
  ready: false,
  cheatsAllowed: false,
  cheatsDisabledReason: "Waiting for scene",
  isCampaign: false,
  players: [],
  targetPlayerNumber: null,
  selectedActorCount: 0,
  mapVisionEnabled: false,
  fastProductionEnabled: false,
  noCooldownsEnabled: false,
  actorBoundsEnabled: false,
  navigationDebugEnabled: false,
  campaignPanelVisible: false,
  weatherPreview: "scheduled",
  cursorMode: { kind: "none" },
  spawnOptions: [],
  ai: {
    enabled: false,
    selectedPlayerNumber: null,
    category: "overview",
    historyOffset: 0,
    historyLength: 0,
    headline: "",
    lines: []
  }
};

/**
 * Development-only collapsible debug drawer overlaid above the Phaser game canvas.
 * Communicates strictly through typed `allScenes` events on {@link ProbableWaffleCommunicatorService}
 * and suppresses Phaser hotkeys only while an HTML input inside the drawer holds focus.
 */
@Component({
  selector: "probable-waffle-debug-tools-panel",
  templateUrl: "./debug-tools-panel.component.html",
  styleUrls: ["./debug-tools-panel.component.scss"],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DebugToolsPanelComponent implements OnInit, OnDestroy {
  private readonly communicator = inject(ProbableWaffleCommunicatorService);
  private stateSubscription?: Subscription;
  private inputFocused = false;

  /** Whether the floating drawer is currently expanded. */
  protected readonly open = signal(false);
  /** Active tab within the expanded drawer. */
  protected readonly activeTab = signal<DebugToolsTab>("tools");
  /** Search query used to filter spawnable actors in the Spawn tab. */
  protected readonly spawnSearch = signal("");
  /** Latest authoritative debug state snapshot emitted by Phaser `DebugToolsService`. */
  protected readonly state = signal<DebugToolsState>(INITIAL_STATE);

  protected readonly aiCategories = AI_CATEGORIES;
  protected readonly weatherOptions = WEATHER_OPTIONS;

  /** Filtered spawnable actors matching {@link spawnSearch}. */
  protected readonly filteredSpawnOptions = computed(() => {
    const query = this.spawnSearch().trim().toLowerCase();
    const options = this.state().spawnOptions;
    if (!query) return options;
    return options.filter(
      (option) => option.displayName.toLowerCase().includes(query) || option.actorName.toLowerCase().includes(query)
    );
  });

  /** AI players present in the active match for the AI inspector dropdown. */
  protected readonly aiPlayers = computed(() =>
    this.state().players.filter((player) => player.playerType === ProbableWafflePlayerType.AI)
  );

  /** Swatch color of the currently targeted player. */
  protected readonly selectedPlayerColor = computed(() => {
    const current = this.state();
    return current.players.find((player) => player.playerNumber === current.targetPlayerNumber)?.colorHex ?? "#60a5fa";
  });

  /** Human-readable banner text when a click-to-place cursor mode is armed. */
  protected readonly cursorBannerText = computed(() => {
    const mode = this.state().cursorMode;
    if (mode.kind === "teleport") return "Click map to teleport selected · Right-click or Esc to cancel";
    if (mode.kind === "spawn") return `Click map to spawn ${mode.actorName} · Right-click or Esc to cancel`;
    return "";
  });

  ngOnInit(): void {
    this.stateSubscription = this.communicator.allScenes
      .pipe(
        filter(
          (event): event is Extract<AllScenesEventData, { name: "debug-tools.state" }> =>
            event.name === "debug-tools.state"
        )
      )
      .subscribe((event) => this.state.set(event.data));
    this.communicator.allScenes.emit({ name: "debug-tools.request-state" });
  }

  ngOnDestroy(): void {
    this.stateSubscription?.unsubscribe();
    if (this.inputFocused) {
      this.setInputFocus(false);
    }
  }

  /** Toggles drawer visibility with `F8`. */
  @HostListener("window:keydown", ["$event"])
  protected onWindowKeyDown(event: KeyboardEvent): void {
    if (event.code !== "F8" || event.repeat) return;
    event.preventDefault();
    this.toggleOpen();
  }

  protected toggleOpen(): void {
    const next = !this.open();
    this.open.set(next);
    if (next) {
      this.communicator.allScenes.emit({ name: "debug-tools.request-state" });
    }
  }

  protected setTab(tab: DebugToolsTab): void {
    this.activeTab.set(tab);
  }

  protected onTargetPlayerChange(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    if (!Number.isFinite(value)) return;
    this.send({ type: "set-target-player", playerNumber: value as PlayerNumber });
  }

  protected toggleMapVision(): void {
    this.send({ type: "toggle-map-vision", enabled: !this.state().mapVisionEnabled });
  }

  protected giveResources(): void {
    this.send({ type: "give-resources" });
  }

  protected toggleFastProduction(): void {
    this.send({ type: "toggle-fast-production", enabled: !this.state().fastProductionEnabled });
  }

  protected toggleNoCooldowns(): void {
    this.send({ type: "toggle-no-cooldowns", enabled: !this.state().noCooldownsEnabled });
  }

  protected unlockTech(): void {
    this.send({ type: "unlock-tech" });
  }

  protected destroySelected(): void {
    this.send({ type: "destroy-selected" });
  }

  protected removeSelected(): void {
    this.send({ type: "remove-selected" });
  }

  protected removeNotSelected(): void {
    this.send({ type: "remove-not-selected" });
  }

  protected restoreSelected(): void {
    this.send({ type: "restore-selected" });
  }

  protected levelUpSelected(): void {
    this.send({ type: "level-up-selected" });
  }

  protected assignSelectedOwner(): void {
    this.send({ type: "assign-selected-owner" });
  }

  protected damageSelected(): void {
    this.send({ type: "damage-selected" });
  }

  protected toggleTeleportMode(): void {
    const nextMode = this.state().cursorMode.kind === "teleport" ? { kind: "none" as const } : { kind: "teleport" as const };
    this.send({ type: "set-cursor-mode", mode: nextMode });
  }

  protected toggleSpawnActor(actorName: ObjectNames): void {
    const current = this.state().cursorMode;
    const isSame = current.kind === "spawn" && current.actorName === actorName;
    this.send({
      type: "set-cursor-mode",
      mode: isSame ? { kind: "none" } : { kind: "spawn", actorName }
    });
  }

  protected cancelCursorMode(): void {
    this.send({ type: "set-cursor-mode", mode: { kind: "none" } });
  }

  protected onActorBoundsChange(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.send({ type: "toggle-actor-bounds", enabled: checked });
  }

  protected onNavigationDebugChange(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.send({ type: "toggle-navigation-debug", enabled: checked });
  }

  protected onAiDebugChange(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.send({ type: "toggle-ai-debug", enabled: checked });
  }

  protected onCampaignPanelChange(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.send({ type: "toggle-campaign-panel", visible: checked });
  }

  protected onWeatherPreviewChange(event: Event): void {
    const preview = (event.target as HTMLSelectElement).value as DebugToolsWeatherPreview;
    this.send({ type: "set-weather-preview", preview });
  }

  protected onSpawnSearchInput(event: Event): void {
    this.spawnSearch.set((event.target as HTMLInputElement).value);
  }

  protected onAiPlayerChange(event: Event): void {
    const raw = (event.target as HTMLSelectElement).value;
    const playerNumber = raw ? (Number(raw) as PlayerNumber) : null;
    this.send({ type: "select-ai-player", playerNumber });
  }

  protected onAiCategoryChange(event: Event): void {
    const category = (event.target as HTMLSelectElement).value as DebugToolsAiCategory;
    this.send({ type: "select-ai-category", category });
  }

  protected stepAiHistory(delta: number): void {
    this.send({ type: "step-ai-history", delta });
  }

  protected resetAiHistory(): void {
    this.send({ type: "reset-ai-history" });
  }

  protected isSpawnActive(actorName: ObjectNames): boolean {
    const mode = this.state().cursorMode;
    return mode.kind === "spawn" && mode.actorName === actorName;
  }

  /** Suppresses Phaser keyboard shortcuts while typing inside drawer text inputs. */
  protected setInputFocus(focused: boolean): void {
    if (this.inputFocused === focused) return;
    this.inputFocused = focused;
    this.communicator.allScenes.emit({
      name: focused ? "external-modal-opened" : "external-modal-closed"
    });
  }

  private send(command: DebugToolsCommand): void {
    this.communicator.allScenes.emit({
      name: "debug-tools.command",
      data: command
    });
  }
}
