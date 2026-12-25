import type { Signal } from "@angular/core";
import type { PartyCommand, PartySnapshot, PublicSocialProfile } from "@fuzzy-waddle/platform-identity";
import type { LobbyAdmissionInvitation, MatchmakingSearchStatus } from "@fuzzy-waddle/probable-waffle-protocol";
import type { GameInstanceId } from "@fuzzy-waddle/platform-game-sessions";

export interface PartyClientServiceInterface {
  readonly state: Signal<PartySnapshot | null>;
  readonly lobbyInvites: Signal<readonly LobbyAdmissionInvitation[]>;
  readonly queue: Signal<MatchmakingSearchStatus>;
  refresh(): Promise<void>;
  listFriends(): Promise<readonly PublicSocialProfile[]>;
  claimMatch(id: GameInstanceId): boolean;
  releaseMatch(id: GameInstanceId): void;
  command(command: PartyCommand): Promise<void>;
  inviteLobby(game: GameInstanceId, friendId?: string): Promise<void>;
  acceptLobby(id: string): Promise<GameInstanceId>;
  declineLobby(id: string): Promise<void>;
  confirmMatchmaking(): Promise<void>;
  declineMatchmaking(): Promise<void>;
}
