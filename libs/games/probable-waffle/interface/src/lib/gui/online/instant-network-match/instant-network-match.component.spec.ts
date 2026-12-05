import { provideRouter } from "@angular/router";
import { provideZonelessChangeDetection } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { InstantNetworkMatchComponent } from "./instant-network-match.component";
import { matchmakingServiceStub } from "../matchmaking/matchmaking.service.stub";
import { MatchmakingService } from "../matchmaking/matchmaking.service";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { serverHealthServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service.stub";

describe("InstantNetworkMatchComponent", () => {
  let component: InstantNetworkMatchComponent;
  let fixture: ComponentFixture<InstantNetworkMatchComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InstantNetworkMatchComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: MatchmakingService,
          useValue: matchmakingServiceStub
        },
        {
          provide: ServerHealthService,
          useValue: serverHealthServiceStub
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(InstantNetworkMatchComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("renders an asynchronous server health failure", async () => {
    jest.spyOn(serverHealthServiceStub, "serverUnavailable", "get").mockReturnValueOnce(true);
    await component.ngOnInit();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("Server is unavailable");
  });
});
