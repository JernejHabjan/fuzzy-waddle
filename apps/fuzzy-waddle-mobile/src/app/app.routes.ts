import type { Routes } from "@angular/router";
import { dungeonCrawlerRoutes } from "@fuzzy-waddle/dungeon-crawler-interface/dungeon-crawler.routes";
import { flySquasherRoutes } from "@fuzzy-waddle/fly-squasher-interface/fly-squasher.routes";
import { littleMuncherRoutes } from "@fuzzy-waddle/little-muncher-interface/little-muncher.routes";
import { buildPortalRoutes } from "@fuzzy-waddle/platform-portal-shell";
import { trumpDefenseRoutes } from "@fuzzy-waddle/trump-defense-interface/trump-defense.routes";

export const mobileRoutes: Routes = buildPortalRoutes({
  gameRoutes: [...littleMuncherRoutes, ...flySquasherRoutes, ...dungeonCrawlerRoutes, ...trumpDefenseRoutes]
});
