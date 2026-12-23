import { Component, type OnInit, viewChild, ChangeDetectionStrategy } from "@angular/core";

import { HomeBackgroundEffectComponent } from "./home-background-effect/home-background-effect.component";
import { MainMenuButtonsComponent } from "./main-menu-buttons/main-menu-buttons.component";
import { TitleComponent } from "./title/title.component";
import { BannerComponent } from "./banner/banner.component";
import { ModalComponent } from "@fuzzy-waddle/platform-game-host/angular/components/modal/modal.component";
import { type ModalConfig } from "@fuzzy-waddle/platform-game-host/angular/components/modal/modal-config";
import { isTauri } from "@fuzzy-waddle/platform-game-host/tauri";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";

@Component({
  templateUrl: "./home.component.html",
  styleUrls: ["./home.component.scss"],
  imports: [
    HomeBackgroundEffectComponent,
    HomeNavComponent,
    MainMenuButtonsComponent,
    TitleComponent,
    BannerComponent,
    ModalComponent
  ],
  changeDetection: ChangeDetectionStrategy.Eager
})
export class HomeComponent implements OnInit {
  protected readonly isTauri = isTauri;
  private readonly mobileWarningModal = viewChild<ModalComponent>("mobileWarningModal");

  private readonly MOBILE_WARNING_DISMISSED_KEY = "aota_mobile_warning_dismissed";

  get isLargeScreen(): boolean {
    return window.innerWidth >= 1200;
  }

  ngOnInit(): void {
    this.showMobileWarningIfNeeded();
  }

  protected get mobileWarningConfig(): ModalConfig {
    return {
      modalTitle: "Desktop Recommended",
      closeButtonLabel: "I Understand",
      windowClass: "aota-mobile-warning-modal",
      hideDismissButton: () => true,
      onClose: () => {
        sessionStorage.setItem(this.MOBILE_WARNING_DISMISSED_KEY, "true");
        return true;
      }
    };
  }

  private showMobileWarningIfNeeded(): void {
    if (this.isMobileDevice() && !this.hasSeenMobileWarning()) {
      // Use setTimeout to ensure the view is initialized
      setTimeout(() => {
        this.mobileWarningModal()?.open();
      }, 0);
    }
  }

  private isMobileDevice(): boolean {
    // Check using multiple methods for better detection
    const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;

    // Check for mobile keywords in user agent
    const mobileRegex = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i;
    const isMobileUserAgent = mobileRegex.test(userAgent.toLowerCase());

    // Check for touch capability and small screen
    const isTouchDevice = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    const isSmallScreen = window.innerWidth <= 768;

    return isMobileUserAgent || (isTouchDevice && isSmallScreen);
  }

  private hasSeenMobileWarning(): boolean {
    return sessionStorage.getItem(this.MOBILE_WARNING_DISMISSED_KEY) === "true";
  }
}
