import { signal, provideZonelessChangeDetection } from "@angular/core";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import { ComponentFixture, DeferBlockState, TestBed } from "@angular/core/testing";

import { ChatService } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service";
import { chatServiceStub } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service.stub";
import { HomePageComponent } from "./home-page.component";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { HomePageNavTestingComponent } from "./home-page-nav/home-page-nav.component.spec";
import { provideRouter } from "@angular/router";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { HomePageNavComponent } from "./home-page-nav/home-page-nav.component";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { serverHealthServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service.stub";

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
        { provide: ChatService, useValue: chatServiceStub },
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

  it("removes deferred chat after sign-out", async () => {
    signedIn.set(true);
    const [chat] = await fixture.getDeferBlocks();
    if (!chat) throw new Error("Expected a deferred chat block");
    await chat.render(DeferBlockState.Complete);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector("fuzzy-waddle-chat-float")).toBeTruthy();

    signedIn.set(false);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector("fuzzy-waddle-chat-float")).toBeNull();
  });
});
