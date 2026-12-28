import { ComponentFixture, TestBed } from "@angular/core/testing";
import { AttributionComponent } from "./attribution.component";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { provideHttpClient, withXhr } from "@angular/common/http";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { HomeNavTestingComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component.spec";

describe("AttributionComponent", () => {
  let component: AttributionComponent;
  let fixture: ComponentFixture<AttributionComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
      imports: [AttributionComponent]
    })
      .overrideComponent(AttributionComponent, {
        remove: {
          imports: [HomeNavComponent]
        },
        add: {
          imports: [HomeNavTestingComponent]
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(AttributionComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("should fetch and display attributions", () => {
    const mockAttributions = [
      {
        type: "voice-acting",
        name: "Test123",
        url: "http://test.com"
      }
    ];

    fixture.detectChanges();

    const req = httpMock.expectOne("assets/general/attributions.json");
    expect(req.request.method).toBe("GET");
    req.flush(mockAttributions);

    fixture.detectChanges();

    const compiled = fixture.nativeElement;
    expect(compiled.querySelector("h2").textContent).toContain("voice-acting");
    expect(compiled.querySelector("h3 a").textContent).toContain("Test123");
    expect(compiled.querySelector("h3 a").getAttribute("href")).toBe("http://test.com");
    expect(compiled.querySelector(".attribution-card .card-details .card-text").textContent).toContain("voice-acting");
  });

  it("filters attributions by game tab without dropping entries", () => {
    const mockAttributions = [
      { type: "Art", name: "AOTA Asset", games: ["aota"] },
      { type: "Music", name: "Trump Track", games: ["trump-defense"] }
    ];

    fixture.detectChanges();
    httpMock.expectOne("assets/general/attributions.json").flush(mockAttributions);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain("AOTA Asset");
    expect(el.textContent).toContain("Trump Track");

    const aotaTab = Array.from(el.querySelectorAll<HTMLButtonElement>("button.scope-tab")).find((btn) =>
      btn.textContent?.includes("Ashes of the Ancients")
    );
    aotaTab?.click();
    fixture.detectChanges();

    expect(el.textContent).toContain("AOTA Asset");
    expect(el.textContent).not.toContain("Trump Track");
  });
});
