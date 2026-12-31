import { DestroyRef, DOCUMENT, Injectable, inject, signal } from "@angular/core";
import { MUSIC_TRACKS, type MusicTrack } from "../../../music-track";
import type { MusicPlaybackServiceInterface } from "./music-playback.service.interface";

/** Owns one soundtrack media element for the portal's lifetime so route changes don't interrupt it. */
@Injectable({ providedIn: "root" })
export class MusicPlaybackService implements MusicPlaybackServiceInterface {
  readonly audio = inject(DOCUMENT).createElement("audio");
  private readonly tracks = inject(MUSIC_TRACKS);
  private readonly activeTrack = signal<MusicTrack | null>(null);
  private readonly playbackError = signal(false);
  private readonly playing = signal(false);
  readonly isPlaying = this.playing.asReadonly();
  readonly track = this.activeTrack.asReadonly();
  readonly hasError = this.playbackError.asReadonly();
  readonly canPlayNext = this.tracks.length > 1;

  /** Invalidates late play rejections from a previous track or an intentional stop. */
  private playAttempt = 0;

  constructor() {
    this.audio.controls = true;
    this.audio.preload = "none";
    const listeners = new AbortController();
    const syncPlaying = () => this.playing.set(!this.audio.paused && !this.audio.ended);
    for (const event of ["play", "pause", "ended", "emptied"]) {
      this.audio.addEventListener(event, syncPlaying, { signal: listeners.signal });
    }
    this.audio.addEventListener("playing", () => this.playbackError.set(false), { signal: listeners.signal });
    this.audio.addEventListener(
      "error",
      () => {
        if (this.track() && this.audio.error) this.playbackError.set(true);
      },
      { signal: listeners.signal }
    );
    inject(DestroyRef).onDestroy(() => {
      listeners.abort();
      this.close();
    });
  }

  play(track: MusicTrack): void {
    const attempt = ++this.playAttempt;
    if (this.track()?.path !== track.path) {
      this.activeTrack.set(track);
      this.audio.src = track.path;
    }
    this.playbackError.set(false);
    void this.audio.play().catch((error: unknown) => {
      const wasInterrupted = error instanceof DOMException && error.name === "AbortError";
      if (this.playAttempt === attempt && !wasInterrupted) this.playbackError.set(true);
    });
  }

  togglePlayback(): void {
    const track = this.track();
    if (!track) return;
    if (this.audio.paused || this.audio.ended) this.play(track);
    else this.audio.pause();
  }

  playNext(): void {
    const alternatives = this.tracks.filter(({ path }) => path !== this.track()?.path);
    const next = alternatives[Math.floor(Math.random() * alternatives.length)];
    if (next) this.play(next);
  }

  close(): void {
    if (!this.track()) return;
    this.playAttempt++;
    this.activeTrack.set(null);
    this.playing.set(false);
    this.playbackError.set(false);
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
  }
}
