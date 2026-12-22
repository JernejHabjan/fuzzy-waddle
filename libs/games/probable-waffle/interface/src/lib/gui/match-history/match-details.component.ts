import { LOGIN_URL } from "@fuzzy-waddle/platform-identity/client/login/login.route";
import type { OnInit } from "@angular/core";
import { Component, inject, input, signal, ChangeDetectionStrategy } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { DatePipe } from "@angular/common";
import {
  type GameSessionDetails,
  ProbableWaffleGameInstanceType,
  ProbableWaffleLevels
} from "@fuzzy-waddle/probable-waffle-protocol";
import { MatchHistoryService } from "../../services/match-history.service";
import { ScoreTableComponent } from "../score-screen/table/score-table.component";
import { ScoreThroughTimeComponent } from "../score-screen/chart/score-through-time.component";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";

@Component({
  selector: "probable-waffle-match-details",
  imports: [DatePipe, ScoreTableComponent, ScoreThroughTimeComponent, RouterLink],
  templateUrl: "./match-details.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: "./match-details.component.scss"
})
export class MatchDetailsComponent implements OnInit {
  protected readonly loginUrl = LOGIN_URL;
  private readonly matchHistoryService = inject(MatchHistoryService);
  protected readonly authService = inject(AuthService);
  protected readonly serverHealthService = inject(ServerHealthService);
  private readonly router = inject(Router);

  // Route parameter
  readonly gameInstanceId = input.required<string>();

  protected readonly gameDetails = signal<GameSessionDetails | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    if (this.authService.isAuthenticated && this.serverHealthService.serverAvailable) {
      await this.loadMatchDetails();
    } else {
      this.loading.set(false);
    }
  }

  private async loadMatchDetails(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    const instanceId = this.gameInstanceId();
    if (!instanceId) {
      this.error.set("No game instance ID provided");
      this.loading.set(false);
      return;
    }

    this.matchHistoryService.getMatchDetails(instanceId).subscribe({
      next: (details) => {
        this.gameDetails.set(details);
        this.loading.set(false);
      },
      error: (err) => {
        console.error("Failed to load match details:", err);
        this.error.set(
          "Failed to load match details. The match may not exist or you may not have permission to view it."
        );
        this.loading.set(false);
      }
    });
  }

  protected getMapName(mapKey: string | null): string {
    const level = Object.values(ProbableWaffleLevels).find((l) => l.id.toString() === mapKey);
    return level?.name ?? "Unknown Map";
  }

  protected getGameTypeName(gameType: string): string {
    const typeNames: Partial<Record<string, string>> = {
      [ProbableWaffleGameInstanceType.Matchmaking]: "Matchmaking",
      [ProbableWaffleGameInstanceType.SelfHosted]: "Custom Game",
      [ProbableWaffleGameInstanceType.Skirmish]: "Skirmish",
      [ProbableWaffleGameInstanceType.InstantGame]: "Instant Game",
      [ProbableWaffleGameInstanceType.Replay]: "Replay"
    };
    return typeNames[gameType] ?? gameType;
  }

  protected formatDuration(seconds: number): string {
    if (!seconds || seconds <= 0) return "< 1m";
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`;
    }
    return `${minutes}m ${secs}s`;
  }

  protected handleBack(): void {
    this.router.navigate(["/aota/match-history"]);
  }
}
