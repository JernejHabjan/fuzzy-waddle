import type { NavigationExtras, ParamMap, Router } from "@angular/router";
import { environment } from "@fuzzy-waddle/environments/environment";

/** Match setup may redirect twice before Phaser starts. Carry only the development weather flags. */
export function navigateWithWeatherPreview(
  router: Router,
  commands: string[],
  requestedParams?: ParamMap,
  extras?: NavigationExtras
): Promise<boolean> {
  if (!environment.production) {
    const params = requestedParams ?? router.parseUrl(router.url).queryParamMap;
    const preview = params.get("weatherPreview");
    const showZones = params.has("weatherZones");
    if (preview || showZones) {
      return router.navigate(commands, {
        ...extras,
        queryParams: {
          ...extras?.queryParams,
          ...(preview ? { weatherPreview: preview } : {}),
          ...(showZones ? { weatherZones: params.get("weatherZones") ?? "" } : {})
        }
      });
    }
  }
  return extras ? router.navigate(commands, extras) : router.navigate(commands);
}
