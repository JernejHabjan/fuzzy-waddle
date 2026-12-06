import { TestBed } from "@angular/core/testing";
import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import {
  AOTA_CAMPAIGN_PROGRESSION_REGISTRY,
  createInitialCampaignProfile
} from "@fuzzy-waddle/probable-waffle-campaign";
import { CampaignProfileService } from "../campaign-profile.service";

describe("CampaignProfileService", () => {
  const auth = { isAuthenticated: false };
  let service: CampaignProfileService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    auth.isAuthenticated = false;
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: auth }]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    jest.restoreAllMocks();
  });

  it("migrates completion-only guest progress without losing the original record", async () => {
    localStorage.setItem(
      "aota-campaign-progress",
      JSON.stringify({ completedMissions: [{ missionId: "dreams", completedAt: "2026-07-20T10:00:00.000Z" }] })
    );
    service = TestBed.inject(CampaignProfileService);

    await service.load();

    expect(service.profileData().completedMissions).toEqual([
      { missionId: "dreams", completedAt: "2026-07-20T10:00:00.000Z" }
    ]);
    expect(localStorage.getItem("aota-campaign-progress")).not.toBeNull();
  });

  it("loads, merges, and starts an authenticated run with profile/loadout identity", async () => {
    auth.isAuthenticated = true;
    service = TestBed.inject(CampaignProfileService);
    const profile = createInitialCampaignProfile(AOTA_CAMPAIGN_PROGRESSION_REGISTRY);
    const loading = service.load();
    http.expectOne((request) => request.url.endsWith("/campaign/profile")).flush({ profile, completedMissions: [] });
    await Promise.resolve();
    http.expectOne((request) => request.url.endsWith("/campaign/merge")).flush({ profile, completedMissions: [] });
    await loading;

    const starting = service.startRun("dreams", "hard");
    await Promise.resolve();
    const request = http.expectOne((candidate) => candidate.url.endsWith("/campaign/runs"));
    expect(request.request.body).toMatchObject({
      missionId: "dreams",
      difficulty: "hard",
      baseProfileRevision: 0,
      selectedLoadoutIds: []
    });
    expect(request.request.body.loadoutSnapshotHash).toMatch(/^[0-9a-f]{8}$/);
    request.flush({});
    expect((await starting).missionRevision).toBeGreaterThan(0);
  });

  it("rejects replay reward commits locally without mutating the profile or calling the API", async () => {
    service = TestBed.inject(CampaignProfileService);
    const before = service.profile();
    const result = await service.commitVictory({
      runId: "run-1",
      missionId: "dreams",
      missionRevision: 1,
      baseProfileRevision: 0,
      discoveredRewardIds: ["story"],
      completedObjectiveIds: [],
      difficulty: "normal",
      outcome: "victory",
      replayPlayback: true,
      integrity: { eligibleForRewards: false, invalidationReasons: ["replay-playback"] }
    });

    expect(result?.status).toBe("rejected");
    expect(service.profile()).toEqual(before);
  });

  it("backs off repeated offline loads and keeps local cinematic state without throwing", async () => {
    let now = 1_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);
    auth.isAuthenticated = true;
    service = TestBed.inject(CampaignProfileService);

    const firstLoad = service.load();
    http.expectOne((request) => request.url.endsWith("/campaign/profile")).error(new ProgressEvent("error"));
    await firstLoad;

    expect(service.syncState()).toBe("error");

    // Within 5s cooldown, repeated load() and markCinematicSeen() make no extra HTTP calls.
    now += 4_999;
    await service.load();
    await service.markCinematicSeen("prologue-intro");
    expect(service.profile().seenCinematicIds).toContain("prologue-intro");
    http.expectNone((request) => request.url.endsWith("/campaign/profile"));
    http.expectNone((request) => request.url.endsWith("/campaign/merge"));

    // After cooldown passes, load() retries once and recovers.
    const profile = createInitialCampaignProfile(AOTA_CAMPAIGN_PROGRESSION_REGISTRY);
    now += 1;
    const retryLoad = service.load();
    http.expectOne((request) => request.url.endsWith("/campaign/profile")).flush({ profile, completedMissions: [] });
    await Promise.resolve();
    http.expectOne((request) => request.url.endsWith("/campaign/merge")).flush({ profile, completedMissions: [] });
    await retryLoad;

    expect(service.syncState()).toBe("synced");
  });

  it("distinguishes offline outages from 409 multi-device conflicts when persisting profile edits", async () => {
    auth.isAuthenticated = true;
    service = TestBed.inject(CampaignProfileService);

    const offlineSave = service.selectActiveLoadouts([]);
    http.expectOne((request) => request.url.endsWith("/campaign/profile")).error(new ProgressEvent("error"));
    await offlineSave;
    expect(service.error()).toContain("Reconnect");

    const conflictSave = service.selectActiveLoadouts([]);
    http
      .expectOne((request) => request.url.endsWith("/campaign/profile"))
      .flush("conflict", { status: 409, statusText: "Conflict" });
    await conflictSave;
    expect(service.error()).toContain("another device");
  });
});
