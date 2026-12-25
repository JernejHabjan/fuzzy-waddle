import type { AuthUser } from "@supabase/supabase-js";
import type { Observable } from "rxjs";
import type { PartyCommand, PartySnapshot } from "../../social/party";
import type { SocialUserId } from "../../social/social-identifiers";

export interface PartyServiceInterface {
  readonly changes: Observable<readonly SocialUserId[]>;
  snapshot(user: AuthUser): Promise<PartySnapshot>;
  command(user: AuthUser, command: PartyCommand): Promise<PartySnapshot>;
}
