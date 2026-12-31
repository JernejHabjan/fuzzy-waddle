import { signal, provideZonelessChangeDetection } from "@angular/core";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { AppUserRole } from "@fuzzy-waddle/platform-database-schema";
import { HomePageComponent } from "./home-page.component";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { HomePageNavTestingComponent } from "./home-page-nav/home-page-nav.component.spec";
import { provideRouter } from "@angular/router";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { HomePageNavComponent } from "./home-page-nav/home-page-nav.component";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { serverHealthServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service.stub";
import { GAME_CATALOG, PORTAL_ANDROID_DOWNLOAD_URL, PORTAL_MODERATION_SUMMARY } from "../../portal-shell.tokens";

describe("HomePageComponent", () => {
  let component: HomePageComponent;
  let fixture: ComponentFixture<HomePageComponent>;
  const signedIn = signal(false);

  beforeEach(async () => {
    signedIn.set(false);
    await TestBed.configureTestingModule({
      imports: [HomePageComponent, FontAwesomeTestingModule],
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        {
          provide: AuthService,
          useValue: {
            ...authServiceStub,
            get isAuthenticated() {
              return signedIn();
            }
          }
        },
        { provide: ServerHealthService, useValue: serverHealthServiceStub }
      ]
    })
      .overrideComponent(HomePageComponent, {
        remove: {
          imports: [HomePageNavComponent]
        },
        add: {
          imports: [HomePageNavTestingComponent]
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(HomePageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("features Trump Defense and links it from the portal", () => {
    const featured = fixture.nativeElement.querySelector(".tile-featured") as HTMLElement;
    expect(featured.textContent).toContain("Trump Defense 2016");
    expect(component.displayGames).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "Trump Defense 2016", route: "trump-defense" })])
    );
  });

  it("offers The Market Below in the existing Dungeon Crawler slot", () => {
    const market = component.displayGames.find(({ route }) => route === "dungeon-crawler");
    expect(market).toEqual({
      name: "The Market Below",
      description: "Three market stalls have vanished. The well is taking orders. Grab your lunch and go downstairs.",
      image: "dungeon-crawler.webp",
      bannerImage: "dungeon-crawler-banner.webp",
      route: "dungeon-crawler"
    });
  });

  it("renders account restrictions after the profile loads", async () => {
    jest.spyOn(TestBed.inject(AuthService), "isAuthenticated", "get").mockReturnValueOnce(true);
    const profileService = TestBed.inject(CurrentUserProfileService);
    jest.spyOn(profileService, "getCurrentUserProfile").mockResolvedValueOnce({
      isBanned: true,
      bannedUntil: null,
      moderationNote: "Restricted"
    } as Awaited<ReturnType<CurrentUserProfileService["getCurrentUserProfile"]>>);
    await component.ngOnInit();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("Account restricted");
    expect(fixture.nativeElement.textContent).toContain("Restricted");
  });

  it("omits moderation tile when no moderation summary provider is configured", async () => {
    signedIn.set(true);
    const profileService = TestBed.inject(CurrentUserProfileService);
    jest.spyOn(profileService, "getCurrentUserProfile").mockResolvedValueOnce({
      isBanned: false,
      bannedUntil: null,
      moderationNote: null,
      role: AppUserRole.Moderator
    } as Awaited<ReturnType<CurrentUserProfileService["getCurrentUserProfile"]>>);

    await component.ngOnInit();
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector(".moderation-tile")).toBeNull();
  });
});

describe("HomePageComponent with moderation summary", () => {
  it("shows pending moderation reports when a moderator is signed in", async () => {
    const getSummary = jest.fn().mockResolvedValue({ pendingReportCount: 3 });
    await TestBed.configureTestingModule({
      imports: [HomePageComponent, FontAwesomeTestingModule],
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        { provide: AuthService, useValue: { ...authServiceStub, isAuthenticated: true } },
        { provide: ServerHealthService, useValue: serverHealthServiceStub },
        { provide: PORTAL_MODERATION_SUMMARY, useValue: { getSummary } }
      ]
    })
      .overrideComponent(HomePageComponent, {
        remove: { imports: [HomePageNavComponent] },
        add: { imports: [HomePageNavTestingComponent] }
      })
      .compileComponents();

    const profileService = TestBed.inject(CurrentUserProfileService);
    jest.spyOn(profileService, "getCurrentUserProfile").mockResolvedValueOnce({
      isBanned: false,
      bannedUntil: null,
      moderationNote: null,
      role: AppUserRole.Moderator
    } as Awaited<ReturnType<CurrentUserProfileService["getCurrentUserProfile"]>>);

    const fixture = TestBed.createComponent(HomePageComponent);
    fixture.detectChanges();
    await Promise.resolve();
    await Promise.resolve();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(getSummary).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector(".moderation-count")?.textContent).toContain("3");
  });

  it("filters out catalog games not registered in the app router and falls back featuredGame", async () => {
    await TestBed.configureTestingModule({
      imports: [HomePageComponent, FontAwesomeTestingModule],
      providers: [
        provideRouter([{ path: "fly-squasher", redirectTo: "" }]),
        provideZonelessChangeDetection(),
        { provide: AuthService, useValue: { ...authServiceStub, isAuthenticated: false } },
        { provide: ServerHealthService, useValue: serverHealthServiceStub },
        {
          provide: GAME_CATALOG,
          useValue: [
            {
              name: "Ashes of the Ancients",
              description: "RTS",
              image: "probable-waffle.webp",
              bannerImage: "probable-waffle-banner.webp",
              route: "aota",
              featured: true
            },
            {
              name: "Fly Squasher",
              description: "Squash dem bugs",
              image: "fly-squasher.webp",
              bannerImage: "fly-squasher-banner.webp",
              route: "fly-squasher"
            }
          ]
        }
      ]
    })
      .overrideComponent(HomePageComponent, {
        remove: { imports: [HomePageNavComponent] },
        add: { imports: [HomePageNavTestingComponent] }
      })
      .compileComponents();

    const fixture = TestBed.createComponent(HomePageComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.displayGames.map((g) => g.route)).toEqual(["fly-squasher"]);
    expect(fixture.nativeElement.querySelector(".tile-featured")?.textContent).toContain("Fly Squasher");
  });

  it("hides the Android APK banner when no download URL is configured", async () => {
    const userAgent = jest.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 14)");
    try {
      await TestBed.configureTestingModule({
        imports: [HomePageComponent, FontAwesomeTestingModule],
        providers: [
          provideRouter([]),
          provideZonelessChangeDetection(),
          { provide: AuthService, useValue: { ...authServiceStub, isAuthenticated: false } },
          { provide: ServerHealthService, useValue: serverHealthServiceStub }
        ]
      })
        .overrideComponent(HomePageComponent, {
          remove: { imports: [HomePageNavComponent] },
          add: { imports: [HomePageNavTestingComponent] }
        })
        .compileComponents();
      const fixture = TestBed.createComponent(HomePageComponent);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector(".android-app-button")).toBeNull();
    } finally {
      userAgent.mockRestore();
    }
  });

  it("shows the Android APK banner only on Android browsers outside Tauri", async () => {
    const originalUserAgent = navigator.userAgent;
    const apkUrl = "https://example.com/fuzzy-waddle-android.apk";
    try {
      Object.defineProperty(navigator, "userAgent", {
        value: "Mozilla/5.0 (Linux; Android 14; SM-S921B)",
        configurable: true
      });
      await TestBed.configureTestingModule({
        imports: [HomePageComponent, FontAwesomeTestingModule],
        providers: [
          provideRouter([]),
          provideZonelessChangeDetection(),
          { provide: AuthService, useValue: { ...authServiceStub, isAuthenticated: false } },
          { provide: ServerHealthService, useValue: serverHealthServiceStub },
          { provide: PORTAL_ANDROID_DOWNLOAD_URL, useValue: apkUrl }
        ]
      })
        .overrideComponent(HomePageComponent, {
          remove: { imports: [HomePageNavComponent] },
          add: { imports: [HomePageNavTestingComponent] }
        })
        .compileComponents();

      const fixture = TestBed.createComponent(HomePageComponent);
      fixture.detectChanges();

      const link = fixture.nativeElement.querySelector(".android-app-button") as HTMLAnchorElement | null;
      expect(link?.getAttribute("href")).toBe(apkUrl);
    } finally {
      Object.defineProperty(navigator, "userAgent", { value: originalUserAgent, configurable: true });
    }
  });
});
