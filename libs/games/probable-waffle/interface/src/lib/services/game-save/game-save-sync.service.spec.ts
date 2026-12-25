import { TestBed } from "@angular/core/testing";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { BehaviorSubject, of, Subject, throwError } from "rxjs";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { GameSaveRepository } from "./game-save.repository";
import { GameSaveSyncService } from "./game-save-sync.service";

interface TestSaveRecord {
  id: string;
  syncState: string;
  scope: string;
  kind: string;
  revision: number;
}

function createHarness(options?: {
  saves?: TestSaveRecord[];
  http?: { get: jest.Mock; post: jest.Mock };
  sessionChanges?: BehaviorSubject<unknown>;
}) {
  const saves = options?.saves ?? [
    { id: "save-1", syncState: "local", scope: "skirmish", kind: "manual", revision: 1 }
  ];
  const http = options?.http ?? { get: jest.fn(() => of([])), post: jest.fn(() => of({})) };
  const repository = {
    listIncludingDeleted: jest.fn(async () => saves),
    upsert: jest.fn(async (_record: TestSaveRecord) => undefined),
    remove: jest.fn(async (_id: string) => undefined),
    applySyncResult: jest.fn(
      async (id: string, previous: TestSaveRecord | undefined, next: TestSaveRecord | undefined) => {
        if (saves.find((save) => save.id === id)?.revision !== previous?.revision) return;
        if (next) await repository.upsert(next);
        else await repository.remove(id);
      }
    )
  };
  TestBed.configureTestingModule({
    providers: [
      GameSaveSyncService,
      { provide: HttpClient, useValue: http },
      {
        provide: AuthService,
        useValue: {
          isAuthenticated: true,
          ...(options?.sessionChanges ? { sessionChanges: options.sessionChanges.asObservable() } : {})
        }
      },
      { provide: GameSaveRepository, useValue: repository }
    ]
  });
  return {
    service: TestBed.inject(GameSaveSyncService),
    http,
    repository
  };
}

async function flushAsyncTurns(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("GameSaveSyncService", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("pulls remote state before uploading queued local saves", async () => {
    const { service, http, repository } = createHarness();

    await service.flush();

    expect(http.get).toHaveBeenCalledTimes(1);
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(repository.upsert).toHaveBeenCalledWith(expect.objectContaining({ syncState: "synced" }));
  });

  it("applies an upload result to the revision sent even if a longer archive was written during the upload", async () => {
    const upload = new Subject<unknown>();
    const initial = { id: "archive", syncState: "local", scope: "skirmish", kind: "archive", revision: 1 };
    const saves = [initial];
    const http = { get: jest.fn(() => of([])), post: jest.fn(() => upload) };
    const { service, repository } = createHarness({ saves, http });
    const pending = service.flush();
    await flushAsyncTurns();
    expect(http.post).toHaveBeenCalledTimes(1);

    saves[0] = { ...initial, revision: 2 };
    upload.next({});
    await pending;

    expect(repository.applySyncResult).toHaveBeenCalledWith(initial.id, initial, { ...initial, syncState: "synced" });
    expect(repository.upsert).not.toHaveBeenCalled();
  });

  it("aborts queued POST uploads and backs off exponentially when remote pull fails offline", async () => {
    let now = 1_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);
    const offlineError = new HttpErrorResponse({ status: 0, statusText: "Unknown Error" });
    const http = {
      get: jest.fn(() => throwError(() => offlineError)),
      post: jest.fn(() => of({}))
    };
    const { service } = createHarness({
      http,
      saves: [
        { id: "save-1", syncState: "local", scope: "skirmish", kind: "manual", revision: 1 },
        { id: "save-2", syncState: "failed", scope: "skirmish", kind: "manual", revision: 1 }
      ]
    });

    await service.flush();
    expect(http.get).toHaveBeenCalledTimes(1);
    expect(http.post).not.toHaveBeenCalled();

    // Immediate retry within 5s backoff window makes no remote requests.
    now += 4_999;
    await service.flush();
    expect(http.get).toHaveBeenCalledTimes(1);

    // After 5s passes, one retry attempt runs and doubles the next backoff to 10s.
    now += 1;
    await service.flush();
    expect(http.get).toHaveBeenCalledTimes(2);
    expect(http.post).not.toHaveBeenCalled();

    now += 9_999;
    await service.flush();
    expect(http.get).toHaveBeenCalledTimes(2);

    now += 1;
    await service.flush();
    expect(http.get).toHaveBeenCalledTimes(3);
  });

  it("stops remaining uploads on the first offline POST failure and preserves deleted tombstones", async () => {
    let now = 2_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);
    const offlineError = new HttpErrorResponse({ status: 0, statusText: "Unknown Error" });
    const http = {
      get: jest.fn(() => of([])),
      post: jest.fn(() => throwError(() => offlineError))
    };
    const { service, repository } = createHarness({
      http,
      saves: [
        { id: "save-deleted", syncState: "deleted", scope: "skirmish", kind: "manual", revision: 2 },
        { id: "save-local", syncState: "local", scope: "skirmish", kind: "manual", revision: 1 }
      ]
    });

    await service.flush();

    expect(http.post).toHaveBeenCalledTimes(1);
    expect(repository.upsert).not.toHaveBeenCalled();

    // Within backoff window, subsequent flushes are skipped.
    now += 2_000;
    await service.flush();
    expect(http.get).toHaveBeenCalledTimes(1);
    expect(http.post).toHaveBeenCalledTimes(1);

    // Browser reconnect resets backoff so sync resumes immediately.
    http.post.mockImplementation(() => of({}));
    window.dispatchEvent(new Event("online"));
    await flushAsyncTurns();

    expect(http.get).toHaveBeenCalledTimes(2);
    expect(http.post).toHaveBeenCalledTimes(3);
    expect(repository.remove).toHaveBeenCalledWith("save-deleted");
    expect(repository.upsert).toHaveBeenCalledWith(expect.objectContaining({ id: "save-local", syncState: "synced" }));
  });

  it("does not resend non-retryable 4xx save failures for the same revision while still uploading valid saves", async () => {
    const badRequestError = new HttpErrorResponse({ status: 400, statusText: "Bad Request" });
    const saves: TestSaveRecord[] = [
      { id: "save-bad", syncState: "local", scope: "skirmish", kind: "manual", revision: 1 },
      { id: "save-good", syncState: "local", scope: "skirmish", kind: "manual", revision: 1 }
    ];
    const http = {
      get: jest.fn(() => of([])),
      post: jest.fn((_url: string, payload: { id: string }) =>
        payload.id === "save-bad" ? throwError(() => badRequestError) : of({})
      )
    };
    const { service, repository } = createHarness({ http, saves });

    await service.flush();

    expect(http.post).toHaveBeenCalledTimes(2);
    expect(repository.upsert).toHaveBeenCalledWith(expect.objectContaining({ id: "save-bad", syncState: "failed" }));
    expect(repository.upsert).toHaveBeenCalledWith(expect.objectContaining({ id: "save-good", syncState: "synced" }));

    // Next flush skips save-bad at revision 1 without resending it, even though backoff was not triggered.
    saves[0] = { ...saves[0], syncState: "failed" };
    saves[1] = { ...saves[1], syncState: "synced" };
    await service.flush();
    expect(http.post).toHaveBeenCalledTimes(2);

    // A new revision for save-bad is eligible for upload again.
    saves[0] = { ...saves[0], syncState: "local", revision: 2 };
    await service.flush();
    expect(http.post).toHaveBeenCalledTimes(3);
  });

  it("keeps active backoff when sessionChanges re-emits the same token", async () => {
    let now = 3_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);
    const sessionChanges = new BehaviorSubject<{ access_token: string } | null>({ access_token: "token-1" });
    const offlineError = new HttpErrorResponse({ status: 0, statusText: "Unknown Error" });
    const http = {
      get: jest.fn(() => throwError(() => offlineError)),
      post: jest.fn(() => of({}))
    };

    createHarness({ http, sessionChanges });
    await flushAsyncTurns();
    expect(http.get).toHaveBeenCalledTimes(1);

    now += 1_000;
    sessionChanges.next({ access_token: "token-1" });
    await flushAsyncTurns();
    expect(http.get).toHaveBeenCalledTimes(1);

    // A fresh token resets backoff and allows a single sync attempt.
    sessionChanges.next({ access_token: "token-2" });
    await flushAsyncTurns();
    expect(http.get).toHaveBeenCalledTimes(2);
  });
});
