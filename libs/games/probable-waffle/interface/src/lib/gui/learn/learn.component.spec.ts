import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap, provideRouter } from "@angular/router";
import { BehaviorSubject } from "rxjs";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { AvatarProviderService } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service";
import { AtlasService } from "../../services/atlas/atlas.service";
import { atlasServiceStub } from "../../services/atlas/atlas.service.stub";
import { LearnComponent } from "./learn.component";

describe("LearnComponent", () => {
  let fixture: ComponentFixture<LearnComponent>;
  let component: LearnComponent;
  let queryParams$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    queryParams$ = new BehaviorSubject(convertToParamMap({}));

    await TestBed.configureTestingModule({
      imports: [LearnComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParams$.asObservable(),
            snapshot: { queryParamMap: queryParams$.value }
          }
        },
        { provide: AtlasService, useValue: atlasServiceStub },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: false,
            processing: null,
            userId: null,
            fullName: null
          }
        },
        { provide: AvatarProviderService, useValue: { getAvatar: jest.fn() } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(LearnComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("creates and renders Tivara overview by default", () => {
    expect(component).toBeTruthy();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain("Learn & Codex");
    expect(host.textContent).toContain("Tivara");
    expect(host.textContent).toContain("Sandhold");
  });

  it("switches factions between Tivara and Skaduwee", () => {
    const host: HTMLElement = fixture.nativeElement;
    const skaduweeBtn = Array.from(host.querySelectorAll<HTMLButtonElement>(".faction-pill")).find((btn) =>
      btn.textContent?.includes("Skaduwee")
    );
    expect(skaduweeBtn).toBeTruthy();

    skaduweeBtn?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain("Frost Forge");
    expect(host.textContent).toContain("Umbramancer");
  });

  it("navigates across Units, Buildings, Tech Tree, Upgrades, and Game Mechanics tabs including keyboard arrow navigation", () => {
    const host: HTMLElement = fixture.nativeElement;
    const tabs = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs.length).toBe(6);

    // ArrowRight moves from Overview -> Tech Tree
    tabs[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    fixture.detectChanges();
    expect(tabs[1]?.getAttribute("aria-selected")).toBe("true");
    expect(host.querySelector("probable-waffle-learn-tech-tree")).toBeTruthy();

    // Units tab
    tabs[2]?.click();
    fixture.detectChanges();
    expect(host.textContent).toContain("Anubian Mauler");
    expect(host.querySelector("probable-waffle-learn-actor-detail")).toBeTruthy();

    // Buildings tab
    tabs[3]?.click();
    fixture.detectChanges();
    expect(host.textContent).toContain("Core & Military");
    expect(host.textContent).toContain("Resource Gathering");

    // Upgrades & Abilities tab
    tabs[4]?.click();
    fixture.detectChanges();
    expect(host.textContent).toContain("Researchable Upgrades & Spell Unlocks");

    // Game Mechanics tab
    tabs[5]?.click();
    fixture.detectChanges();
    expect(host.textContent).toContain("High Ground & Wall Elevation");
    expect(host.textContent).toContain("Fortifications, Gates, Moats & Traps");
  });

  it("filters units via the search input", () => {
    const host: HTMLElement = fixture.nativeElement;
    const unitsTab = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
      (btn) => btn.textContent?.trim() === "Units"
    );
    unitsTab?.click();
    fixture.detectChanges();

    const searchInput = host.querySelector<HTMLInputElement>("#learn-search");
    expect(searchInput).toBeTruthy();
    if (searchInput) {
      searchInput.value = "Catapult";
      searchInput.dispatchEvent(new Event("input"));
    }
    fixture.detectChanges();

    const cards = Array.from(host.querySelectorAll(".roster-card-name")).map((el) => el.textContent?.trim());
    expect(cards.every((name) => name?.includes("Catapult"))).toBe(true);
    expect(cards.length).toBeGreaterThan(0);
  });

  it("shows search matches on the Overview tab when a query is entered", () => {
    const host: HTMLElement = fixture.nativeElement;
    const searchInput = host.querySelector<HTMLInputElement>("#learn-search");
    if (searchInput) {
      searchInput.value = "Catapult";
      searchInput.dispatchEvent(new Event("input"));
    }
    fixture.detectChanges();

    const results = host.querySelector(".overview-search-results");
    expect(results?.textContent).toContain("Catapult");
  });

  it("reactively applies deep-link query params and selects a unit when tab=units has no actor param", () => {
    queryParams$.next(convertToParamMap({ tab: "units", faction: "skaduwee" }));
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    const actorTitle = host.querySelector("probable-waffle-learn-actor-detail .detail-name")?.textContent?.trim();
    expect(actorTitle).toBe("Umbral Worker");
  });
});
