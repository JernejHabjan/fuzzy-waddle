import { InjectionToken } from "@angular/core";

export interface GameAppConfig {
  readonly appId: string;
  readonly deepLinkScheme: string;
  readonly appName?: string;
}

export const DEFAULT_GAME_APP_CONFIG: GameAppConfig = {
  appId: "com.fuzzywaddle.probablewaffle",
  deepLinkScheme: "com.fuzzywaddle.probablewaffle",
  appName: "Ashes of the Ancients"
};

export const GAME_APP_CONFIG = new InjectionToken<GameAppConfig>("GAME_APP_CONFIG", {
  providedIn: "root",
  factory: () => DEFAULT_GAME_APP_CONFIG
});
