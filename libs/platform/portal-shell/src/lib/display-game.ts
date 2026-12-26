import { InjectionToken } from "@angular/core";

export interface DisplayGame {
  name: string;
  description: string;
  image: string;
  bannerImage: string;
  imageIsIcon?: boolean;
  route: string;
  inDevelopment?: boolean;
  featured?: boolean;
}

export const CORE_GAME_CATALOG: readonly DisplayGame[] = [
  {
    name: "Little Muncher",
    description: "Infinite scroller",
    image: "little-muncher.webp",
    bannerImage: "little-muncher-banner.webp",
    route: "little-muncher"
  },
  {
    name: "Fly Squasher",
    description: "Squash dem bugs",
    image: "fly-squasher.webp",
    bannerImage: "fly-squasher-banner.webp",
    route: "fly-squasher"
  },
  {
    name: "The Market Below",
    description: "Three market stalls have vanished. The well is taking orders. Grab your lunch and go downstairs.",
    image: "dungeon-crawler.webp",
    bannerImage: "dungeon-crawler-banner.webp",
    route: "dungeon-crawler"
  },
  {
    name: "Trump Defense 2016",
    description: "Build towers and raise the wall to prevent invaders from entering the country",
    image: "trump-defense.webp",
    imageIsIcon: true,
    bannerImage: "trump-defense.webp",
    route: "trump-defense",
    featured: true
  }
];

export const GAME_CATALOG = new InjectionToken<readonly DisplayGame[]>("GAME_CATALOG", {
  providedIn: "root",
  factory: () => CORE_GAME_CATALOG
});
