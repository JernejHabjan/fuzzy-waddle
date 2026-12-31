import { inject } from "@angular/core";
import { Router, type Route } from "@angular/router";
import { MUSIC_LIBRARY_PATH } from "../../music-track";

/** Static directory-index hosts can add a slash before the Angular app boots. */
export const musicTrailingSlashRoute: Route = {
  matcher: (segments, group) => {
    const isMusicPage =
      !group.hasChildren() &&
      segments[0]?.path === MUSIC_LIBRARY_PATH &&
      (segments.length === 2 || segments.length === 3) &&
      segments.at(-1)?.path === "";
    return isMusicPage ? { consumed: segments } : null;
  },
  redirectTo: ({ url, queryParams, fragment }) =>
    inject(Router).createUrlTree(["/", ...url.slice(0, -1).map(({ path }) => path)], {
      queryParams,
      fragment: fragment ?? undefined
    })
};
