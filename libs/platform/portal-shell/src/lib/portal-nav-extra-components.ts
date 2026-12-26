import { InjectionToken, type Type } from "@angular/core";

export type PortalNavExtraComponentLoader = () => Promise<Type<unknown>>;

export const PORTAL_NAV_EXTRA_COMPONENTS = new InjectionToken<readonly PortalNavExtraComponentLoader[]>(
  "PORTAL_NAV_EXTRA_COMPONENTS"
);
