import { EMPTY } from "rxjs";
import type { PartyServiceInterface } from "./party.service.interface";

export const partyServiceStub = {
  changes: EMPTY,
  snapshot: async () => ({ party: null, invitations: [] }),
  command: async () => ({ party: null, invitations: [] })
} satisfies PartyServiceInterface;
