import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { LOGIN_URL } from "@fuzzy-waddle/platform-identity/client/login/login.route";
import type { OnInit } from "@angular/core";
import { Component, inject, signal, ChangeDetectionStrategy } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { DatePipe } from "@angular/common";
import { type MatchHistorySummary, ProbableWaffleLevels } from "@fuzzy-waddle/probable-waffle-protocol";
import { MatchHistoryService } from "../../services/match-history.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";

@Component({
  selector: "probable-waffle-match-history-page",
  imports: [DatePipe, RouterLink, HomeNavComponent],
  templateUrl: "./match-history-page.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: "./match-history-page.component.scss"
})
export class MatchHistoryPageComponent implements OnInit {
  protected readonly loginUrl = LOGIN_URL;
  private readonly matchHistoryService = inject(MatchHistoryService);
  protected readonly authService = inject(AuthService);
  protected readonly serverHealthService = inject(ServerHealthService);
  private readonly router = inject(Router);

  protected readonly matches = signal<MatchHistorySummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly currentPage = signal(1);
  protected readonly limit = 20;
  protected readonly total = signal(0);
  protected readonly Math = Math;

  async ngOnInit(): Promise<void> {
    if (this.authService.isAuthenticated && this.serverHealthService.serverAvailable) {
      await this.loadMatches();
    } else {
      this.loading.set(false);
    }
  }

  protected async loadMatches(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    const offset = (this.currentPage() - 1) * this.limit;

    this.matchHistoryService.getMatchHistory(this.limit, offset).subscribe({
      next: (response) => {
        this.matches.set(response.matches);
        this.total.set(response.total);
        this.loading.set(false);
      },
      error: (err) => {
        console.error("Failed to load match history:", err);
        this.error.set("Failed to load match history. Please try again later.");
        this.loading.set(false);
      }
    });
  }

  protected getMapName(mapKey: string | null): string {
    const level = Object.values(ProbableWaffleLevels).find((l) => l.id.toString() === mapKey);
    return level?.name || "Unknown Map";
  }

  protected formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  }

  protected viewDetails(gameInstanceId: string): void {
    this.router.navigate(["/aota/match-details", gameInstanceId]);
  }

  protected async previousPage(): Promise<void> {
    if (this.currentPage() > 1) {
      this.currentPage.set(this.currentPage() - 1);
      await this.loadMatches();
    }
  }

  protected async nextPage(): Promise<void> {
    const maxPage = Math.ceil(this.total() / this.limit);
    if (this.currentPage() < maxPage) {
      this.currentPage.set(this.currentPage() + 1);
      await this.loadMatches();
    }
  }

  protected get hasMore(): boolean {
    return this.currentPage() * this.limit < this.total();
  }
}
