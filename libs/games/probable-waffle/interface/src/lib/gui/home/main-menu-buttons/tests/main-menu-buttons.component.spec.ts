import { ComponentFixture, TestBed } from "@angular/core/testing";
import { isDesktopDownloadSupported, MainMenuButtonsComponent } from "../main-menu-buttons.component";
import { environment } from "@fuzzy-waddle/environments/environment";
import { provideRouter } from "@angular/router";
import { TauriService } from "@fuzzy-waddle/platform-game-host/angular/services/tauri.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { AvatarProviderService } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service";

describe("MainMenuButtonsComponent", () => {
  let component: MainMenuButtonsComponent;
  let fixture: ComponentFixture<MainMenuButtonsComponent>;
  const tauriService = {
    isTauri: true,
    getAppVersion: jest.fn().mockResolvedValue("0.1.1"),
    quit: jest.fn()
  };
  const authService = {
    processing: null,
    isAuthenticated: false,
    userId: "user-1",
    fullName: "Test Player"
  };

  beforeEach(async () => {
    tauriService.isTauri = true;
    authService.isAuthenticated = false;

    await TestBed.configureTestingModule({
      imports: [MainMenuButtonsComponent],
      providers: [
        provideRouter([]),
        { provide: TauriService, useValue: tauriService },
        { provide: AuthService, useValue: authService },
        { provide: AvatarProviderService, useValue: { getAvatar: jest.fn() } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(MainMenuButtonsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("recommends the latest desktop release in production browsers on Windows and Linux while keeping browser play available", () => {
    const originalProduction = environment.production;
    const uaSpy = jest
      .spyOn(window.navigator, "userAgent", "get")
      .mockReturnValue("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36");
    environment.production = true;
    tauriService.isTauri = false;
    try {
      const browserFixture = TestBed.createComponent(MainMenuButtonsComponent);
      browserFixture.detectChanges();

      const menu: HTMLElement = browserFixture.nativeElement;
      const downloadLink = menu.querySelector<HTMLAnchorElement>("a.desktop-download");
      expect(downloadLink?.href).toBe("https://github.com/JernejHabjan/fuzzy-waddle/releases/latest");
      expect(downloadLink?.textContent).toContain("For the best experience on Windows and Linux");
      expect(menu.textContent).toContain("Skirmish");
      expect(menu.textContent).toContain("Online");
      expect(menu.textContent).not.toMatch(/Alpha|Campaign|Instant Game/);
    } finally {
      environment.production = originalProduction;
      uaSpy.mockRestore();
    }
  });

  it("hides the desktop download recommendation in development mode and places Development first (#1051)", () => {
    const originalProduction = environment.production;
    const uaSpy = jest
      .spyOn(window.navigator, "userAgent", "get")
      .mockReturnValue("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36");
    environment.production = false;
    tauriService.isTauri = false;
    try {
      const devFixture = TestBed.createComponent(MainMenuButtonsComponent);
      devFixture.detectChanges();

      const menu: HTMLElement = devFixture.nativeElement;
      expect(menu.querySelector("a.desktop-download")).toBeNull();
      const firstSectionTitle = menu.querySelector(".menu-section-title")?.textContent?.trim();
      expect(firstSectionTitle).toBe("Development");
    } finally {
      environment.production = originalProduction;
      uaSpy.mockRestore();
    }
  });

  it("hides the desktop download recommendation on macOS and mobile devices (#1051)", () => {
    const originalProduction = environment.production;
    const uaSpy = jest
      .spyOn(window.navigator, "userAgent", "get")
      .mockReturnValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15");
    environment.production = true;
    tauriService.isTauri = false;
    try {
      const macFixture = TestBed.createComponent(MainMenuButtonsComponent);
      macFixture.detectChanges();
      expect(macFixture.nativeElement.querySelector("a.desktop-download")).toBeNull();
    } finally {
      environment.production = originalProduction;
      uaSpy.mockRestore();
    }

    expect(isDesktopDownloadSupported({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" })).toBe(true);
    expect(isDesktopDownloadSupported({ userAgent: "Mozilla/5.0 (X11; Linux x86_64)" })).toBe(true);
    expect(isDesktopDownloadSupported({ userAgentData: { platform: "Windows", mobile: false } })).toBe(true);
    expect(isDesktopDownloadSupported({ userAgentData: { platform: "Linux", mobile: false } })).toBe(true);
    expect(isDesktopDownloadSupported({ userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile" })).toBe(false);
    expect(isDesktopDownloadSupported({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" })).toBe(
      false
    );
    expect(isDesktopDownloadSupported({ userAgentData: { platform: "macOS", mobile: false } })).toBe(false);
  });

  it("omits the download recommendation in the desktop app", () => {
    expect(fixture.nativeElement.querySelector("a.desktop-download")).toBeNull();
  });

  it("omits the download recommendation in itch.io HTML5 web builds", () => {
    const originalProduction = environment.production;
    const originalDistribution = environment.distribution;
    const uaSpy = jest
      .spyOn(window.navigator, "userAgent", "get")
      .mockReturnValue("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36");
    environment.production = true;
    environment.distribution = "itch-web";
    tauriService.isTauri = false;
    try {
      const itchFixture = TestBed.createComponent(MainMenuButtonsComponent);
      itchFixture.detectChanges();
      expect(itchFixture.nativeElement.querySelector("a.desktop-download")).toBeNull();
    } finally {
      environment.production = originalProduction;
      environment.distribution = originalDistribution;
      uaSpy.mockRestore();
    }
  });

  it("links a signed-out desktop user to the shared sign-in page", () => {
    const link = fixture.nativeElement.querySelector('a[href="/login"]');
    expect(link?.textContent).toContain("Sign In");
  });

  it("links an authenticated desktop user to the in-game profile route", () => {
    authService.isAuthenticated = true;
    fixture.detectChanges();

    const profileLink = fixture.nativeElement.querySelector("a.menu-button") as HTMLAnchorElement | null;
    expect(profileLink?.getAttribute("href")).toBe("/aota/profile");
    expect(profileLink?.textContent).toContain("View profile");
  });

  it("exposes a Learn button linking to the codex route", () => {
    const learnButton = Array.from(
      fixture.nativeElement.querySelectorAll("button.menu-button") as NodeListOf<HTMLButtonElement>
    ).find((button) => button.textContent?.includes("Learn"));
    expect(learnButton).toBeTruthy();
    expect(learnButton?.getAttribute("routerLink")).toBe("learn");
  });
});
