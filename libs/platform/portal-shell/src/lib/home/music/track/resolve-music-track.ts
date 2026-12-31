import { inject } from "@angular/core";
import { RedirectCommand, Router, type ResolveFn } from "@angular/router";
import { MUSIC_LIBRARY_PATH, MUSIC_TRACKS, type MusicTrack } from "../../../music-track";

/** Resolves only tracks shipped by the current portal host. */
export const resolveMusicTrack: ResolveFn<MusicTrack> = (route) => {
  const slug = route.paramMap.get("slug");
  const track = inject(MUSIC_TRACKS).find((candidate) => candidate.slug === slug);
  return track ?? new RedirectCommand(inject(Router).createUrlTree([MUSIC_LIBRARY_PATH]), { replaceUrl: true });
};
