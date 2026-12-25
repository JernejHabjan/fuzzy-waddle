import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { Router } from "@angular/router";
import { AuthService } from "../../auth/auth.service";

import { HomeNavComponent } from "../../home-nav/home-nav.component";

@Component({
  selector: "fuzzy-waddle-profile-nav",
  templateUrl: "./profile-nav.component.html",
  styleUrls: ["./profile-nav.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [HomeNavComponent]
})
export class ProfileNavComponent {
  protected readonly authService = inject(AuthService);
  protected readonly router = inject(Router);

  protected get backFallback(): string {
    return this.router.url.startsWith("/aota/") ? "/aota" : "/";
  }

  async toHome() {
    await this.router.navigate(["/"]);
  }

  async signOut() {
    await this.authService.signOut();
    await this.toHome();
  }
}
