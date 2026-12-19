import type { AuthUser } from "@supabase/supabase-js";
import type { GameInstanceId } from "@fuzzy-waddle/platform-game-sessions";
import type { LobbyAdmissionInvitation } from "@fuzzy-waddle/probable-waffle-protocol";

export interface LobbyAdmissionServiceInterface {
  invite(actor: AuthUser, gameId: GameInstanceId, friendId?: string): Promise<void>;
  list(actor: AuthUser): Promise<LobbyAdmissionInvitation[]>;
  accept(actor: AuthUser, id: string): Promise<GameInstanceId>;
  decline(actor: AuthUser, id: string): void;
}
