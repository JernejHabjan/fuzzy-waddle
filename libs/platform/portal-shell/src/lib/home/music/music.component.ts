import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { RouterLink } from "@angular/router";

import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { MusicPlaybackService } from "./player/music-playback.service";
import { MUSIC_LIBRARY_PATH, MUSIC_TRACKS } from "../../portal-shell.tokens";

@Component({
  selector: "fuzzy-waddle-music",
  imports: [HomeNavComponent, RouterLink],
  templateUrl: "./music.component.html",
  styleUrl: "./music.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: AngularHost.contentFlexFullHeight
})
export class MusicComponent {
  protected readonly libraryUrl = `/${MUSIC_LIBRARY_PATH}`;
  protected readonly ost = inject(MUSIC_TRACKS);
  protected readonly playback = inject(MusicPlaybackService);
}
