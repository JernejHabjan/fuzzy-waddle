import { Location } from "@angular/common";
import { inject, Injectable, provideEnvironmentInitializer } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { NavigationEnd, NavigationStart, Router } from "@angular/router";
import type { AppBackNavigation } from "./app-back-navigation";

/** Tracks Back availability on browser history entries owned by the app. */
@Injectable({ providedIn: "root" })
export class AppBackService implements AppBackNavigation {
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private currentPath: string | undefined;
  private hasPreviousPage = false;
  private startedWithPreviousPage = false;

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.startedWithPreviousPage = this.readHistoryState().fuzzyWaddlePreviousPage === true;
      } else if (event instanceof NavigationEnd) {
        this.recordPage();
      }
    });
  }

  back(fallback: string, preferHistory = true): void {
    if (preferHistory && this.hasPreviousPage) {
      this.location.back();
    } else {
      void this.router.navigateByUrl(fallback, { replaceUrl: true });
    }
  }

  private recordPage(): void {
    const navigation = this.router.currentNavigation();
    if (!navigation || navigation.extras.skipLocationChange) return;

    const path = this.location.path(true);
    const state = this.readHistoryState();
    // Keep the flag on the browser entry so reloads and Back/Forward restore the same behavior.
    if (this.currentPath === undefined || navigation.trigger !== "imperative") {
      this.hasPreviousPage = state.fuzzyWaddlePreviousPage === true;
    } else {
      this.hasPreviousPage =
        this.startedWithPreviousPage || (!navigation.extras.replaceUrl && this.currentPath !== path);
    }

    this.currentPath = path;
    this.location.replaceState(path, "", { ...state, fuzzyWaddlePreviousPage: this.hasPreviousPage });
  }

  private readHistoryState(): Record<string, unknown> {
    const state = this.location.getState();
    return state && typeof state === "object" ? { ...state } : {};
  }
}

export function provideAppBackNavigation() {
  return provideEnvironmentInitializer(() => inject(AppBackService));
}
