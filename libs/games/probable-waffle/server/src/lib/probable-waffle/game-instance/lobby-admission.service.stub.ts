import type { LobbyAdmissionServiceInterface } from "./lobby-admission.service.interface";

export const lobbyAdmissionServiceStub = {
  invite: async () => undefined,
  list: async () => [],
  accept: async () => "game",
  decline: () => undefined
} satisfies LobbyAdmissionServiceInterface;
