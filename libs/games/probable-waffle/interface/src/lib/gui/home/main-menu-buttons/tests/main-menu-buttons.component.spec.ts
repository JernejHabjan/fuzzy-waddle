import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MainMenuButtonsComponent } from "../main-menu-buttons.component";
import { ActivatedRoute } from "@angular/router";
import { signal } from "@angular/core";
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
  const isDesktopSignInPending = signal(false);
  const authService = {
    processing: null,
    isAuthenticated: false,
    userId: "user-1",
    fullName: "Test Player",
    isDesktopSignInPending,
    signInWithGoogle: jest.fn(),
    cancelSignIn: jest.fn(() => isDesktopSignInPending.set(false))
  };

  beforeEach(async () => {
    isDesktopSignInPending.set(false);
    tauriService.isTauri = true;
    authService.isAuthenticated = false;
    authService.signInWithGoogle.mockClear();
    authService.cancelSignIn.mockClear();

    await TestBed.configureTestingModule({
      imports: [MainMenuButtonsComponent],
      providers: [
        { provide: ActivatedRoute, useValue: {} },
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

  it("recommends the latest desktop release in the browser while keeping browser play available", () => {
    tauriService.isTauri = false;
    const browserFixture = TestBed.createComponent(MainMenuButtonsComponent);
    browserFixture.detectChanges();

    const menu: HTMLElement = browserFixture.nativeElement;
    const downloadLink = menu.querySelector<HTMLAnchorElement>("a.desktop-download");
    expect(downloadLink?.href).toBe("https://github.com/JernejHabjan/fuzzy-waddle/releases/latest");
    expect(downloadLink?.textContent).toContain("Recommended");
    expect(menu.textContent).toContain("Skirmish");
  });

  it("omits the download recommendation in the desktop app", () => {
    expect(fixture.nativeElement.querySelector("a.desktop-download")).toBeNull();
  });

  it("replaces the desktop sign-in button with a cancel action while OAuth is pending", () => {
    isDesktopSignInPending.set(true);
    fixture.detectChanges();

    const cancelButton = Array.from(
      fixture.nativeElement.querySelectorAll("button") as NodeListOf<HTMLButtonElement>
    ).find((button) => button.textContent?.includes("Cancel Sign In"));
    expect(cancelButton).toBeTruthy();

    cancelButton?.click();
    expect(authService.cancelSignIn).toHaveBeenCalled();

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Sign In");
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
