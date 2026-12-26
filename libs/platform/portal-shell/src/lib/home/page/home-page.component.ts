import { ChangeDetectorRef, Component, inject, type OnInit, ChangeDetectionStrategy } from "@angular/core";
import { DatePipe } from "@angular/common";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { environment } from "@fuzzy-waddle/environments/environment";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";

import { RouterLink } from "@angular/router";
import { HomePageNavComponent } from "./home-page-nav/home-page-nav.component";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { faCopyright, faMusic, faShieldHalved } from "@fortawesome/free-solid-svg-icons";
import { AppUserRole } from "@fuzzy-waddle/platform-database-schema";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import { type DisplayGame, GAME_CATALOG, PORTAL_MODERATION_SUMMARY } from "../../portal-shell.tokens";

@Component({
  templateUrl: "./home-page.component.html",
  styleUrls: ["./home-page.component.scss"],
  imports: [RouterLink, HomePageNavComponent, FaIconComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  host: AngularHost.contentFlexFullHeight
})
export class HomePageComponent implements OnInit {
  protected readonly faMusic = faMusic;
  protected readonly faCopyright = faCopyright;
  protected readonly faShieldHalved = faShieldHalved;
  protected readonly environment = environment;
  protected readonly repositoryUrl = "https://github.com/JernejHabjan/fuzzy-waddle";
  protected pendingModerationCount = 0;
  protected isModerator = false;
  protected isBanned = false;
  protected bannedUntil: string | null = null;
  protected moderationNote: string | null = null;
  readonly displayGames: readonly DisplayGame[] = inject(GAME_CATALOG);

  protected get featuredGame(): DisplayGame | undefined {
    return this.displayGames.find((g) => g.featured) ?? this.displayGames[0];
  }

  protected readonly authService = inject(AuthService);
  protected readonly serverHealthService = inject(ServerHealthService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly moderationSummary = inject(PORTAL_MODERATION_SUMMARY, { optional: true });
  private readonly currentUserProfileService = inject(CurrentUserProfileService);

  async ngOnInit(): Promise<void> {
    if (!this.authService.isAuthenticated) {
      return;
    }

    try {
      const profile = await this.currentUserProfileService.getCurrentUserProfile();
      this.isBanned = profile?.isBanned ?? false;
      this.bannedUntil = profile?.bannedUntil ?? null;
      this.moderationNote = profile?.moderationNote ?? null;
      this.isModerator =
        !!this.moderationSummary &&
        !!profile &&
        !profile.isBanned &&
        (profile.role === AppUserRole.Moderator || profile.role === AppUserRole.Admin);
      this.cdr.markForCheck();
      if (!this.isModerator || !this.moderationSummary) {
        return;
      }

      const summary = await this.moderationSummary.getSummary();
      this.pendingModerationCount = summary.pendingReportCount;
    } catch {
      this.isModerator = false;
    } finally {
      this.cdr.markForCheck();
    }
  }
}
