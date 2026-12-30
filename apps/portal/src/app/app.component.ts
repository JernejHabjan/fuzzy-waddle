import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { PortalShellComponent } from "@fuzzy-waddle/platform-portal-shell";
import { PartyInviteToastsComponent } from "@fuzzy-waddle/probable-waffle-interface/social/party-invite-toasts.component";
import { ChatFloatComponent } from "./home/chat/chat-float/chat-float.component";
import { FriendsService } from "./social/friends.service";
import { GamePreloadProgressComponent } from "./home/game-preloading/game-preload-progress.component";

@Component({
  selector: "fuzzy-waddle-root",
  templateUrl: "./app.component.html",
  styleUrls: ["./app.component.scss"],
  host: AngularHost.contentFlexFullHeight,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PortalShellComponent, ChatFloatComponent, PartyInviteToastsComponent, GamePreloadProgressComponent]
})
export class AppComponent {
  constructor() {
    // Start presence for signed-in deep links as well as visits to the portal home.
    inject(FriendsService);
  }
}
