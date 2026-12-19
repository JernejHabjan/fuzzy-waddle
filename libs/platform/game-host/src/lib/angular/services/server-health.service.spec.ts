import { TestBed } from "@angular/core/testing";
import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { environment } from "../../environments/environment";
import { ServerHealthService } from "./server-health.service";

const HEALTH_URL = `${environment.api}api/health`;

describe("ServerHealthService", () => {
  let service: ServerHealthService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    httpTesting = TestBed.inject(HttpTestingController);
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
});
