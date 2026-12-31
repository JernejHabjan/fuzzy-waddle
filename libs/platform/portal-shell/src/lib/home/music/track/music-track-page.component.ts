import { ChangeDetectionStrategy, Component, computed, inject, input } from "@angular/core";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { MUSIC_LIBRARY_PATH, type MusicTrack } from "../../../music-track";
import { MusicPlaybackService } from "../player/music-playback.service";

@Component({
  selector: "fuzzy-waddle-music-track-page",
  imports: [HomeNavComponent],
  templateUrl: "./music-track-page.component.html",
  styleUrl: "./music-track-page.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MusicTrackPageComponent {
  readonly track = input.required<MusicTrack>();
  protected readonly libraryUrl = `/${MUSIC_LIBRARY_PATH}`;
  private readonly playback = inject(MusicPlaybackService);
  private readonly isActiveTrack = computed(() => this.playback.track()?.slug === this.track().slug);
  protected readonly isPlaying = computed(() => this.isActiveTrack() && this.playback.isPlaying());
  protected readonly gameTheme = computed(() =>
    this.track()
      .game.toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
  );

  protected toggleTrack(): void {
    if (this.isActiveTrack()) {
      this.playback.togglePlayback();
    } else {
      this.playback.play(this.track());
    }
  }
}
