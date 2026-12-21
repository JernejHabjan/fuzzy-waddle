import { Component, effect, inject, input, type OnInit, ChangeDetectionStrategy } from "@angular/core";

import {
  type GameScoreSnapshot,
  type GameScoreSnapshotDto,
  GameSetupHelpers,
  type PlayerScoreSnapshot
} from "@fuzzy-waddle/probable-waffle-protocol";
import { type PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { ScoreDataService } from "../../../services/score-data.service";
import { type ChartConfiguration, type ChartData, type ChartTypeRegistry, type DefaultDataPoint } from "chart.js";
import { BaseChartDirective, provideCharts, withDefaultRegisterables } from "ng2-charts";

export type SnapshotMetric = "score" | "units" | "buildings" | "resources" | "armyValue";

interface MetricOption {
  value: SnapshotMetric;
  label: string;
}

export function formatSnapshotTimestamp(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const paddedSeconds = seconds.toString().padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${paddedSeconds}`;
  }
  return `${minutes}:${paddedSeconds}`;
}

function withAlpha(color: string, alpha: number): string {
  const hex = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
    const r = Number.parseInt(hex.slice(1, 3), 16);
    const g = Number.parseInt(hex.slice(3, 5), 16);
    const b = Number.parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const rgbMatch = hex.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${alpha})`;
  }
  return color;
}

@Component({
  selector: "probable-waffle-score-through-time",
  imports: [BaseChartDirective],
  providers: [provideCharts(withDefaultRegisterables())],
  templateUrl: "./score-through-time.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ["./score-through-time.component.scss"]
})
export class ScoreThroughTimeComponent implements OnInit {
  private readonly gameInstanceClientService = inject(GameInstanceClientService);
  private readonly scoreDataService = inject(ScoreDataService);

  // Optional external data for match history view
  readonly externalSnapshots = input<GameScoreSnapshotDto[] | undefined>();
  readonly externalPlayers = input<Array<{ playerNumber: number; playerName: string }> | undefined>();
  readonly externalGameInstanceId = input<string | undefined>();

  protected ready = false;

  protected readonly metricOptions: MetricOption[] = [
    { value: "score", label: "Score" },
    { value: "units", label: "Units" },
    { value: "buildings", label: "Buildings" },
    { value: "resources", label: "Resources" },
    { value: "armyValue", label: "Army Value" }
  ];

  protected selectedMetric: SnapshotMetric = "score";

  // Reassigned on each build so ng2-charts detects the change
  protected chartData: ChartData<"line", Array<number | DefaultDataPoint<keyof ChartTypeRegistry>>, string> = {
    datasets: [],
    labels: []
  };

  protected readonly chartOptions: ChartConfiguration<
    "bar" | "line" | "scatter" | "bubble" | "pie" | "doughnut" | "polarArea" | "radar",
    Array<number | DefaultDataPoint<keyof ChartTypeRegistry>>,
    string
  >["options"] = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false, // prevents crash when legend is clicked after chart destroys
    interaction: {
      mode: "index",
      intersect: false
    },
    plugins: {
      legend: {
        position: "top",
        labels: {
          color: "#f5ecd9",
          usePointStyle: true,
          pointStyle: "circle",
          padding: 18,
          font: { size: 12, weight: 600 }
        }
      },
      tooltip: {
        backgroundColor: "rgba(13, 17, 22, 0.96)",
        titleColor: "#f4d081",
        bodyColor: "#f5ecd9",
        borderColor: "rgba(240, 196, 107, 0.45)",
        borderWidth: 1,
        padding: 12,
        cornerRadius: 8
      }
    },
    scales: {
      x: {
        ticks: { color: "#b7a88e", maxTicksLimit: 12 },
        grid: { color: "rgba(139, 109, 68, 0.14)" }
      },
      y: {
        beginAtZero: true,
        ticks: { color: "#b7a88e" },
        grid: { color: "rgba(139, 109, 68, 0.18)" }
      }
    }
  };

  protected readonly chartLegend = true;
  protected readonly chartType = "line" as const;

  constructor() {
    effect(() => {
      this.externalSnapshots();
      this.externalPlayers();
      this.externalGameInstanceId();
      this.buildChart();
    });
  }

  ngOnInit(): void {
    this.buildChart();
  }

  protected selectMetric(metric: SnapshotMetric): void {
    if (this.selectedMetric === metric) return;
    this.selectedMetric = metric;
    this.buildChart();
  }

  private buildChart(): void {
    const external = this.externalSnapshots();
    if (external && external.length > 0) {
      if (this.selectedMetric === "score" && !this.hasScoreInDtos(external)) {
        this.selectedMetric = "units";
      }
      this.buildFromSnapshotDtos(external);
      return;
    }

    const snapshots = this.scoreDataService.getScoreSnapshots();
    if (snapshots.length > 0) {
      if (this.selectedMetric === "score" && !this.hasScoreInSnapshots(snapshots)) {
        this.selectedMetric = "units";
      }
      this.buildFromSnapshots(snapshots);
    } else {
      this.ready = false;
    }
  }

  private hasScoreInDtos(snapshots: GameScoreSnapshotDto[]): boolean {
    return snapshots.some((s) => s.playerScores.some((ps) => typeof ps.score === "number"));
  }

  private hasScoreInSnapshots(snapshots: GameScoreSnapshot[]): boolean {
    return snapshots.some((s) => Array.from(s.playerScores.values()).some((ps) => typeof ps.score === "number"));
  }

  private extractMetricValue(ps: PlayerScoreSnapshot | undefined): number {
    if (!ps) return 0;
    switch (this.selectedMetric) {
      case "score":
        return ps.score ?? 0;
      case "units":
        return ps.unitsCount;
      case "buildings":
        return ps.buildingsCount;
      case "resources":
        return ps.totalResources;
      case "armyValue":
        return ps.armyValue;
    }
  }

  private createDataset(label: string, data: number[], color: string) {
    return {
      label,
      data,
      fill: "origin" as const,
      borderColor: color,
      backgroundColor: withAlpha(color, 0.12),
      borderWidth: 2.5,
      pointRadius: data.length > 30 ? 0 : 2.5,
      pointHoverRadius: 5,
      tension: 0.25
    };
  }

  private buildFromSnapshotDtos(snapshots: GameScoreSnapshotDto[]): void {
    const players = this.externalPlayers() ?? [];
    const gameInstanceId = this.externalGameInstanceId();
    const totalPlayers = players.length || snapshots[0]?.playerScores?.length || 1;

    const playerNumbers = Array.from(
      new Set(snapshots.flatMap((s) => s.playerScores.map((ps) => ps.playerNumber)))
    ).sort((a, b) => a - b);

    const startTime = snapshots[0]?.timestamp ?? 0;
    const labels = snapshots.map((s) => formatSnapshotTimestamp(s.timestamp - startTime));

    const datasets = playerNumbers.map((playerNumber) => {
      const playerInfo = players.find((p) => p.playerNumber === playerNumber);
      const label = playerInfo?.playerName ?? `Player ${playerNumber}`;
      const color = GameSetupHelpers.getStringColorForPlayer(playerNumber, totalPlayers, gameInstanceId);

      const data = snapshots.map((snapshot) => {
        const ps = snapshot.playerScores.find((p) => p.playerNumber === playerNumber);
        return this.extractMetricValue(ps);
      });

      return this.createDataset(label, data, color);
    });

    this.chartData = { labels, datasets };
    this.ready = true;
  }

  private buildFromSnapshots(snapshots: GameScoreSnapshot[]): void {
    const gameInstance = this.gameInstanceClientService.gameInstance;
    const gameInstanceId = gameInstance?.gameInstanceMetadata?.data?.gameInstanceId;
    const players = gameInstance?.players ?? [];

    const playerNumbersSet = new Set<PlayerNumber>();
    snapshots.forEach((s) => {
      s.playerScores.forEach((_, num) => playerNumbersSet.add(num));
    });
    const playerNumbers = Array.from(playerNumbersSet).sort((a, b) => a - b);

    const startTime = snapshots[0]?.timestamp ?? 0;
    const labels = snapshots.map((s) => formatSnapshotTimestamp(s.timestamp - startTime));

    const datasets = playerNumbers.map((playerNumber) => {
      const player = players.find((p) => p.playerNumber === playerNumber);
      const label = player?.playerController?.data?.playerDefinition?.player?.playerName ?? `Player ${playerNumber}`;
      const color = GameSetupHelpers.getStringColorForPlayer(
        playerNumber,
        Math.max(players.length, playerNumbers.length, 1),
        gameInstanceId
      );

      const data = snapshots.map((snapshot) => this.extractMetricValue(snapshot.playerScores.get(playerNumber)));

      return this.createDataset(label, data, color);
    });

    // Assign a new object so ng2-charts detects the reference change and redraws
    this.chartData = { labels, datasets };
    this.ready = true;
  }
}
