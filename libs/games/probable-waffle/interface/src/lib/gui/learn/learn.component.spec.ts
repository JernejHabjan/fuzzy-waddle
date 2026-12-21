import { LocationStrategy } from "@angular/common";
import { MockLocationStrategy } from "@angular/common/testing";
import { TestBed } from "@angular/core/testing";
import { NavigationEnd, provideRouter, Router } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { filter, firstValueFrom } from "rxjs";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { AvatarProviderService } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service";
import { AtlasService } from "../../services/atlas/atlas.service";
import { atlasServiceStub } from "../../services/atlas/atlas.service.stub";
import { LearnComponent } from "./learn.component";

describe("LearnComponent", () => {
  let harness: RouterTestingHarness;
  let router: Router;
  let locationStrategy: MockLocationStrategy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: "aota/learn", component: LearnComponent }]),
        { provide: LocationStrategy, useClass: MockLocationStrategy },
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

    router = TestBed.inject(Router);
    locationStrategy = TestBed.inject(LocationStrategy) as MockLocationStrategy;
    router.initialNavigation();
    harness = await RouterTestingHarness.create("/aota/learn");
    harness.detectChanges();
  });

  it("renders the generic Welcome Guide by default with no faction pre-selected and flat top nav", () => {
    const host: HTMLElement = harness.routeNativeElement!;
    expect(host.textContent).toContain("Learn & Codex");
    expect(host.textContent).toContain("Welcome to Ashes of the Ancients");
    expect(host.textContent).toContain("How a Match Plays Out");
    expect(host.querySelector(".faction-switcher")).toBeNull();
    expect(host.querySelector(".faction-subnav")).toBeNull();

    const navLinks = Array.from(host.querySelectorAll<HTMLAnchorElement>(".learn-nav-link")).map((el) =>
      el.textContent?.trim()
    );
    expect(navLinks).toEqual(["Overview", "Game Mechanics", "Campaign Codex", "Tivara", "Skaduwee"]);
    expect(host.querySelector(".learn-nav-link.active")?.textContent?.trim()).toBe("Overview");
  });

  it("navigates to generic Game Mechanics without selecting a faction", async () => {
    const host: HTMLElement = harness.routeNativeElement!;
    const mechanicsLink = Array.from(host.querySelectorAll<HTMLAnchorElement>(".learn-nav-link")).find((el) =>
      el.textContent?.includes("Game Mechanics")
    );
    expect(mechanicsLink).toBeTruthy();

    mechanicsLink?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(router.url).toBe("/aota/learn?section=mechanics");
    expect(host.querySelector(".faction-subnav")).toBeNull();
    expect(host.textContent).toContain("Core Game Mechanics");
    expect(host.textContent).toContain("High Ground & Wall Elevation");
  });

  it("opens the Campaign Codex section via URL query params and renders bestiary and mastery tabs", async () => {
    const host: HTMLElement = harness.routeNativeElement!;
    const campaignLink = Array.from(host.querySelectorAll<HTMLAnchorElement>(".learn-nav-link")).find((el) =>
      el.textContent?.includes("Campaign Codex")
    );
    expect(campaignLink).toBeTruthy();

    campaignLink?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(router.url).toBe("/aota/learn?section=campaign&tab=bestiary");
    expect(host.querySelector("probable-waffle-learn-campaign-codex")).toBeTruthy();
    expect(host.textContent).toContain("No monsters discovered yet.");
    expect(host.textContent).not.toContain("Riverland Cyclops");
  });

  it("inspects Tivara and Skaduwee via flat nav links and supports browser Back history across views", async () => {
    const host: HTMLElement = harness.routeNativeElement!;

    // 1. Open Skaduwee faction
    const skaduweeLink = Array.from(host.querySelectorAll<HTMLAnchorElement>(".learn-nav-link")).find((el) =>
      el.textContent?.includes("Skaduwee")
    );
    skaduweeLink?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(router.url).toBe("/aota/learn?faction=skaduwee");
    expect(host.textContent).toContain("Frost Forge");
    expect(host.querySelector(".faction-subnav")).toBeTruthy();

    // 2. Navigate to Tech Tree sub-tab
    const techTreeLink = Array.from(host.querySelectorAll<HTMLAnchorElement>(".faction-subnav-link")).find((el) =>
      el.textContent?.includes("Tech Tree")
    );
    techTreeLink?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(router.url).toBe("/aota/learn?faction=skaduwee&tab=tech-tree");
    expect(host.querySelector("probable-waffle-learn-tech-tree")).toBeTruthy();

    // 3. Navigate to Units sub-tab
    const unitsLink = Array.from(host.querySelectorAll<HTMLAnchorElement>(".faction-subnav-link")).find((el) =>
      el.textContent?.includes("Units")
    );
    unitsLink?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(router.url).toBe("/aota/learn?faction=skaduwee&tab=units");
    expect(host.querySelector("probable-waffle-learn-actor-detail")).toBeTruthy();

    // 4. Verify each navigation pushed a browser history entry and popstate (Back) restores each view
    expect(locationStrategy.urlChanges).toEqual(
      expect.arrayContaining([
        "/aota/learn",
        "/aota/learn?faction=skaduwee",
        "/aota/learn?faction=skaduwee&tab=tech-tree",
        "/aota/learn?faction=skaduwee&tab=units"
      ])
    );

    const waitNextNavigation = (): Promise<unknown> =>
      firstValueFrom(router.events.pipe(filter((event) => event instanceof NavigationEnd)));

    let navDone = waitNextNavigation();
    locationStrategy.simulatePopState("/aota/learn?faction=skaduwee&tab=tech-tree");
    await navDone;
    harness.detectChanges();
    expect(router.url).toBe("/aota/learn?faction=skaduwee&tab=tech-tree");

    navDone = waitNextNavigation();
    locationStrategy.simulatePopState("/aota/learn?faction=skaduwee");
    await navDone;
    harness.detectChanges();
    expect(router.url).toBe("/aota/learn?faction=skaduwee");

    navDone = waitNextNavigation();
    locationStrategy.simulatePopState("/aota/learn");
    await navDone;
    harness.detectChanges();
    expect(router.url).toBe("/aota/learn");
    expect(host.textContent).toContain("Welcome to Ashes of the Ancients");
  });

  it("filters units via the search input and surfaces cross-faction matches on the Welcome Guide", async () => {
    const host: HTMLElement = harness.routeNativeElement!;
    const searchInput = host.querySelector<HTMLInputElement>("#learn-search");
    expect(searchInput).toBeTruthy();

    if (searchInput) {
      searchInput.value = "Catapult";
      searchInput.dispatchEvent(new Event("input"));
    }
    harness.detectChanges();

    const results = host.querySelector(".overview-search-results");
    expect(results?.textContent).toContain("Catapult");

    await router.navigateByUrl("/aota/learn?faction=tivara&tab=units");
    harness.detectChanges();

    const cards = Array.from(host.querySelectorAll(".roster-card-name")).map((el) => el.textContent?.trim());
    expect(cards.every((name) => name?.includes("Catapult"))).toBe(true);
    expect(cards.length).toBeGreaterThan(0);
  });

  it("reactively applies deep-link query params and ignores actors from a different faction", async () => {
    await router.navigateByUrl("/aota/learn?faction=skaduwee&tab=units");
    harness.detectChanges();

    const host: HTMLElement = harness.routeNativeElement!;
    const actorTitle = host.querySelector("probable-waffle-learn-actor-detail .detail-name")?.textContent?.trim();
    expect(actorTitle).toBe("Umbral Worker");

    // Mismatched faction + foreign actor should not display the foreign faction's building
    await router.navigateByUrl("/aota/learn?faction=tivara&tab=buildings&actor=FrostForge");
    harness.detectChanges();
    const fallbackTitle = host.querySelector("probable-waffle-learn-actor-detail .detail-name")?.textContent?.trim();
    expect(fallbackTitle).toBe("Sandhold");
  });
});
