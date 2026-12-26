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
      const cleanup = () => {
        window.removeEventListener("pointerdown", unlockAudio);
        window.removeEventListener("touchstart", unlockAudio);
      };
      const unlockAudio = () => {
        const ctx = Howler.ctx;
        if (!ctx) {
          return;
        }
        if (ctx.state === "suspended") {
          void ctx
            .resume()
            .then(() => {
              if (Howler.ctx?.state === "running") {
                cleanup();
              }
            })
            .catch(() => undefined);
          return;
        }
        if (ctx.state === "running") {
          cleanup();
        }
      };
      window.addEventListener("pointerdown", unlockAudio, { passive: true });
      window.addEventListener("touchstart", unlockAudio, { passive: true });
      this.destroyRef.onDestroy(cleanup);
    }
  }
}
