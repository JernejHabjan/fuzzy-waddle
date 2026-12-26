import { computed, signal } from "@angular/core";

const MAX_LANDSCAPE_MOBILE_HEIGHT = 520;

/** Tracks short landscape viewports so mobile players are prompted to rotate to portrait. */
export class PortraitPromptState {
  private readonly landscapeMobile = signal(this.detectLandscapeMobile());
  private readonly dismissed = signal(false);

  /** True while the viewport is mobile-sized landscape and the user has not dismissed the prompt. */
  readonly visible = computed(() => this.landscapeMobile() && !this.dismissed());

  /** Re-evaluates viewport orientation on resize/orientationchange and clears dismissal once portrait. */
  refresh(): void {
    const landscape = this.detectLandscapeMobile();
    this.landscapeMobile.set(landscape);
    if (!landscape) this.dismissed.set(false);
  }

  /** Allows continuing in landscape if the user chooses not to rotate their device. */
  dismiss(): void {
    this.dismissed.set(true);
  }

  private detectLandscapeMobile(): boolean {
    return window.innerWidth > window.innerHeight && window.innerHeight <= MAX_LANDSCAPE_MOBILE_HEIGHT;
  }
}
