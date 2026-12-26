import { mobileRoutes } from "./app.routes";

describe("mobileRoutes", () => {
  it("exposes the 4 mobile games and shell routes without AOTA or moderation", () => {
    const paths = mobileRoutes.map((route) => route.path);

    expect(paths).toContain("login");
    expect(paths).toContain("");
    expect(paths).toContain("profile");
    expect(paths).toContain("profile/:userId");
    expect(paths).toContain("music");
    expect(paths).toContain("attributions");
    expect(paths).toContain("little-muncher");
    expect(paths).toContain("fly-squasher");
    expect(paths).toContain("dungeon-crawler");
    expect(paths).toContain("trump-defense");
    expect(paths).not.toContain("aota");
    expect(paths).not.toContain("moderation");
    expect(paths.at(-1)).toBe("**");
  });
});
