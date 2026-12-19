import { FriendRelationshipStatus } from "@fuzzy-waddle/platform-database-schema";
import type { AuthUser } from "@supabase/supabase-js";
import { Subject } from "rxjs";
import type { Socket } from "socket.io";
import type { SocketConnectionAuthService } from "../auth/socket-connection-auth.service";
import { asSocialUserId, type SocialUserId } from "../../social/social-identifiers";
import { GatewayPresenceEvent, PresenceState } from "../../social/presence";
import { PresenceGateway, userPresenceRoom } from "./presence.gateway";
import { PRESENCE_RECONNECT_GRACE_MS, PresenceService } from "./presence.service";
import type { SocialService } from "./social.service";

describe("PresenceGateway", () => {
  const userId = asSocialUserId("11111111-1111-4111-8111-111111111111");
  const friendId = asSocialUserId("22222222-2222-4222-8222-222222222222");
  const user = { id: userId } as AuthUser;
  const relationship = { status: FriendRelationshipStatus.Accepted, user: { id: friendId } };
  const makeSocket = () => ({
    id: "socket-id",
    connected: true,
    user,
    join: jest.fn(),
    disconnect: jest.fn(),
    emit: jest.fn()
  });
  const flush = async () => {
    await Promise.resolve();
  };
  let service: PresenceService;
  let gateway: PresenceGateway;
  let authenticateSocket: jest.Mock;
  let getSnapshot: jest.Mock;
  let emit: jest.Mock;
  let to: jest.Mock;
  let changes: Subject<readonly SocialUserId[]>;

  beforeEach(() => {
    jest.useFakeTimers();
    service = new PresenceService();
    authenticateSocket = jest.fn().mockResolvedValue(true);
    getSnapshot = jest.fn().mockResolvedValue({ relationships: [relationship], blocks: [] });
    changes = new Subject();
    emit = jest.fn();
    to = jest.fn().mockReturnValue({ emit });
    gateway = new PresenceGateway({ authenticateSocket } as unknown as SocketConnectionAuthService, service, {
      getSnapshot,
      relationshipChanges: changes
    } as unknown as SocialService);
    Object.assign(gateway, { server: { to } });
    gateway.onModuleInit();
  });

  afterEach(() => {
    gateway.onModuleDestroy();
    service.onModuleDestroy();
    jest.useRealTimers();
  });

  it("disconnects unauthenticated sockets without joining any room", async () => {
    authenticateSocket.mockResolvedValue(false);
    const socket = makeSocket();
    await gateway.handleConnection(socket as unknown as Socket);
    expect(socket.disconnect).toHaveBeenCalledWith(true);
    expect(socket.join).not.toHaveBeenCalled();
  });

  it("never counts a socket that disconnects while authentication is pending", async () => {
    const socket = makeSocket();
    const completion = gateway.handleConnection(socket as unknown as Socket);
    socket.connected = false;
    gateway.handleDisconnect(socket as unknown as Socket);
    await completion;
    expect(service.getState(userId)).toBe(PresenceState.Offline);
    expect(to).not.toHaveBeenCalled();
  });

  it("gets the current audience after grace, including when a friend blocked the user", async () => {
    const socket = makeSocket();
    await gateway.handleConnection(socket as unknown as Socket);
    expect(to).toHaveBeenCalledWith([userPresenceRoom(friendId)]);
    emit.mockClear();
    gateway.handleDisconnect(socket as unknown as Socket);
    getSnapshot.mockResolvedValue({ relationships: [], blocks: [] });
    jest.advanceTimersByTime(PRESENCE_RECONNECT_GRACE_MS);
    await flush();
    expect(emit).not.toHaveBeenCalled();
  });

  it("sends a versioned snapshot only to the requesting socket", async () => {
    const socket = makeSocket();
    await gateway.sendSnapshot(user, socket as unknown as Socket);
    expect(socket.emit).toHaveBeenCalledWith(
      GatewayPresenceEvent.PresenceSnapshot,
      expect.objectContaining({
        revision: 0,
        friends: { [friendId]: PresenceState.Offline }
      })
    );
    expect(to).not.toHaveBeenCalled();
  });
});
