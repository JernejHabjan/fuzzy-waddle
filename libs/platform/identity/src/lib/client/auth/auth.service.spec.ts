import { Component, inject, provideZonelessChangeDetection } from "@angular/core";
import type { Session } from "@supabase/supabase-js";
import { TestBed } from "@angular/core/testing";

import { AuthService } from "./auth.service";
import { DataAccessService } from "../data-access.service";
import { DESKTOP_AUTH_BRIDGE } from "./desktop-auth-bridge";
import { GAME_APP_CONFIG } from "@fuzzy-waddle/platform-game-host/angular/game-app-config";
import { Subject } from "rxjs";
import { ToastService } from "@fuzzy-waddle/platform-game-host/angular/services/toast.service";

@Component({ template: "{{ auth.processing ? 'loading' : (auth.isAuthenticated ? auth.userId : 'signed out') }}" })
class AuthStatusTestComponent {
  protected readonly auth = inject(AuthService);
}

describe("AuthService", () => {
  let service: AuthService;
  let deepLinkSubject: Subject<string>;
  const toast = { showSuccess: jest.fn(), showError: jest.fn() };
  const pendingKey = "fuzzy-waddle.google-sign-in-pending";
  let oauthRedirectUrl: string | null;
  let desktopAuthBridge: {
    isDesktop: boolean;
    deepLink$: Subject<string>;
    initDeepLinkListener: jest.Mock;
    openInBrowser: jest.Mock;
  };
  let supabase: {
    auth: {
      signInWithOAuth: jest.Mock;
      exchangeCodeForSession: jest.Mock;
      setSession: jest.Mock;
      getSession: jest.Mock;
      signOut: jest.Mock;
    };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation();
    oauthRedirectUrl = null;
    deepLinkSubject = new Subject<string>();
    desktopAuthBridge = {
      isDesktop: true,
      deepLink$: deepLinkSubject,
      initDeepLinkListener: jest.fn().mockResolvedValue(undefined),
      openInBrowser: jest.fn()
    };
    supabase = {
      auth: {
        signInWithOAuth: jest.fn().mockImplementation(async (request: { options?: { redirectTo?: string } }) => {
          oauthRedirectUrl = request.options?.redirectTo ?? null;
          return {
            data: { url: "https://accounts.google.com/oauth" },
            error: null
          };
        }),
        exchangeCodeForSession: jest.fn().mockResolvedValue({ data: { session: null }, error: null }),
        setSession: jest.fn().mockResolvedValue({ data: { session: null }, error: null }),
        getSession: jest.fn(),
        signOut: jest.fn().mockResolvedValue({ error: null })
      }
    };

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: ToastService, useValue: toast },
        { provide: DataAccessService, useValue: { supabase } },
        { provide: DESKTOP_AUTH_BRIDGE, useValue: desktopAuthBridge }
      ]
    });
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
    sessionStorage.removeItem(pendingKey);
    jest.restoreAllMocks();
  });

  function getService(): AuthService {
    return TestBed.inject(AuthService);
  }

  it("reports a web sign-in failure and lets the user retry", async () => {
    desktopAuthBridge.isDesktop = false;
    jest.spyOn(console, "error").mockImplementation();
    service = getService();
    supabase.auth.signInWithOAuth.mockRejectedValueOnce(new Error("network unavailable"));

    await service.signInWithGoogle();

    expect(toast.showError).toHaveBeenCalledWith("Sign-in failed", expect.any(String));
    expect(service.processing).toBeNull();
    expect(sessionStorage.getItem(pendingKey)).toBeNull();

    await service.signInWithGoogle();

    expect(oauthRedirectUrl).toBe(document.baseURI);
    expect(sessionStorage.getItem(pendingKey)).toBe("true");
    expect(toast.showSuccess).not.toHaveBeenCalled();
  });

  it.each([
    ["/?code=returned-code", true],
    ["/#error=access_denied", false]
  ])("reports the web callback outcome only once for %s", async (url, signedIn) => {
    desktopAuthBridge.isDesktop = false;
    window.history.replaceState(null, "", url);
    sessionStorage.setItem(pendingKey, "true");
    service = getService();
    const session = signedIn ? { user: { id: "player" } } : null;
    supabase.auth.getSession.mockResolvedValue({ data: { session }, error: null });

    await service.autoSignIn();
    await service.autoSignIn();

    expect(toast.showSuccess).toHaveBeenCalledTimes(signedIn ? 1 : 0);
    expect(toast.showError).toHaveBeenCalledTimes(signedIn ? 0 : 1);
    expect(sessionStorage.getItem(pendingKey)).toBeNull();
  });

  it("updates template auth state after asynchronous sign in and sign out", async () => {
    service = getService();
    const fixture = TestBed.createComponent(AuthStatusTestComponent);
    fixture.detectChanges();
    const session = { user: { id: "player" } } as Session;
    let finishSignIn: (result: { data: { session: Session }; error: null }) => void = () => {};
    supabase.auth.getSession.mockReturnValue(
      new Promise((resolve) => {
        finishSignIn = resolve;
      })
    );
    const signIn = service.autoSignIn();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("loading");
    finishSignIn({ data: { session }, error: null });
    await signIn;
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("player");
    await service.signOut();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("signed out");
  });

  it("should be created", () => {
    service = getService();
    expect(service).toBeTruthy();
  });

  it("waits for the first OAuth deep link after opening the browser", async () => {
    service = getService();
    supabase.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: { user: { id: "player" } } },
      error: null
    });
    desktopAuthBridge.openInBrowser.mockImplementation(async () => {
      if (!oauthRedirectUrl) throw new Error("OAuth redirect URL was not captured");
      const nonce = new URL(oauthRedirectUrl).searchParams.get("desktop_auth_nonce");
      if (!nonce) throw new Error("OAuth redirect URL did not contain a nonce");

      deepLinkSubject.next(`com.fuzzywaddle.probablewaffle://other/callback?desktop_auth_nonce=${nonce}&code=wrong`);
      deepLinkSubject.next("com.fuzzywaddle.probablewaffle://auth/callback?desktop_auth_nonce=wrong-nonce&code=wrong");
      deepLinkSubject.next(`com.fuzzywaddle.probablewaffle://auth/callback?desktop_auth_nonce=${nonce}&code=test`);
    });

    await service.signInWithGoogle();

    if (!oauthRedirectUrl) throw new Error("OAuth redirect URL was not captured");
    const parsedOAuthRedirectUrl = new URL(oauthRedirectUrl);
    expect(parsedOAuthRedirectUrl.origin).toBe(window.location.origin);
    expect(parsedOAuthRedirectUrl.pathname).toBe("/assets/auth-callback.html");
    expect(desktopAuthBridge.initDeepLinkListener).toHaveBeenCalled();
    expect(desktopAuthBridge.openInBrowser).toHaveBeenCalledWith("https://accounts.google.com/oauth");
    expect(supabase.auth.exchangeCodeForSession).toHaveBeenCalledWith("test");
    expect(toast.showSuccess).toHaveBeenCalledWith("Signed in", expect.any(String));
    const listenerCallOrder = desktopAuthBridge.initDeepLinkListener.mock.invocationCallOrder[0];
    const openerCallOrder = desktopAuthBridge.openInBrowser.mock.invocationCallOrder[0];
    if (listenerCallOrder === undefined || openerCallOrder === undefined) {
      throw new Error("Expected deep-link listener initialization and browser opener calls");
    }
    expect(listenerCallOrder).toBeLessThan(openerCallOrder);
  });

  it("stops immediately when the system browser cannot be opened", async () => {
    service = getService();
    const openerError = new Error("opener failed");
    const consoleError = jest.spyOn(console, "error").mockImplementation();
    desktopAuthBridge.openInBrowser.mockRejectedValue(openerError);

    await service.signInWithGoogle();

    expect(service.processing).toBeNull();
    expect(supabase.auth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledWith("[AuthService] Tauri sign-in failed:", openerError);
  });

  it("cancels an active desktop sign-in and restores its idle state", async () => {
    service = getService();
    let browserOpenedResolve: (() => void) | undefined;
    const browserOpened = new Promise<void>((resolve) => {
      browserOpenedResolve = resolve;
    });
    desktopAuthBridge.openInBrowser.mockImplementation(async () => {
      browserOpenedResolve?.();
    });

    const signInPromise = service.signInWithGoogle();
    await browserOpened;

    expect(service.isDesktopSignInPending()).toBe(true);
    service.cancelSignIn();
    await signInPromise;

    expect(service.isDesktopSignInPending()).toBe(false);
    expect(service.processing).toBeNull();
    expect(supabase.auth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(supabase.auth.setSession).not.toHaveBeenCalled();
    expect(toast.showError).not.toHaveBeenCalled();
  });

  it("stops waiting when no OAuth callback arrives", async () => {
    service = getService();
    jest.useFakeTimers();
    const consoleError = jest.spyOn(console, "error").mockImplementation();
    let browserOpenedResolve: (() => void) | undefined;
    const browserOpened = new Promise<void>((resolve) => {
      browserOpenedResolve = resolve;
    });
    desktopAuthBridge.openInBrowser.mockImplementation(async () => {
      browserOpenedResolve?.();
    });

    try {
      const signInPromise = service.signInWithGoogle();
      await browserOpened;
      await jest.advanceTimersByTimeAsync(120_000);
      await signInPromise;

      expect(service.processing).toBeNull();
      expect(consoleError).toHaveBeenCalledWith("[AuthService] Tauri sign-in failed:", expect.anything());
    } finally {
      jest.useRealTimers();
    }
  });

  it("accepts implicit tokens only when the callback nonce matches", async () => {
    service = getService();
    desktopAuthBridge.openInBrowser.mockImplementation(async () => {
      if (!oauthRedirectUrl) throw new Error("OAuth redirect URL was not captured");
      const nonce = new URL(oauthRedirectUrl).searchParams.get("desktop_auth_nonce");
      if (!nonce) throw new Error("OAuth redirect URL did not contain a nonce");

      deepLinkSubject.next(
        `com.fuzzywaddle.probablewaffle://auth/callback?desktop_auth_nonce=${nonce}` +
          "&access_token=access&refresh_token=refresh"
      );
    });

    await service.signInWithGoogle();

    expect(supabase.auth.setSession).toHaveBeenCalledWith({
      access_token: "access",
      refresh_token: "refresh"
    });
  });

  it("uses GAME_APP_CONFIG deepLinkScheme on mobile Tauri builds", async () => {
    TestBed.overrideProvider(GAME_APP_CONFIG, {
      useValue: { appId: "com.fuzzywaddle.app", deepLinkScheme: "com.fuzzywaddle.app", appName: "Fuzzy Waddle" }
    });
    TestBed.overrideProvider(DESKTOP_AUTH_BRIDGE, {
      useValue: { ...desktopAuthBridge, isDesktop: false, isMobile: true }
    });
    service = getService();
    desktopAuthBridge.openInBrowser.mockImplementation(async () => {
      if (!oauthRedirectUrl) throw new Error("OAuth redirect URL was not captured");
      const redirect = new URL(oauthRedirectUrl);
      expect(redirect.searchParams.get("scheme")).toBe("com.fuzzywaddle.app");
      const nonce = redirect.searchParams.get("desktop_auth_nonce");
      if (!nonce) throw new Error("OAuth redirect URL did not contain a nonce");

      // Desktop scheme must be ignored when configured for mobile app scheme.
      deepLinkSubject.next(`com.fuzzywaddle.probablewaffle://auth/callback?desktop_auth_nonce=${nonce}&code=wrong`);
      deepLinkSubject.next(`com.fuzzywaddle.app://auth/callback?desktop_auth_nonce=${nonce}&code=mobile-code`);
    });

    await service.signInWithGoogle();

    expect(supabase.auth.exchangeCodeForSession).toHaveBeenCalledWith("mobile-code");
  });
});
