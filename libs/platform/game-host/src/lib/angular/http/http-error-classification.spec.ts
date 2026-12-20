import { HttpErrorResponse } from "@angular/common/http";
import { getHttpErrorStatus, isTransientHttpOutageError } from "./http-error-classification";

describe("http-error-classification", () => {
  it("extracts numeric status from HttpErrorResponse and plain error objects", () => {
    expect(getHttpErrorStatus(new HttpErrorResponse({ status: 503 }))).toBe(503);
    expect(getHttpErrorStatus({ status: 400 })).toBe(400);
    expect(getHttpErrorStatus(new Error("network down"))).toBeUndefined();
    expect(getHttpErrorStatus(null)).toBeUndefined();
  });

  it("classifies offline, auth, timeout, rate-limit, and 5xx failures as transient outages", () => {
    for (const status of [0, 401, 403, 408, 429, 500, 502, 503]) {
      expect(isTransientHttpOutageError(new HttpErrorResponse({ status }))).toBe(true);
    }
    expect(isTransientHttpOutageError(new Error("offline"))).toBe(true);
  });

  it("classifies non-retryable 4xx payload errors as permanent rejections", () => {
    for (const status of [400, 404, 413, 422]) {
      expect(isTransientHttpOutageError(new HttpErrorResponse({ status }))).toBe(false);
    }
  });
});
