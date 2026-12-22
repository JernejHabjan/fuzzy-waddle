import { ComponentFixture, TestBed } from "@angular/core/testing";
import { HomePageNavComponent } from "./home-page-nav.component";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { provideRouter } from "@angular/router";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { Component, ChangeDetectionStrategy } from "@angular/core";

@Component({
  selector: "fuzzy-waddle-home-page-nav",
  template: "",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: []
})
export class HomePageNavTestingComponent {}

describe("HomePageNavComponent", () => {
  let component: HomePageNavComponent;
  let fixture: ComponentFixture<HomePageNavComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomePageNavComponent, FontAwesomeTestingModule],
      providers: [provideRouter([]), { provide: AuthService, useValue: { isAuthenticated: false } }]
    })
      .overrideComponent(HomePageNavComponent, {
        remove: {
          imports: [HomePageNavComponent]
        },
        add: {
          imports: [HomePageNavTestingComponent]
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(HomePageNavComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });
  it("keeps the sign-in link outside the collapsed navigation", () => {
    const link = fixture.nativeElement.querySelector('a[href="/login"]');

    expect(link?.textContent).toContain("Sign In");
    expect(link?.closest(".navbar-collapse")).toBeNull();
    expect(fixture.nativeElement.querySelector(".navbar-toggler")).toBeNull();
  });
});
