import { signal } from "@angular/core";
import type { ModerationAccessServiceInterface } from "./moderation-access.service.interface";

export const moderationAccessServiceStub = { access: signal(null) } satisfies ModerationAccessServiceInterface;
