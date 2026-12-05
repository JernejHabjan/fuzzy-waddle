import { computed, signal } from "@angular/core";

const MAX_PORTRAIT_MOBILE_WIDTH = 768;

/** Tracks narrow portrait viewports so mobile players are prompted to rotate to landscape. */
export class LandscapePromptState {
  private readonly portraitMobile = signal(this.detectPortraitMobile());
  private readonly dismissed = signal(false);

  /** True while the viewport is mobile-sized portrait and the user has not dismissed the prompt. */
  readonly visible = computed(() => this.portraitMobile() && !this.dismissed());

  /** Re-evaluates viewport orientation on resize/orientationchange and clears dismissal once landscape. */
  refresh(): void {
    const portrait = this.detectPortraitMobile();
    this.portraitMobile.set(portrait);
    if (!portrait) this.dismissed.set(false);
  }

  /** Allows continuing in portrait if the user chooses not to rotate their device. */
  dismiss(): void {
    this.dismissed.set(true);
  }

  private detectPortraitMobile(): boolean {
    return window.innerWidth < window.innerHeight && window.innerWidth <= MAX_PORTRAIT_MOBILE_WIDTH;
  }
}
