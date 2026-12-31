import { Component, inject, signal, type OnInit, ChangeDetectionStrategy } from "@angular/core";

import { environment } from "@fuzzy-waddle/environments/environment";
import { RouterLink } from "@angular/router";
import { TauriService } from "@fuzzy-waddle/platform-game-host/angular/services/tauri.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { AvatarProviderService } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service";
import { LOGIN_URL } from "@fuzzy-waddle/platform-identity/client/login/login.route";

// Restore desktop download links when packaged releases resume.
const desktopReleasesEnabled: boolean = false;

interface NavigatorWithUserAgentData {
  readonly userAgent?: string;
  readonly platform?: string;
  readonly userAgentData?: {
    readonly platform?: string;
    readonly mobile?: boolean;
  };
}

/** Returns true only on desktop Windows or Linux browsers (excluding Android, iOS, macOS, and ChromeOS). */
export function isDesktopDownloadSupported(
  nav: NavigatorWithUserAgentData | undefined = typeof navigator !== "undefined"
    ? (navigator as NavigatorWithUserAgentData)
    : undefined
): boolean {
  if (!nav) return false;

  const ua = nav.userAgent ?? "";
  if (/android|iphone|ipad|ipod|mobile|cros/i.test(ua)) {
    return false;
  }

  const uaData = nav.userAgentData;
  if (uaData?.mobile) {
    return false;
  }
  if (uaData?.platform) {
    return /^(windows|linux)$/i.test(uaData.platform);
  }

  const platform = nav.platform ?? "";
  const combined = `${platform} ${ua}`;
  if (/macintosh|mac os|darwin|macintel|macppc|mac68k/i.test(combined)) {
    return false;
  }
  return /\b(windows|win32|win64|wow64|linux|x11)\b/i.test(combined);
}

@Component({
  selector: "probable-waffle-main-menu-buttons",
  imports: [RouterLink],
  templateUrl: "./main-menu-buttons.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: "./main-menu-buttons.component.scss"
})
export class MainMenuButtonsComponent implements OnInit {
  protected readonly enabledInstantDemoGame = !environment.production;
  protected readonly enabledMultiplayer = true; // set to alpha in #606
  protected readonly enabledLoadGame = true;
  protected readonly enabledMatchHistory = true; // finished in #588
  protected readonly enabledCampaign = !environment.production;
  protected readonly enabledLearn = true;
  protected readonly enabledProgress = true; // finished in #414
  protected readonly enabledOptions = true;

  private readonly tauriService = inject(TauriService);
  protected readonly isTauri = this.tauriService.isTauri;
  protected readonly showDesktopDownload =
    desktopReleasesEnabled &&
    environment.production &&
    environment.distribution !== "itch-web" &&
    !this.isTauri &&
    isDesktopDownloadSupported();
  protected readonly authService = inject(AuthService);
  protected readonly avatarProviderService = inject(AvatarProviderService);
  protected readonly loginUrl = LOGIN_URL;
  protected readonly appVersion = signal<string>("");

  async ngOnInit(): Promise<void> {
    if (this.isTauri) {
      const version = await this.tauriService.getAppVersion();
      this.appVersion.set(version);
    }
  }

  protected quit(): void {
    // noinspection JSIgnoredPromiseFromCall
    this.tauriService.quit();
  }
}
