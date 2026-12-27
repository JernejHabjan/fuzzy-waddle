import { TestBed } from "@angular/core/testing";
import { provideZonelessChangeDetection } from "@angular/core";
import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { provideRouter } from "@angular/router";
import { AppBackService } from "../../services/app-back.service";
import { CreditsComponent } from "./credits.component";
import { filterAttributionsByGame } from "./attribution";

describe("CreditsComponent", () => {
  let httpMock: HttpTestingController;
  const appBackService = { back: jest.fn() };

  beforeEach(async () => {
    appBackService.back.mockReset();
    await TestBed.configureTestingModule({
      imports: [CreditsComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppBackService, useValue: appBackService }
      ]
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it("filters credits by game scope while preserving shared platform entries when requested", () => {
    const entries = [
      { type: "Art", name: "AOTA Tile", games: ["aota" as const] },
      { type: "Music", name: "Trump Track", games: ["trump-defense" as const] },
      { type: "Software", name: "Phaser", games: ["shared" as const] }
    ];

    expect(filterAttributionsByGame(entries, "aota", true).map((e) => e.name)).toEqual(["AOTA Tile", "Phaser"]);
    expect(filterAttributionsByGame(entries, "trump-defense", false).map((e) => e.name)).toEqual(["Trump Track"]);
    expect(filterAttributionsByGame(entries, "all")).toHaveLength(3);
  });

  it("loads attributions.json and filters to a locked game scope", async () => {
    const fixture = TestBed.createComponent(CreditsComponent);
    fixture.componentRef.setInput("gameScope", "aota");
    fixture.detectChanges();

    const req = httpMock.expectOne("assets/general/attributions.json");
    req.flush([
      { type: "Art", name: "AOTA Tile", games: ["aota"], license: { url: "https://example.com/license" } },
      { type: "Music", name: "Trump Track", games: ["trump-defense"] },
      { type: "Software", name: "Phaser", games: ["shared"], license: { name: "MIT" } }
    ]);
    await fixture.whenStable();
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain("AOTA Tile");
    expect(el.textContent).toContain("Phaser");
    expect(el.textContent).toContain("View license");
    expect(el.textContent).not.toContain("Trump Track");
    expect(el.querySelector(".scope-tabs")).toBeNull();
  });
});
