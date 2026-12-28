import { InjectionToken } from "@angular/core";

export interface MusicTrack {
  name: string;
  game: string;
  note: string;
  path: string;
}

export const CORE_MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    name: "Here and There",
    game: "Fly Squasher",
    note: "Kitchen-run tension with room to breathe between streaks.",
    path: "assets/fly-squasher/sound/ost/here-and-there.m4a"
  },
  {
    name: "It's an Adventure",
    game: "Little Muncher",
    note: "Light-footed runner music for steady cake-chasing runs.",
    path: "assets/little-muncher/ost/its-an-adventure.m4a"
  }
];

export const MUSIC_TRACKS = new InjectionToken<readonly MusicTrack[]>("MUSIC_TRACKS", {
  providedIn: "root",
  factory: () => CORE_MUSIC_TRACKS
});
