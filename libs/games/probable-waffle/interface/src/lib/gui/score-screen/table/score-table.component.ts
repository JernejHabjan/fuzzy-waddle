import type { OnInit } from "@angular/core";
import { Component, computed, inject, input, signal, ChangeDetectionStrategy } from "@angular/core";
import { DecimalPipe } from "@angular/common";
import { GameSetupHelpers, type PlayerScoreData, STANDARD_METRICS } from "@fuzzy-waddle/probable-waffle-protocol";
import { ScoreDataService } from "../../../services/score-data.service";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";

export type ScoreTableCategory = "overview" | "military" | "economy" | "all";

@Component({
  selector: "probable-waffle-score-table",
  imports: [DecimalPipe],
  templateUrl: "./score-table.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ["./score-table.component.scss"]
})
export class ScoreTableComponent implements OnInit {
  private readonly scoreDataService = inject(ScoreDataService);
  private readonly gameInstanceClientService = inject(GameInstanceClientService);

  // Accept playerScores as input for reusability (e.g., from match history)
  readonly playerScores = input<PlayerScoreData[]>();
  readonly currentPlayerNumber = input<number | undefined>();
  readonly gameInstanceId = input<string | undefined>();

  protected readonly METRICS = STANDARD_METRICS;
  protected readonly activeCategory = signal<ScoreTableCategory>("overview");
  protected readonly sortKey = signal<string>("finalScore");
  protected readonly sortDescending = signal<boolean>(true);
  private readonly refreshTrigger = signal<number>(0);

  protected readonly sortedPlayers = computed<PlayerScoreData[]>(() => {
    this.refreshTrigger();
    const providedScores = this.playerScores();
    const raw =
      providedScores && providedScores.length > 0 ? [...providedScores] : this.scoreDataService.getSortedPlayersByScore();
    const key = this.sortKey();
    const dir = this.sortDescending() ? -1 : 1;

    return [...raw].sort((a, b) => {
      const aVal = this.getSortValue(a, key);
      const bVal = this.getSortValue(b, key);
      if (typeof aVal === "string" && typeof bVal === "string") {
        return aVal.localeCompare(bVal) * dir;
      }
      const diff = (Number(aVal) - Number(bVal)) * dir;
      if (diff !== 0) return diff;
      return b.finalScore - a.finalScore;
    });
  });

  protected readonly maxScore = computed<number>(() => {
    const scores = this.sortedPlayers().map((p) => p.finalScore);
    return Math.max(1, ...scores);
  });

  protected readonly columnLeaders = computed<Record<string, number>>(() => {
    const list = this.sortedPlayers();
    const leaders: Record<string, number> = {};
    if (list.length < 2) return leaders;

    const trackMax = (key: string, value: number) => {
      if (value > (leaders[key] ?? 0)) {
        leaders[key] = value;
      }
    };

    for (const p of list) {
      trackMax("totalCollected", this.getTotalResourcesCollected(p));
      trackMax("totalSpent", this.getTotalResourcesSpent(p));
      for (const metricKey of Object.values(STANDARD_METRICS)) {
        trackMax(metricKey, p.metrics[metricKey] || 0);
      }
    }
    return leaders;
  });

  protected getScorePercent(player: PlayerScoreData): number {
    return Math.max(0, Math.min(100, Math.round((player.finalScore / this.maxScore()) * 100)));
  }

  protected isLeader(metricKey: string, value: number): boolean {
    if (value <= 0) return false;
    return this.columnLeaders()[metricKey] === value;
  }

  protected readonly hasTeams = computed<boolean>(() => {
    const teams = new Set(this.sortedPlayers().map((p) => p.teamNumber).filter((t) => t !== undefined));
    return teams.size > 1;
  });

  protected get players(): PlayerScoreData[] {
    return this.sortedPlayers();
  }

  protected get resolvedCurrentPlayerNumber(): number | undefined {
    return this.currentPlayerNumber() ?? this.gameInstanceClientService.currentPlayerNumber;
  }

  ngOnInit(): void {
    this.refreshTrigger.update((v) => v + 1);
  }

  protected setCategory(category: ScoreTableCategory): void {
    this.activeCategory.set(category);
  }

  protected toggleSort(key: string): void {
    if (this.sortKey() === key) {
      this.sortDescending.update((d) => !d);
    } else {
      this.sortKey.set(key);
      this.sortDescending.set(key !== "playerName");
    }
  }

  protected getSortIndicator(key: string): string {
    if (this.sortKey() !== key) return "";
    return this.sortDescending() ? " ▼" : " ▲";
  }

  protected getMetric(player: PlayerScoreData, metricKey: string): number {
    return player.metrics[metricKey] || 0;
  }

  protected getTotalResourcesCollected(player: PlayerScoreData): number {
    return (
      this.getMetric(player, STANDARD_METRICS.RESOURCES_COLLECTED_MINERALS) +
      this.getMetric(player, STANDARD_METRICS.RESOURCES_COLLECTED_STONE) +
      this.getMetric(player, STANDARD_METRICS.RESOURCES_COLLECTED_WOOD) +
      this.getMetric(player, STANDARD_METRICS.RESOURCES_COLLECTED_FOOD)
    );
  }

  protected getTotalResourcesSpent(player: PlayerScoreData): number {
    return (
      this.getMetric(player, STANDARD_METRICS.RESOURCES_SPENT_MINERALS) +
      this.getMetric(player, STANDARD_METRICS.RESOURCES_SPENT_STONE) +
      this.getMetric(player, STANDARD_METRICS.RESOURCES_SPENT_WOOD) +
      this.getMetric(player, STANDARD_METRICS.RESOURCES_SPENT_FOOD)
    );
  }

  protected getPlayerColor(player: PlayerScoreData): string {
    const total = Math.max(this.sortedPlayers().length, player.playerNumber, 1);
    const instanceId =
      this.gameInstanceId() ?? this.gameInstanceClientService.gameInstance?.gameInstanceMetadata?.data?.gameInstanceId;
    return GameSetupHelpers.getStringColorForPlayer(player.playerNumber, total, instanceId);
  }

  protected formatFaction(factionType: string): string {
    if (!factionType || factionType === "Unknown") return "—";
    return factionType.charAt(0).toUpperCase() + factionType.slice(1).toLowerCase();
  }

  protected formatResultLabel(result: string): string {
    if (result === "pending") return "IN PROGRESS";
    return result.toUpperCase();
  }

  private getSortValue(player: PlayerScoreData, key: string): number | string {
    switch (key) {
      case "playerName":
        return player.playerName;
      case "teamNumber":
        return player.teamNumber ?? 999;
      case "gameResult":
        return player.gameResult;
      case "finalScore":
        return player.finalScore;
      case "totalCollected":
        return this.getTotalResourcesCollected(player);
      case "totalSpent":
        return this.getTotalResourcesSpent(player);
      default:
        return this.getMetric(player, key);
    }
  }
}
