import { ComponentFixture, TestBed } from "@angular/core/testing";

import { ChooseLevelComponent } from "./choose-level.component";
import { provideRouter } from "@angular/router";

describe("ChooseLevelComponent", () => {
  let component: ChooseLevelComponent;
  let fixture: ComponentFixture<ChooseLevelComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChooseLevelComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(ChooseLevelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("gives each Play link a unique accessible label and game route", () => {
    const links = Array.from(fixture.nativeElement.querySelectorAll("a.level-play")) as HTMLAnchorElement[];
    expect(links.length).toBeGreaterThan(0);
    const labels = links.map((link) => link.getAttribute("aria-label"));
    expect(new Set(labels).size).toBe(links.length);
    for (const link of links) expect(link.getAttribute("href")).toMatch(/^\/fly-squasher\/play\/\d+$/);
  });
});
