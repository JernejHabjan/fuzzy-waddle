import { asSocialUserId } from "../../social/social-identifiers";
import { PresenceState } from "../../social/presence";
import { PRESENCE_RECONNECT_GRACE_MS, PresenceService } from "./presence.service";

describe("PresenceService", () => {
  const userId = asSocialUserId("11111111-1111-4111-8111-111111111111");
  let service: PresenceService;

  beforeEach(() => {
    jest.useFakeTimers();
    service = new PresenceService();
  });

  afterEach(() => {
    service.onModuleDestroy();
    jest.useRealTimers();
  });

  it("counts unique sockets and ignores duplicate and unknown disconnects", () => {
    const changed = jest.fn();
    service.changes.subscribe(changed);
    service.registerConnection("first", userId);
    service.registerConnection("first", userId);
    service.registerConnection("second", userId);
    service.deregisterConnection("first");
    service.deregisterConnection("first");
    service.deregisterConnection("unknown");
    jest.advanceTimersByTime(PRESENCE_RECONNECT_GRACE_MS);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(service.getState(userId)).toBe(PresenceState.Online);

    service.deregisterConnection("second");
    jest.advanceTimersByTime(PRESENCE_RECONNECT_GRACE_MS);
    expect(changed).toHaveBeenLastCalledWith({ userId, state: PresenceState.Offline, revision: 2 });
  });

  it("recovers within grace without an extra transition", () => {
    const changed = jest.fn();
    service.changes.subscribe(changed);
    service.registerConnection("first", userId);
    service.deregisterConnection("first");
    jest.advanceTimersByTime(PRESENCE_RECONNECT_GRACE_MS / 2);
    service.registerConnection("replacement", userId);
    jest.advanceTimersByTime(PRESENCE_RECONNECT_GRACE_MS);
    expect(service.getState(userId)).toBe(PresenceState.Online);
    expect(changed).toHaveBeenCalledTimes(1);
  });
});
