import { HttpErrorResponse, HttpResponse, type HttpInterceptorFn } from "@angular/common/http";
import { inject } from "@angular/core";
import { tap } from "rxjs";
import { environment } from "../../environments/environment";
import { ServerHealthService } from "./server-health.service";

const UNAVAILABLE_HTTP_STATUSES = new Set([0, 502, 503, 504]);

/**
 * Observes backend API traffic so {@link ServerHealthService} reacts to real network/gateway failures
 * and recoveries without polling `/api/health`.
 */
export const serverHealthInterceptor: HttpInterceptorFn = (req, next) => {
  const apiBase = environment.api;
  const healthUrl = `${apiBase}api/health`;
  if (!apiBase || !req.url.startsWith(apiBase) || req.url.startsWith(healthUrl)) {
    return next(req);
  }

  const serverHealth = inject(ServerHealthService);
  return next(req).pipe(
    tap({
      next: (event) => {
        if (event instanceof HttpResponse) {
          serverHealth.notifyServerReachable();
        }
      },
      error: (err: unknown) => {
        if (err instanceof HttpErrorResponse && UNAVAILABLE_HTTP_STATUSES.has(err.status)) {
          serverHealth.notifyServerError();
        }
      }
    })
  );
};
