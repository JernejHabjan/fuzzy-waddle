import { EMPTY } from "rxjs";
import { PresenceState } from "../../social/presence";
import type { PresenceServiceInterface } from "./presence.service.interface";

export const presenceServiceStub = {
  changes: EMPTY,
  revision: 0,
  registerConnection: () => undefined,
  deregisterConnection: () => undefined,
  getState: () => PresenceState.Offline,
  onlineUserIds: () => [],
  setActivity: () => undefined,
  advanceRevision: () => 0
} satisfies PresenceServiceInterface;
