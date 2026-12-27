import { TestBed } from "@angular/core/testing";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { of, throwError } from "rxjs";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { AudioAtlasService } from "../audio-atlas/audio-atlas.service";
import { audioAtlasServiceStub } from "../audio-atlas/audio-atlas.service.stub";
import { AchievementNotificationService } from "../achievement-notification.service";
import { AchievementService } from "./achievement.service";
import { AchievementType } from "./achievement-type";
import { SteamService } from "@fuzzy-waddle/platform-game-host/angular/services/steam.service";
import { SteamServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/steam.service.stub";

describe("AchievementService", () => {
  let service: AchievementService;
  let http: { get: jest.Mock; post: jest.Mock };
  let steamStub: SteamServiceStub;
  const auth = {
    isAuthenticated: true,
    userId: "user-1" as string | null,
    ensureAuthReady: jest.fn().mockResolvedValue(null)
  };

  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    auth.isAuthenticated = true;
    auth.userId = "user-1";
    steamStub = new SteamServiceStub();
    http = {
      get: jest.fn(() => of([])),
      post: jest.fn(() => of(undefined))
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: HttpClient, useValue: http },
        { provide: AuthService, useValue: auth },
        { provide: SteamService, useValue: steamStub },
        {
          provide: AudioAtlasService,
          useValue: { ...audioAtlasServiceStub, playSound: jest.fn().mockResolvedValue(0) }
        },
        { provide: AchievementNotificationService, useValue: { showAchievementNotification: jest.fn() } }
      ]
    });
    service = TestBed.inject(AchievementService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });

  it("aborts unlock POST and backs off when remote achievement load fails offline", async () => {
    let now = 1_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);
    const offlineError = new HttpErrorResponse({ status: 0, statusText: "Unknown Error" });
    http.get.mockImplementation(() => throwError(() => offlineError));

    await expect(service.unlockAchievement(AchievementType.FIRST_STEPS)).resolves.toBe(false);
    expect(http.get).toHaveBeenCalledTimes(1);
    expect(http.post).not.toHaveBeenCalled();

    // Within 5s cooldown, repeated load/unlock calls make no remote requests.
    now += 4_999;
    await expect(service.unlockAchievement(AchievementType.FIRST_STEPS)).resolves.toBe(false);
    expect(http.get).toHaveBeenCalledTimes(1);
    expect(http.post).not.toHaveBeenCalled();

    // Browser online event resets backoff so unlock succeeds once server is back.
    http.get.mockImplementation(() => of([]));
    window.dispatchEvent(new Event("online"));
    await expect(service.unlockAchievement(AchievementType.FIRST_STEPS)).resolves.toBe(true);
    expect(http.post).toHaveBeenCalledTimes(1);
  });

  it("does not resend non-retryable 4xx unlock rejections for the same achievement", async () => {
    const badRequest = new HttpErrorResponse({ status: 400, statusText: "Bad Request" });
    http.post.mockImplementation(() => throwError(() => badRequest));

    await expect(service.unlockAchievement(AchievementType.FIRST_STEPS)).resolves.toBe(false);
    expect(http.post).toHaveBeenCalledTimes(1);

    await expect(service.unlockAchievement(AchievementType.FIRST_STEPS)).resolves.toBe(false);
    expect(http.post).toHaveBeenCalledTimes(1);
  });

  it("unlocks achievements on Steam even when the player is not signed in to Supabase", async () => {
    auth.isAuthenticated = false;
    steamStub.status = { enabled: true, initialized: true, appId: 480, personaName: "Commander" };

    await expect(service.unlockAchievement(AchievementType.FIRST_STEPS)).resolves.toBe(true);
    expect(steamStub.unlockedAchievements).toEqual([AchievementType.FIRST_STEPS]);
    expect(http.post).not.toHaveBeenCalled();
  });
});
