import type { SupabaseProviderService } from "@fuzzy-waddle/platform-database-schema/server/supabase-provider/supabase-provider.service";
import { EMPTY, Subject } from "rxjs";
import type { ModerationAccess } from "../../user-moderation";
import type { UserProfilesService } from "../user-profiles/user-profiles.service";
import { PartyService } from "./party.service";
import type { PresenceService } from "./presence.service";
import type { SocialService } from "./social.service";

describe("PartyService moderation invalidation", () => {
  it("uses the normal party change stream after moderation mutates membership", () => {
    const moderationChanges = new Subject<ModerationAccess & { userId: string; affectedUserIds: string[] }>();
    const service = new PartyService(
      {} as SupabaseProviderService,
      { changes: EMPTY } as unknown as PresenceService,
      { relationshipChanges: EMPTY } as unknown as SocialService,
      { moderationChanges } as unknown as UserProfilesService
    );
    const changes = jest.fn();
    service.onModuleInit();
    service.changes.subscribe(changes);

    moderationChanges.next({
      userId: "member",
      affectedUserIds: ["member", "leader"],
      isBanned: true,
      bannedUntil: null
    });

    expect(changes).toHaveBeenCalledWith(["member", "leader"]);
    service.onModuleDestroy();
  });
});
