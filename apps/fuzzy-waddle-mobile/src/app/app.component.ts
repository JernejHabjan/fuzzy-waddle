import { ChangeDetectionStrategy, Component, DestroyRef, inject } from "@angular/core";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { PortalShellComponent } from "@fuzzy-waddle/platform-portal-shell";
import { Howler } from "howler";

@Component({
  selector: "fuzzy-waddle-mobile-root",
  templateUrl: "./app.component.html",
  styleUrls: ["./app.component.scss"],
  host: AngularHost.contentFlexFullHeight,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PortalShellComponent]
})
export class AppComponent {
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    if (typeof window !== "undefined") {
      const unlockAudio = () => {
        if (Howler.ctx && Howler.ctx.state === "suspended") {
          void Howler.ctx.resume().catch(() => undefined);
        }
      };
      window.addEventListener("pointerdown", unlockAudio, { passive: true, once: true });
      window.addEventListener("touchstart", unlockAudio, { passive: true, once: true });
      this.destroyRef.onDestroy(() => {
        window.removeEventListener("pointerdown", unlockAudio);
        window.removeEventListener("touchstart", unlockAudio);
      });
    }
  }
}
