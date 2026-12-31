import { ChangeDetectionStrategy, Component, inject, signal, type OnInit } from "@angular/core";
import { HighScoreService } from "./high-score.service";
import { FlySquasherLevelEnum, FlySquasherLevels, ScoreDto } from "@fuzzy-waddle/fly-squasher-protocol";
import { faExclamationTriangle, faSpinner } from "@fortawesome/free-solid-svg-icons";
import {
  loadLeaderboardScores,
  type LeaderboardResult
} from "@fuzzy-waddle/platform-game-host/angular/http/load-leaderboard-scores";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";

import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { RouterLink } from "@angular/router";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { CenterWrapperComponent } from "@fuzzy-waddle/platform-game-host/angular/components/center-wrapper/center-wrapper.component";

@Component({
  selector: "fly-squasher-high-score",
  templateUrl: "./high-score.component.html",
  styleUrls: ["./high-score.component.scss"],
  imports: [FaIconComponent, RouterLink, HomeNavComponent, CenterWrapperComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: AngularHost.contentFlexFullHeight
})
export class HighScoreComponent implements OnInit {
  protected readonly faSpinner = faSpinner;
  protected readonly faExclamationTriangle = faExclamationTriangle;
  protected readonly loadState = signal<LeaderboardResult<ScoreDto> | { status: "loading" }>({ status: "loading" });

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

  protected getUniqueLevels(highScores: ScoreDto[]) {
    const uniqueLevels = [...new Set(highScores.map((score) => score.level))];
    return uniqueLevels.map((level) => FlySquasherLevels[level]);
  }

  protected getTopScoresForLevel(highScores: ScoreDto[], level: FlySquasherLevelEnum) {
    return highScores.filter((score) => score.level === level).sort((a, b) => b.score - a.score);
  }

  protected getTopScoreForLevel(highScores: ScoreDto[], level: FlySquasherLevelEnum): number {
    return this.getTopScoresForLevel(highScores, level)[0]?.score ?? 0;
  }
}
