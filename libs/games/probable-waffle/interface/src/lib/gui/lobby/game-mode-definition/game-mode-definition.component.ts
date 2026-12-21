import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  createLoseConditionsForEliminationRule,
  type EliminationRule,
  GATHER_RATE_OPTIONS,
  type GatherRateMultiplier,
  MATCH_TIME_LIMIT_OPTIONS,
  MATCH_UNIT_CAP_OPTIONS,
  type MatchDayNightMode,
  type ProbableWaffleDataChangeEventProperty,
  type ProbableWaffleGameModeData,
  ProbableWaffleTerrainVisibility,
  resolveEliminationRule,
  resolveGatherRateMultiplier,
  resolveMatchDayNightMode,
  resolveProbableWaffleTerrainVisibility,
  resolveStartingResourcesPreset,
  resolveTimeLimitMinutes,
  resolveUnitCap,
  type StartingResourcesPreset
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { FormsModule } from "@angular/forms";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";

@Component({
  selector: "probable-waffle-game-mode-definition",
  templateUrl: "./game-mode-definition.component.html",
  styleUrls: ["./game-mode-definition.component.scss"],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule]
})
export class GameModeDefinitionComponent {
  protected readonly terrainVisibility = ProbableWaffleTerrainVisibility;
  protected readonly timeLimitOptions = MATCH_TIME_LIMIT_OPTIONS;
  protected readonly unitCapOptions = MATCH_UNIT_CAP_OPTIONS;
  protected readonly gatherRateOptions = GATHER_RATE_OPTIONS;
  protected readonly startingResourceOptions: ReadonlyArray<{ value: StartingResourcesPreset; label: string }> = [
    { value: "low", label: "Low (0.5x)" },
    { value: "standard", label: "Standard (1x)" },
    { value: "high", label: "High (2x)" },
    { value: "deathmatch", label: "Deathmatch (5x)" }
  ];
  protected readonly dayNightOptions: ReadonlyArray<{ value: MatchDayNightMode; label: string }> = [
    { value: "default", label: "Map default" },
    { value: "always-day", label: "Always day" },
    { value: "always-night", label: "Always night" }
  ];
  protected readonly eliminationRuleOptions: ReadonlyArray<{ value: EliminationRule; label: string }> = [
    { value: "buildings", label: "Destroy all buildings" },
    { value: "all-actors", label: "Total annihilation" }
  ];

  private readonly gameInstanceClientService = inject(GameInstanceClientService);
  private readonly cdr = inject(ChangeDetectorRef);
  protected readonly authService = inject(AuthService);

  constructor() {
    this.gameInstanceClientService.lobbyStateChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.cdr.markForCheck();
    });
  }

  protected async onValueChange(
    property: ProbableWaffleDataChangeEventProperty<ProbableWaffleGameModeData>,
    data: Partial<ProbableWaffleGameModeData>
  ): Promise<void> {
    await this.gameInstanceClientService.gameModeChanged(property, data);
  }

  protected async onTimeLimitChange(minutes: number | undefined): Promise<void> {
    const resolved = resolveTimeLimitMinutes(minutes);
    await this.onValueChange("tieConditions.maximumTimeLimitInMinutes", {
      tieConditions: { maximumTimeLimitInMinutes: resolved }
    });
  }

  protected async onUnitCapChange(unitCap: number | undefined): Promise<void> {
    const resolved = resolveUnitCap(unitCap);
    await this.onValueChange("mapTuning.unitCap", {
      mapTuning: { unitCap: resolved }
    });
  }

  protected async onTerrainVisibilityChange(visibility: ProbableWaffleTerrainVisibility): Promise<void> {
    await this.onValueChange("terrainVisibility", {
      terrainVisibility: resolveProbableWaffleTerrainVisibility(visibility)
    });
  }

  protected async onStartingResourcesChange(preset: StartingResourcesPreset): Promise<void> {
    await this.onValueChange("startingResources", {
      startingResources: resolveStartingResourcesPreset(preset)
    });
  }

  protected async onGatherRateChange(multiplier: GatherRateMultiplier): Promise<void> {
    await this.onValueChange("gatherRateMultiplier", {
      gatherRateMultiplier: resolveGatherRateMultiplier(multiplier)
    });
  }

  protected async onDayNightModeChange(mode: MatchDayNightMode): Promise<void> {
    await this.onValueChange("dayNightMode", {
      dayNightMode: resolveMatchDayNightMode(mode)
    });
  }

  protected async onEliminationRuleChange(rule: EliminationRule): Promise<void> {
    await this.onValueChange("loseConditions", {
      loseConditions: createLoseConditionsForEliminationRule(rule)
    });
  }

  protected formatGatherRateLabel(multiplier: GatherRateMultiplier): string {
    switch (multiplier) {
      case 0.75:
        return "Scarce (0.75x)";
      case 1.5:
        return "Fast (1.5x)";
      case 2:
        return "Turbo (2x)";
      default:
        return "Standard (1x)";
    }
  }

  protected get gameMode(): ProbableWaffleGameModeData | undefined {
    return this.gameInstanceClientService.gameInstance?.gameMode?.data;
  }

  protected get resolvedTimeLimit(): number | undefined {
    return resolveTimeLimitMinutes(this.gameMode?.tieConditions?.maximumTimeLimitInMinutes);
  }

  protected get resolvedUnitCap(): number | undefined {
    return resolveUnitCap(this.gameMode?.mapTuning?.unitCap);
  }

  protected get resolvedTerrainVisibility(): Exclude<
    ProbableWaffleTerrainVisibility,
    ProbableWaffleTerrainVisibility.Default
  > {
    return resolveProbableWaffleTerrainVisibility(this.gameMode?.terrainVisibility);
  }

  protected get resolvedStartingResources(): StartingResourcesPreset {
    return resolveStartingResourcesPreset(this.gameMode?.startingResources);
  }

  protected get resolvedGatherRate(): GatherRateMultiplier {
    return resolveGatherRateMultiplier(this.gameMode?.gatherRateMultiplier);
  }

  protected get resolvedDayNightMode(): MatchDayNightMode {
    return resolveMatchDayNightMode(this.gameMode?.dayNightMode);
  }

  protected get resolvedEliminationRule(): EliminationRule {
    return resolveEliminationRule(this.gameMode?.loseConditions);
  }

  protected get isHost(): boolean {
    return this.gameInstanceClientService.gameInstance?.isHost(this.authService.userId) ?? false;
  }
}
