import { ChangeDetectorRef, Component, inject, type OnInit, ChangeDetectionStrategy } from "@angular/core";
import { DatePipe } from "@angular/common";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { environment } from "@fuzzy-waddle/environments/environment";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";

import { ChatFloatComponent } from "../chat/chat-float/chat-float.component";
import { RouterLink } from "@angular/router";
import { HomePageNavComponent } from "./home-page-nav/home-page-nav.component";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { faCopyright, faMusic, faShieldHalved } from "@fortawesome/free-solid-svg-icons";
import { AppUserRole } from "@fuzzy-waddle/platform-database-schema";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import { ModerationService } from "../../data-access/moderation/moderation.service";

export type DisplayGame = {
  name: string;
  description: string;
  image: string;
  bannerImage: string;
  imageIsIcon?: boolean;
  route: string;
  inDevelopment?: boolean;
};

@Component({
  templateUrl: "./home-page.component.html",
  styleUrls: ["./home-page.component.scss"],
  imports: [ChatFloatComponent, RouterLink, HomePageNavComponent, FaIconComponent, DatePipe],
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
  private readonly currentlyFeaturedGame = "trump-defense";
  displayGames: DisplayGame[] = [
    {
      name: "Ashes of the Ancients",
      description: "A real-time strategy game",
      image: "probable-waffle.webp",
      bannerImage: "probable-waffle-banner.webp",
      route: "aota",
      inDevelopment: true
    },
    {
      name: "Little Muncher",
      description: "Infinite scroller",
      image: "little-muncher.webp",
      bannerImage: "probable-waffle-banner.webp",
      route: "little-muncher"
    },
    {
      name: "Fly Squasher",
      description: "Squash dem bugs",
      image: "fly-squasher.webp",
      bannerImage: "fly-squasher-banner.webp",
      route: "fly-squasher"
    },
    {
      name: "The Market Below",
      description: "Three market stalls have vanished. The well is taking orders. Grab your lunch and go downstairs.",
      image: "dungeon-crawler.webp",
      bannerImage: "dungeon-crawler-banner.webp",
      route: "dungeon-crawler"
    },
    {
      name: "Trump Defense 2016",
      description: "Build towers and raise the wall to prevent invaders from entering the country",
      image: "trump-defense.webp",
      imageIsIcon: true,
      bannerImage: "trump-defense.webp",
      route: "trump-defense"
    }
  ];

  protected get featuredGame(): DisplayGame {
    return this.displayGames.find((g) => g.route === this.currentlyFeaturedGame)!;
  }

  protected readonly authService = inject(AuthService);
  protected readonly serverHealthService = inject(ServerHealthService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly moderationService = inject(ModerationService);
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
        !!profile &&
        !profile.isBanned &&
        (profile.role === AppUserRole.Moderator || profile.role === AppUserRole.Admin);
      this.cdr.markForCheck();
      if (!this.isModerator) {
        return;
      }

      const summary = await this.moderationService.getSummary();
      this.pendingModerationCount = summary.pendingReportCount;
    } catch {
      this.isModerator = false;
    } finally {
      this.cdr.markForCheck();
    }
  }
}
