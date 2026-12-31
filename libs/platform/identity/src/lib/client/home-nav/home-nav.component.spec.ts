import { ComponentFixture, TestBed } from "@angular/core/testing";

import { HomeNavComponent } from "./home-nav.component";
import { Component, input, ChangeDetectionStrategy } from "@angular/core";
import { provideRouter } from "@angular/router";
import { AppBackService } from "@fuzzy-waddle/platform-game-host/angular/services/app-back.service";

@Component({
  selector: "fuzzy-waddle-home-nav",
  template: "<ng-content />",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: []
})
export class HomeNavTestingComponent {
  readonly homeLink = input<string>("/");
  readonly title = input<string>("Fuzzy Waddle");
  readonly imgSrc = input<string>("assets/icons/fuzzy-waddle.svg");
  readonly showBack = input(false);
  readonly preferHistory = input(true);
  readonly hasActions = input(false);
}

describe("HomeNavComponent", () => {
  let component: HomeNavComponent;
  let fixture: ComponentFixture<HomeNavComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomeNavComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(HomeNavComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("should hide the toggler when there are no actions", () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".navbar-toggler")).toBeNull();
  });

  it("should hide the logo and hint copy when back navigation is enabled", () => {
    fixture.componentRef.setInput("showBack", true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector(".home-nav-logo")).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain("Return to previous hub");
  });

  it("calls shared back navigation with the toolbar fallback", () => {
    const back = jest.spyOn(TestBed.inject(AppBackService), "back").mockImplementation(() => {});
    fixture.componentRef.setInput("showBack", true);
    fixture.componentRef.setInput("homeLink", "/aota");
    fixture.detectChanges();

    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>("a[href='/aota']");
    expect(link).not.toBeNull();
    link?.click();
    expect(back).toHaveBeenCalledWith("/aota");
  });

  it("can go directly to the home link from a back control", () => {
    const back = jest.spyOn(TestBed.inject(AppBackService), "back").mockImplementation(() => {});
    fixture.componentRef.setInput("showBack", true);
    fixture.componentRef.setInput("preferHistory", false);
    fixture.detectChanges();

    fixture.nativeElement.querySelector("a[href='/']").click();

    expect(back).toHaveBeenCalledWith("/", false);
  });
});
