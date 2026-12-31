import { InjectionToken } from "@angular/core";
import { CORE_MUSIC_TRACKS } from "./core-music-tracks";

export { CORE_MUSIC_TRACKS, MUSIC_LIBRARY_PATH } from "./core-music-tracks";

export interface MusicTrack {
  /** Permanent public URL identifier, independent of title or audio filename. */
  slug: string;
  name: string;
  game: string;
  note?: string;
  path: string;
  credit?: { composer: string; date: string; dateKind: "added" | "composed" };
}

export const MUSIC_TRACKS = new InjectionToken<readonly MusicTrack[]>("MUSIC_TRACKS", {
  providedIn: "root",
  factory: () => CORE_MUSIC_TRACKS
});
