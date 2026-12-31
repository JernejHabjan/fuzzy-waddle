import {
  CORE_GAME_CATALOG,
  CORE_MUSIC_TRACKS,
  type DisplayGame,
  type MusicTrack
} from "@fuzzy-waddle/platform-portal-shell";
import { AOTA_MUSIC_TRACKS } from "./aota-music-tracks";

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

export const PORTAL_MUSIC_TRACKS: readonly MusicTrack[] = [...CORE_MUSIC_TRACKS, ...AOTA_MUSIC_TRACKS];
