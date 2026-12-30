import { ChangeDetectionStrategy, Component, inject } from "@angular/core";

import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { MusicPlaybackService } from "./player/music-playback.service";
import { MUSIC_TRACKS } from "../../portal-shell.tokens";

@Component({
  selector: "fuzzy-waddle-music",
  imports: [HomeNavComponent],
  templateUrl: "./music.component.html",
  styleUrl: "./music.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: AngularHost.contentFlexFullHeight
})
export class MusicComponent {
  protected readonly ost = inject(MUSIC_TRACKS);
  protected readonly playback = inject(MusicPlaybackService);
}
