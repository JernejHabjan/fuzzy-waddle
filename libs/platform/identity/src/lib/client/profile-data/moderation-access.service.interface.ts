import type { Signal } from "@angular/core";
import type { ModerationAccess } from "../../user-moderation";

export interface ModerationAccessServiceInterface {
  readonly access: Signal<ModerationAccess | null>;
}
