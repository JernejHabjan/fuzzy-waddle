import { LOGIN_URL } from "@fuzzy-waddle/platform-identity/client/login/login.route";
import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { MatchmakingComponent } from "./matchmaking/matchmaking.component";
import { HostComponent } from "./host/host.component";
import { LobbiesComponent } from "./lobbies/lobbies.component";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { RouterLink } from "@angular/router";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";

@Component({
  selector: "probable-waffle-online",
  templateUrl: "./online.component.html",
  styleUrls: ["./online.component.scss"],
  standalone: true,
  imports: [MatchmakingComponent, HostComponent, LobbiesComponent, HomeNavComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  host: AngularHost.contentFlexFullHeight
})
export class OnlineComponent {
  protected readonly loginUrl = LOGIN_URL;
  protected selectedTab: string = "join";
  protected selectedMode: "custom" | "matchmaking" | null = null;
  protected readonly serverHealthService = inject(ServerHealthService);
  protected readonly authService = inject(AuthService);

  protected selectTab(tab: string) {
    this.selectedTab = tab;
  }

  protected selectMode(mode: "custom" | "matchmaking") {
    this.selectedMode = mode;
  }
}
