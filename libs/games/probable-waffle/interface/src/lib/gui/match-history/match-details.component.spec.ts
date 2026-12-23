import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { of } from "rxjs";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { MatchHistoryService } from "../../services/match-history.service";
import { MatchDetailsComponent } from "./match-details.component";

describe("MatchDetailsComponent", () => {
  let fixture: ComponentFixture<MatchDetailsComponent>;
  const auth = { isAuthenticated: true };
  const matchHistoryService = { getMatchDetails: jest.fn().mockReturnValue(of(null)) };

  beforeEach(async () => {
    jest.clearAllMocks();
    auth.isAuthenticated = true;
    await TestBed.configureTestingModule({
      imports: [MatchDetailsComponent],
      providers: [
        { provide: MatchHistoryService, useValue: matchHistoryService },
        { provide: AuthService, useValue: auth },
        { provide: ServerHealthService, useValue: { serverAvailable: true } },
        provideRouter([])
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(MatchDetailsComponent);
    fixture.componentRef.setInput("gameInstanceId", "game-1");
  });

  it("loads the requested match", () => {
    fixture.detectChanges();

    expect(matchHistoryService.getMatchDetails).toHaveBeenCalledWith("game-1");
  });
  it("links signed-out users to the sign-in page", () => {
    auth.isAuthenticated = false;
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('a[href="/login"]');
    expect(link?.textContent).toContain("Sign In");
  });

  it("shows one toolbar back link with match history as the fallback", () => {
    fixture.detectChanges();
    const links = fixture.nativeElement.querySelectorAll('nav a[href="/aota/match-history"]');
    expect(links).toHaveLength(1);
    expect(links[0].textContent).toContain("Back");
  });
});
