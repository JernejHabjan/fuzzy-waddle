import { signal } from "@angular/core";
import type { MusicPlaybackServiceInterface } from "./music-playback.service.interface";

export function createMusicPlaybackServiceStub(): MusicPlaybackServiceInterface {
  return {
    audio: document.createElement("audio"),
    track: signal(null).asReadonly(),
    isPlaying: signal(false).asReadonly(),
    hasError: signal(false).asReadonly(),
    canPlayNext: true,
    play: () => undefined,
    togglePlayback: () => undefined,
    playNext: () => undefined,
    close: () => undefined
  };
}
