import { PORTAL_GAME_CATALOG, PORTAL_MUSIC_TRACKS } from "./portal.catalog";

describe("portal catalog", () => {
  it("lists all five portal games with Ashes of the Ancients first and Trump Defense featured", () => {
    expect(PORTAL_GAME_CATALOG.map((game) => game.route)).toEqual([
      "aota",
      "little-muncher",
      "fly-squasher",
      "dungeon-crawler",
      "trump-defense"
    ]);
    expect(PORTAL_GAME_CATALOG[0]?.inDevelopment).toBe(true);
    expect(PORTAL_GAME_CATALOG.find((game) => game.featured)?.route).toBe("trump-defense");
  });

  it("includes both core and Probable Waffle soundtrack tracks", () => {
    expect(PORTAL_MUSIC_TRACKS.map((track) => track.slug)).toEqual([
      "here-and-there",
      "its-an-adventure",
      "land-of-ice",
      "winter-tale",
      "peaceful-spirit"
    ]);
    expect(PORTAL_MUSIC_TRACKS.map((track) => track.name)).toEqual([
      "Here and There",
      "It's an Adventure",
      "Land of Ice",
      "Winter Tale",
      "Peaceful Spirit"
    ]);
  });
});
