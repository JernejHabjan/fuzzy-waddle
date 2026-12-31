import {
  ChangeDetectorRef,
  Component,
  computed,
  inject,
  signal,
  type OnInit,
  ChangeDetectionStrategy
} from "@angular/core";
import { DatePipe } from "@angular/common";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { environment } from "@fuzzy-waddle/environments/environment";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";

import { Router, RouterLink } from "@angular/router";
import { HomePageNavComponent } from "./home-page-nav/home-page-nav.component";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { faCopyright, faDownload, faMusic, faShieldHalved } from "@fortawesome/free-solid-svg-icons";
import { AppUserRole } from "@fuzzy-waddle/platform-database-schema";
import { isTauri } from "@fuzzy-waddle/platform-game-host/tauri";
import { ModerationAccessService } from "@fuzzy-waddle/platform-identity/client/profile-data/moderation-access.service";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import {
  type DisplayGame,
  GAME_CATALOG,
  PORTAL_ANDROID_DOWNLOAD_URL,
  PORTAL_MODERATION_SUMMARY
} from "../../portal-shell.tokens";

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
  protected readonly faDownload = faDownload;
  protected readonly environment = environment;
  protected readonly repositoryUrl = "https://github.com/JernejHabjan/fuzzy-waddle";
  private readonly configuredAndroidDownloadUrl = inject(PORTAL_ANDROID_DOWNLOAD_URL, { optional: true });
  protected readonly androidDownloadUrl: string | null = this.resolveAndroidDownloadUrl();
  protected pendingModerationCount = 0;
  protected isModerator = false;
  private readonly profileAccess = signal({ isBanned: false, bannedUntil: null as string | null });
  private readonly liveAccess = inject(ModerationAccessService).access;
  protected readonly isBanned = computed(() => (this.liveAccess() ?? this.profileAccess()).isBanned);
  protected readonly bannedUntil = computed(() => (this.liveAccess() ?? this.profileAccess()).bannedUntil);
  protected moderationNote: string | null = null;
  private readonly router = inject(Router);
  /** Only expose catalog games whose route is actually registered in this app build. */
  readonly displayGames: readonly DisplayGame[] = this.resolveAvailableGames(inject(GAME_CATALOG));

  protected get featuredGame(): DisplayGame | undefined {
    return this.displayGames.find((g) => g.featured) ?? this.displayGames[0];
  }

  private resolveAvailableGames(catalog: readonly DisplayGame[]): readonly DisplayGame[] {
    const registeredPaths = new Set(
      this.router.config.map((route) => route.path).filter((path): path is string => Boolean(path))
    );
    if (registeredPaths.size === 0) {
      return catalog;
    }
    return catalog.filter((game) => registeredPaths.has(game.route));
  }

  private resolveAndroidDownloadUrl(): string | null {
    if (!this.configuredAndroidDownloadUrl || isTauri() || typeof navigator === "undefined") {
      return null;
    }
    return /Android/i.test(navigator.userAgent ?? "") ? this.configuredAndroidDownloadUrl : null;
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
      this.profileAccess.set({ isBanned: profile?.isBanned ?? false, bannedUntil: profile?.bannedUntil ?? null });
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
