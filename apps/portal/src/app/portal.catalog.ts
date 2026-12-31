import {
  CORE_GAME_CATALOG,
  CORE_MUSIC_TRACKS,
  type DisplayGame,
  type MusicTrack
} from "@fuzzy-waddle/platform-portal-shell";

export const PORTAL_GAME_CATALOG: readonly DisplayGame[] = [
  {
    name: "Ashes of the Ancients",
    description: "A real-time strategy game",
    image: "probable-waffle.webp",
    bannerImage: "probable-waffle-banner.webp",
    route: "aota",
    inDevelopment: true
  },
  ...CORE_GAME_CATALOG.map((game) =>
    game.route === "little-muncher" ? { ...game, bannerImage: "probable-waffle-banner.webp" } : game
  )
];

export const PORTAL_MUSIC_TRACKS: readonly MusicTrack[] = [
  ...CORE_MUSIC_TRACKS,
  {
    name: "Land of Ice",
    game: "Probable Waffle",
    note: "Colder strategy atmosphere from the main tactics roster.",
    path: "assets/probable-waffle/ost/skaduwee/land-of-ice.mp3",
    credit: { composer: "Manca Krivec Habjan", date: "2026-07-17", dateKind: "added" }
  },
  {
    name: "Winter Tale",
    game: "Probable Waffle",
    note: "A calmer track from the broader Fuzzy Waddle music library.",
    path: "assets/probable-waffle/ost/skaduwee/winter-tale.mp3",
    credit: { composer: "Manca Krivec Habjan", date: "2026-07-17", dateKind: "added" }
  },
  {
    name: "Peaceful Spirit",
    game: "Probable Waffle",
    path: "assets/probable-waffle/ost/skaduwee/peaceful-spirit.mp3",
    credit: { composer: "Manca Krivec Habjan", date: "2026-12-25", dateKind: "composed" }
  }
];
