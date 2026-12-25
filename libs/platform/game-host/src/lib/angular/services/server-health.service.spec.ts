import { TestBed } from "@angular/core/testing";
import { HttpClient, provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { NavigationEnd, Router } from "@angular/router";
import { firstValueFrom, Subject } from "rxjs";
import { environment } from "../../environments/environment";
import { ServerHealthService } from "./server-health.service";
import { serverHealthInterceptor } from "./server-health.interceptor";

const HEALTH_URL = `${environment.api}api/health`;

describe("ServerHealthService", () => {
  let service: ServerHealthService;
  let httpTesting: HttpTestingController;
  let httpClient: HttpClient;
  let routerEvents$: Subject<unknown>;

  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    routerEvents$ = new Subject<unknown>();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([serverHealthInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: { events: routerEvents$.asObservable() } }
      ]
    });
    httpTesting = TestBed.inject(HttpTestingController);
    httpClient = TestBed.inject(HttpClient);
    service = TestBed.inject(ServerHealthService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("should be created", () => {
    httpTesting.expectOne(HEALTH_URL).flush("ok");
    expect(service).toBeTruthy();
  });

  it("backs off re-checks when the server is down and recovers after cooldown", async () => {
    let now = 1_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);

    httpTesting.expectOne(HEALTH_URL).error(new ProgressEvent("error"));
    await service.checkHealth();
    expect(service.serverUnavailable).toBe(true);

    // Within 5s backoff window, checkHealth does not issue another request.
    now += 4_999;
    await service.checkHealth();
    httpTesting.expectNone(HEALTH_URL);

    // After 5s passes, checkHealth re-probes and recovers to available.
    now += 1;
    const recovery = service.checkHealth();
    httpTesting.expectOne(HEALTH_URL).flush("ok");
    await recovery;

    expect(service.serverAvailable).toBe(true);
    httpTesting.verify();
  });

  it("resets backoff and re-checks immediately on browser online event", async () => {
    let now = 2_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);

    httpTesting.expectOne(HEALTH_URL).error(new ProgressEvent("error"));
    await service.checkHealth();
    expect(service.serverUnavailable).toBe(true);

    now += 1_000;
    window.dispatchEvent(new Event("online"));
    httpTesting.expectOne(HEALTH_URL).flush("ok");
    await service.checkHealth();

    expect(service.serverAvailable).toBe(true);
    httpTesting.verify();
  });

  it("re-evaluates on focus and route changes only after cooldown elapses (#1050)", async () => {
    let now = 3_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);

    httpTesting.expectOne(HEALTH_URL).flush("ok");
    await service.checkHealth();
    expect(service.serverAvailable).toBe(true);

    // Within cooldown window, focus and route navigation do NOT trigger extra probes.
    now += ServerHealthService.RECHECK_COOLDOWN_MS - 1;
    window.dispatchEvent(new Event("focus"));
    routerEvents$.next(new NavigationEnd(1, "/aota", "/aota/skirmish"));
    httpTesting.expectNone(HEALTH_URL);

    // Once cooldown elapses, route navigation re-evaluates and detects server going down.
    now += 1;
    routerEvents$.next(new NavigationEnd(2, "/aota/skirmish", "/aota/online"));
    httpTesting.expectOne(HEALTH_URL).error(new ProgressEvent("error"));
    await service.checkHealth();
    expect(service.serverUnavailable).toBe(true);

    // After backoff elapses, tab focus re-evaluates and recovers.
    now += 5_000;
    window.dispatchEvent(new Event("focus"));
    httpTesting.expectOne(HEALTH_URL).flush("ok");
    await service.checkHealth();
    expect(service.serverAvailable).toBe(true);
    httpTesting.verify();
  });

  it("marks down on browser offline event and reacts to backend API failures/recoveries via interceptor (#1050)", async () => {
    httpTesting.expectOne(HEALTH_URL).flush("ok");
    await service.checkHealth();
    expect(service.serverAvailable).toBe(true);

    window.dispatchEvent(new Event("offline"));
    expect(service.serverUnavailable).toBe(true);

    // Successful API call marks server reachable immediately without an extra health probe.
    const okReq = firstValueFrom(httpClient.get(`${environment.api}api/profile`));
    httpTesting.expectOne(`${environment.api}api/profile`).flush({ ok: true });
    await okReq;
    expect(service.serverAvailable).toBe(true);

    // 503 gateway error from API marks server down.
    const failReq = firstValueFrom(httpClient.get(`${environment.api}api/profile`)).catch(() => undefined);
    httpTesting.expectOne(`${environment.api}api/profile`).flush("unavailable", {
      status: 503,
      statusText: "Service Unavailable"
    });
    await failReq;
    expect(service.serverUnavailable).toBe(true);
    httpTesting.verify();
  });
});
