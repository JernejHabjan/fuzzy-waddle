import type { MusicTrack } from "@fuzzy-waddle/platform-portal-shell";

export const AOTA_MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    slug: "land-of-ice",
    name: "Land of Ice",
    game: "Probable Waffle",
    note: "Colder strategy atmosphere from the main tactics roster.",
    path: "assets/probable-waffle/ost/skaduwee/land-of-ice.mp3",
    credit: { composer: "Manca Krivec Habjan", date: "2026-07-17", dateKind: "added" }
  },
  {
    slug: "winter-tale",
    name: "Winter Tale",
    game: "Probable Waffle",
    note: "A calmer track from the broader Fuzzy Waddle music library.",
    path: "assets/probable-waffle/ost/skaduwee/winter-tale.mp3",
    credit: { composer: "Manca Krivec Habjan", date: "2026-07-17", dateKind: "added" }
  },
  {
    slug: "peaceful-spirit",
    name: "Peaceful Spirit",
    game: "Probable Waffle",
    path: "assets/probable-waffle/ost/skaduwee/peaceful-spirit.mp3",
    credit: { composer: "Manca Krivec Habjan", date: "2026-12-25", dateKind: "composed" }
  }
];
