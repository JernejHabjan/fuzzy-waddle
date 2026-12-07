/** Extracts a numeric HTTP status when Angular's `HttpErrorResponse` or a test double supplies one. */
export function getHttpErrorStatus(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "status" in error && typeof error.status === "number") {
    return error.status;
  }
  return undefined;
}

/**
 * Classifies errors where the remote backend cannot currently accept requests (offline/network error,
 * auth rejection, timeout, rate limit, or 5xx). Non-retryable 4xx payload errors (such as 400, 413, or 422)
 * return `false` so callers can avoid retrying identical rejected payloads while continuing valid work.
 */
export function isTransientHttpOutageError(error: unknown): boolean {
  const status = getHttpErrorStatus(error);
  return (
    status === undefined ||
    status === 0 ||
    status === 401 ||
    status === 403 ||
    status === 408 ||
    status === 429 ||
    status >= 500
  );
}
