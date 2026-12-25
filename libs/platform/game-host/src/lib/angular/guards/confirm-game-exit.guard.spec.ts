import { TestBed } from "@angular/core/testing";
import type { ActivatedRouteSnapshot, RouterStateSnapshot } from "@angular/router";
import { GameExitConfirmationService } from "../services/game-exit-confirmation.service";
import { confirmGameExit } from "./confirm-game-exit.guard";

describe("confirmGameExit", () => {
  const confirmation = { confirm: jest.fn() };
  const route = {} as ActivatedRouteSnapshot;
  const state = {} as RouterStateSnapshot;

  beforeEach(() => {
    confirmation.confirm.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: GameExitConfirmationService, useValue: confirmation }]
    });
  });

  it("allows navigation from an idle hub without prompting", () => {
    const result = TestBed.runInInjectionContext(() =>
      confirmGameExit({ hasActiveGame: () => false }, route, state, state)
    );
    expect(result).toBe(true);
    expect(confirmation.confirm).not.toHaveBeenCalled();
  });

  it.each([true, false])("passes the player's %s decision to the router", async (allowed) => {
    confirmation.confirm.mockResolvedValue(allowed);
    const result = TestBed.runInInjectionContext(() =>
      confirmGameExit({ hasActiveGame: () => true }, route, state, state)
    );
    await expect(result).resolves.toBe(allowed);
  });
});
