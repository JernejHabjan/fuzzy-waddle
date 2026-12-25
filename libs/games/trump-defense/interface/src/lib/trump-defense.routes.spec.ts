import type { Routes } from "@angular/router";
import { trumpDefenseRoutes } from "./trump-defense.routes";

describe("trumpDefenseRoutes", () => {
  it("lazily loads the game at trump-defense", () => {
    const routes: Routes = trumpDefenseRoutes;

    expect(routes).toHaveLength(1);
    expect(routes[0]?.path).toBe("trump-defense");
    expect(typeof routes[0]?.loadComponent).toBe("function");
  });
});
