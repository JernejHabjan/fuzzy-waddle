import type { MusicTrack } from "./music-track";

export const MUSIC_LIBRARY_PATH = "music";

export const CORE_MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    slug: "here-and-there",
    name: "Here and There",
    game: "Fly Squasher",
    note: "Kitchen-run tension with room to breathe between streaks.",
    path: "assets/fly-squasher/sound/ost/here-and-there.m4a",
    credit: { composer: "Manca Krivec Habjan", date: "2023-06-18", dateKind: "added" }
  },
  {
    slug: "its-an-adventure",
    name: "It's an Adventure",
    game: "Little Muncher",
    note: "Light-footed runner music for steady cake-chasing runs.",
    path: "assets/little-muncher/ost/its-an-adventure.m4a",
    credit: { composer: "Manca Krivec Habjan", date: "2023-06-18", dateKind: "added" }
  }
];
