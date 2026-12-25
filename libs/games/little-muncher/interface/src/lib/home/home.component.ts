import { Component, inject, output, ChangeDetectionStrategy } from "@angular/core";
import {
  type HillData,
  type LittleMuncherGameCreate,
  LittleMuncherHillEnum,
  LittleMuncherHills
} from "@fuzzy-waddle/little-muncher-protocol";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { LOGIN_URL } from "@fuzzy-waddle/platform-identity/client/login/login.route";
import { KeyValuePipe } from "@angular/common";
import { SpectateComponent } from "./spectate/spectate.component";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { RouterLink } from "@angular/router";

@Component({
  selector: "little-muncher-home",
  templateUrl: "./home.component.html",
  styleUrls: ["./home.component.scss"],
  imports: [SpectateComponent, HomeNavComponent, KeyValuePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  host: AngularHost.contentFlexFullHeight
})
export class HomeComponent {
  protected readonly loginUrl = LOGIN_URL;
  protected readonly LittleMuncherHills = LittleMuncherHills;
  protected readonly hillCount = Object.keys(LittleMuncherHills).length;
  protected readonly featureList = [
    "Dash through cake-heavy lanes built around different hill routes.",
    "Swap between shorter and longer runs with different pacing.",
    "Jump into spectator rooms or save leaderboard attempts when the server is online."
  ];
  readonly startLevel = output<LittleMuncherGameCreate>();
  protected readonly serverHealthService = inject(ServerHealthService);
  protected readonly authService = inject(AuthService);

  climbOn(hillKey: unknown) {
    this.startLevel.emit({
      level: { hill: hillKey as LittleMuncherHillEnum },
      player_ids: [this.authService.userId as string]
    });
  }

  getHillName = (hill: HillData) => hill.name + " " + hill.height + "m";
}
