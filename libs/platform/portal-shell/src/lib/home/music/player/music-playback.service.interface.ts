import type { Signal } from "@angular/core";
import type { MusicTrack } from "../../../music-track";

export interface MusicPlaybackServiceInterface {
  readonly audio: HTMLAudioElement;
  readonly track: Signal<MusicTrack | null>;
  readonly isPlaying: Signal<boolean>;
  readonly hasError: Signal<boolean>;
  readonly canPlayNext: boolean;
  play(track: MusicTrack): void;
  togglePlayback(): void;
  playNext(): void;
  close(): void;
}
