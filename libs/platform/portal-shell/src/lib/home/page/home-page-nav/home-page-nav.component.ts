import { NgComponentOutlet } from "@angular/common";
import { Component, DestroyRef, inject, signal, type OnInit, type Type, ChangeDetectionStrategy } from "@angular/core";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { LOGIN_URL } from "@fuzzy-waddle/platform-identity/client/login/login.route";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { RouterLink } from "@angular/router";
import { AvatarProviderService } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import { getRoleIcon, getRoleLabel } from "@fuzzy-waddle/platform-identity/client/utils/app-role-presentation";
import type { CurrentUserProfileDto } from "@fuzzy-waddle/platform-identity";
import { PORTAL_NAV_EXTRA_COMPONENTS } from "../../../portal-shell.tokens";

@Component({
  selector: "fuzzy-waddle-home-page-nav",
  templateUrl: "./home-page-nav.component.html",
  styleUrls: ["./home-page-nav.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FaIconComponent, HomeNavComponent, RouterLink, NgComponentOutlet]
})
export class HomePageNavComponent implements OnInit {
  protected readonly loginUrl = LOGIN_URL;
  protected readonly getRoleIcon = getRoleIcon;
  protected readonly getRoleLabel = getRoleLabel;
  protected currentUserProfile: CurrentUserProfileDto | null = null;
  protected readonly extraNavComponents = signal<readonly Type<unknown>[]>([]);
  private readonly extraNavComponentLoaders = inject(PORTAL_NAV_EXTRA_COMPONENTS, { optional: true }) ?? [];
  private readonly destroyRef = inject(DestroyRef);
  private destroyed = false;

  protected readonly authService = inject(AuthService);
  protected readonly avatarProviderService = inject(AvatarProviderService);
  protected readonly currentUserProfileService = inject(CurrentUserProfileService);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
    });
  }

  async ngOnInit(): Promise<void> {
    const extraComponentsPromise = this.loadExtraNavComponents();
    if (!this.authService.isAuthenticated) {
      this.currentUserProfile = null;
      await extraComponentsPromise;
      return;
    }

    const [profile] = await Promise.all([
      this.currentUserProfileService.getCurrentUserProfile(),
      extraComponentsPromise
    ]);
    if (!this.destroyed) {
      this.currentUserProfile = profile;
    }
  }

  private async loadExtraNavComponents(): Promise<void> {
    if (!this.extraNavComponentLoaders.length) {
      return;
    }
    const results = await Promise.allSettled(this.extraNavComponentLoaders.map((load) => load()));
    if (this.destroyed) {
      return;
    }
    const loaded = results
      .filter((result): result is PromiseFulfilledResult<Type<unknown>> => result.status === "fulfilled")
      .map((result) => result.value);
    this.extraNavComponents.set(loaded);
  }
}
