import { ChangeDetectionStrategy, Component, inject, signal, type OnInit } from "@angular/core";
import { RouterLink } from "@angular/router";
import { HighScoreService } from "./high-score.service";
import {
  LittleMuncherHillEnum,
  LittleMuncherHills,
  LittleMuncherScoreDto
} from "@fuzzy-waddle/little-muncher-protocol";
import { faExclamationTriangle, faSpinner } from "@fortawesome/free-solid-svg-icons";
import {
  loadLeaderboardScores,
  type LeaderboardResult
} from "@fuzzy-waddle/platform-game-host/angular/http/load-leaderboard-scores";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";

import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { CenterWrapperComponent } from "@fuzzy-waddle/platform-game-host/angular/components/center-wrapper/center-wrapper.component";

@Component({
  selector: "little-muncher-high-score",
  templateUrl: "./high-score.component.html",
  styleUrls: ["./high-score.component.scss"],
  imports: [FaIconComponent, HomeNavComponent, CenterWrapperComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: AngularHost.contentFlexFullHeight
})
export class HighScoreComponent implements OnInit {
  protected readonly faSpinner = faSpinner;
  protected readonly faExclamationTriangle = faExclamationTriangle;
  protected readonly loadState = signal<LeaderboardResult<LittleMuncherScoreDto> | { status: "loading" }>({
    status: "loading"
  });

  private readonly highScoreService = inject(HighScoreService);
  private readonly serverHealthService = inject(ServerHealthService);

  ngOnInit(): Promise<void> {
    return this.loadScores();
  }

  protected retry(): void {
    if (this.loadState().status !== "loading") {
      void this.loadScores();
    }
  }

  private async loadScores(): Promise<void> {
    this.loadState.set({ status: "loading" });
    this.loadState.set(await loadLeaderboardScores(this.serverHealthService, () => this.highScoreService.getScores()));
  }

  protected getUniqueHills(highScores: LittleMuncherScoreDto[]) {
    const uniqueHills = [...new Set(highScores.map((score) => score.hill))];
    return uniqueHills.map((hill) => ({
      enum: hill,
      data: LittleMuncherHills[hill]
    }));
  }

  protected getTopScoresForHill(highScores: LittleMuncherScoreDto[], hill: LittleMuncherHillEnum) {
    return highScores.filter((score) => score.hill === hill).sort((a, b) => b.score - a.score);
  }

  protected getTopScoreForHill(highScores: LittleMuncherScoreDto[], hill: LittleMuncherHillEnum): number {
    return this.getTopScoresForHill(highScores, hill)[0]?.score ?? 0;
  }
}
