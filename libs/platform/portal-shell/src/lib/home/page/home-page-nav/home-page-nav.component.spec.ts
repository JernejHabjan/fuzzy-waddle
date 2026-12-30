import { ComponentFixture, TestBed } from "@angular/core/testing";
import { HomePageNavComponent } from "./home-page-nav.component";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { provideRouter } from "@angular/router";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { AvatarProviderService } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import { Component, ChangeDetectionStrategy, signal } from "@angular/core";
import { PORTAL_NAV_EXTRA_COMPONENTS } from "../../../portal-shell.tokens";

@Component({
  selector: "fuzzy-waddle-home-page-nav",
  template: "",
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
    }).compileComponents();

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

  it("renders configured extra nav components when auth completes after init", async () => {
    @Component({
      selector: "fuzzy-waddle-extra-nav-test",
      template: `<span class="extra-nav-marker">extra</span>`,
      changeDetection: ChangeDetectionStrategy.OnPush
    })
    class ExtraNavTestComponent {}

    const signedIn = signal(false);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [HomePageNavComponent, FontAwesomeTestingModule],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            get isAuthenticated() {
              return signedIn();
            },
            processing: false,
            userId: "user-1",
            fullName: "Player"
          }
        },
        { provide: AvatarProviderService, useValue: { getAvatar: () => "avatar.png" } },
        { provide: CurrentUserProfileService, useValue: { getCurrentUserProfile: async () => null } },
        { provide: PORTAL_NAV_EXTRA_COMPONENTS, useValue: [async () => ExtraNavTestComponent] }
      ]
    }).compileComponents();

    const authFixture = TestBed.createComponent(HomePageNavComponent);
    authFixture.detectChanges();
    await Promise.resolve();
    await Promise.resolve();
    await authFixture.whenStable();
    expect(authFixture.nativeElement.querySelector(".extra-nav-marker")).toBeNull();

    signedIn.set(true);
    await authFixture.whenStable();
    authFixture.detectChanges();

    expect(authFixture.nativeElement.querySelector(".extra-nav-marker")?.textContent).toBe("extra");
    const profileLink = authFixture.nativeElement.querySelector('a[href="/profile"]');
    expect(profileLink?.textContent).toContain("Player");
    expect(profileLink?.getAttribute("aria-label")).toBe("Your profile");
    expect(profileLink?.closest(".navbar-collapse")).toBeNull();
    expect(authFixture.nativeElement.querySelector(".navbar-toggler")).toBeNull();
  });
});
