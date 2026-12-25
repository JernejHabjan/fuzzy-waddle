import { signal } from "@angular/core";
import type { PartyClientServiceInterface } from "./party-client.service.interface";

export const partyClientServiceStub = {
  state: signal(null),
  lobbyInvites: signal([]),
  queue: signal({ state: "idle" } as const),
  refresh: async () => undefined,
  listFriends: async () => [],
  claimMatch: () => true,
  releaseMatch: () => undefined,
  command: async () => undefined,
  inviteLobby: async () => undefined,
  acceptLobby: async () => "game",
  declineLobby: async () => undefined,
  confirmMatchmaking: async () => undefined,
  declineMatchmaking: async () => undefined
} satisfies PartyClientServiceInterface;
