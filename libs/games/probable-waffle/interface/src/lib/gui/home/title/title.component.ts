import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from "@angular/core";
import { AotaLogoComponent, type AotaLogoVariant } from "../aota-logo/aota-logo.component";

const COMPACT_LOGO_MEDIA_QUERY = "(max-width: 640px)";

/** Displays the AOTA pixel-art emblem above the home page title and tagline. */
@Component({
  selector: "probable-waffle-title",
  imports: [AotaLogoComponent],
  templateUrl: "./title.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: "./title.component.scss"
})
export class TitleComponent {
  /** Switches between wide (`normal`) and compact (`condensed`) AOTA logo variants by viewport width. */
  protected readonly logoVariant = signal<AotaLogoVariant>("normal");

  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      const mediaQuery = window.matchMedia(COMPACT_LOGO_MEDIA_QUERY);
      const syncVariant = (matches: boolean) => {
        this.logoVariant.set(matches ? "condensed" : "normal");
      };
      syncVariant(mediaQuery.matches);

      const listener = (event: MediaQueryListEvent) => syncVariant(event.matches);
      if (typeof mediaQuery.addEventListener === "function") {
        mediaQuery.addEventListener("change", listener);
        this.destroyRef.onDestroy(() => mediaQuery.removeEventListener("change", listener));
      }
    }
  }
}
