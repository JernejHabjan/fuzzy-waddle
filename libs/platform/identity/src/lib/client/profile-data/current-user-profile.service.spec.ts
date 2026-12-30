import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { environment } from "@fuzzy-waddle/environments/environment";
import { AuthService } from "../auth/auth.service";
import type { CurrentUserProfileDto } from "../../current-user-profile";
import { ModerationAccessService } from "./moderation-access.service";
import type { ModerationAccess } from "../../user-moderation";
import { CurrentUserProfileService } from "./current-user-profile.service";

describe("CurrentUserProfileService", () => {
  let service: CurrentUserProfileService;
  let httpTesting: HttpTestingController;
  const access = signal<ModerationAccess | null>(null);
  const authService = {
    userId: "user-1" as string | null,
    ensureAuthReady: jest.fn().mockResolvedValue(null)
  };

  beforeEach(() => {
    authService.userId = "user-1";
    access.set(null);
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authService },
        { provide: ModerationAccessService, useValue: { access } }
      ]
    });
    service = TestBed.inject(CurrentUserProfileService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    jest.restoreAllMocks();
  });

  it("reuses the in-flight current-profile request", async () => {
    const first = service.getCurrentUserProfile();
    const second = service.getCurrentUserProfile();
    const profile = { id: "user-1", displayName: "Player" } as CurrentUserProfileDto;
    await Promise.resolve();

    httpTesting.expectOne(`${environment.api}api/profile/me`).flush(profile);

    await expect(first).resolves.toEqual(profile);
    await expect(second).resolves.toEqual(profile);
  });

  it("returns null without requesting when no user is authenticated", async () => {
    authService.userId = null;

    await expect(service.getCurrentUserProfile()).resolves.toBeNull();
    httpTesting.expectNone(`${environment.api}api/profile/me`);
  });

  it("backs off after an offline error and retries once cooldown elapses or forceRefresh is requested", async () => {
    let now = 1_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);
    const profile = { id: "user-1", displayName: "Player" } as CurrentUserProfileDto;

    const failed = service.getCurrentUserProfile();
    await Promise.resolve();
    httpTesting.expectOne(`${environment.api}api/profile/me`).error(new ProgressEvent("error"));
    await expect(failed).resolves.toBeNull();

    // Within 5s cooldown, subsequent calls return null without hitting the API.
    now += 4_999;
    await expect(service.getCurrentUserProfile()).resolves.toBeNull();
    httpTesting.expectNone(`${environment.api}api/profile/me`);

    // Explicit forceRefresh bypasses cooldown and succeeds when server is back.
    const forced = service.getCurrentUserProfile(true);
    await Promise.resolve();
    httpTesting.expectOne(`${environment.api}api/profile/me`).flush(profile);
    await expect(forced).resolves.toEqual(profile);
  });
  it("uses live moderation in preference to a cached profile", async () => {
    const original = service.getCurrentUserProfile();
    await Promise.resolve();
    httpTesting.expectOne(`${environment.api}api/profile/me`).flush({
      id: "user-1",
      isBanned: true,
      accountStatus: "disabled",
      moderationNote: "Note"
    });
    await expect(original).resolves.toMatchObject({ isBanned: true });
    access.set({ isBanned: false, bannedUntil: null });
    await expect(service.getCurrentUserProfile()).resolves.toMatchObject({
      isBanned: false,
      accountStatus: "active",
      moderationNote: null
    });
  });
});
