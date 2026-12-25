import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { of } from "rxjs";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { MatchHistoryService } from "../../services/match-history.service";
import { MatchHistoryPageComponent } from "./match-history-page.component";

describe("MatchHistoryPageComponent", () => {
  let fixture: ComponentFixture<MatchHistoryPageComponent>;
  const auth = { isAuthenticated: true };
  const matchHistoryService = {
    getMatchHistory: jest.fn().mockReturnValue(of({ matches: [], total: 0 }))
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    auth.isAuthenticated = true;
    await TestBed.configureTestingModule({
      imports: [MatchHistoryPageComponent],
      providers: [
        { provide: MatchHistoryService, useValue: matchHistoryService },
        { provide: AuthService, useValue: auth },
        { provide: ServerHealthService, useValue: { serverAvailable: true } },
        provideRouter([])
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(MatchHistoryPageComponent);
  });

  it("loads the first page of match history", () => {
    fixture.detectChanges();

    expect(matchHistoryService.getMatchHistory).toHaveBeenCalledWith(20, 0);
  });
  it("links signed-out users to the sign-in page", () => {
    auth.isAuthenticated = false;
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('a[href="/login"]');
    expect(link?.textContent).toContain("Sign In");
    expect(fixture.nativeElement.querySelector('a[href="/aota"]')?.textContent).toContain("Back");
    expect(fixture.nativeElement.textContent).not.toContain("Back to Menu");
  });
});
