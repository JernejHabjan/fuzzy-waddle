import type { AuthUser } from "@supabase/supabase-js";
import { Subject } from "rxjs";
import type { Socket } from "socket.io";
import { ModerationAccessChangedEvent, type ModerationAccess } from "../../user-moderation";
import type { UserProfilesService } from "../user-profiles/user-profiles.service";
import { ModerationNoticeGateway } from "./moderation-notice.gateway";
import type { SocketConnectionAuthService } from "./socket-connection-auth.service";

describe("ModerationNoticeGateway", () => {
  const access = { isBanned: true, bannedUntil: null };
  const makeSocket = () => ({ connected: true, join: jest.fn(), emit: jest.fn(), disconnect: jest.fn() });

  it("joins only the authenticated player's private room even while banned", async () => {
    const changes = new Subject<ModerationAccess & { userId: string; affectedUserIds: string[] }>();
    const profiles = {
      moderationChanges: changes,
      getModerationAccess: jest.fn().mockResolvedValue(access)
    } as unknown as UserProfilesService;
    const auth = {
      authenticateIdentity: jest.fn().mockResolvedValue({ id: "player" } as AuthUser)
    } as unknown as SocketConnectionAuthService;
    const gateway = new ModerationNoticeGateway(auth, profiles);
    const socket = makeSocket();
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    Object.assign(gateway, { namespace: { to } });
    gateway.onModuleInit();

    await gateway.handleConnection(socket as unknown as Socket);
    expect(socket.join).toHaveBeenCalledWith("player");
    expect(socket.emit).toHaveBeenCalledWith(ModerationAccessChangedEvent, access);

    changes.next({ userId: "player", affectedUserIds: ["someone-else"], isBanned: false, bannedUntil: null });
    expect(to).toHaveBeenCalledWith("player");
    expect(emit).toHaveBeenCalledWith(ModerationAccessChangedEvent, { isBanned: false, bannedUntil: null });
    gateway.onModuleDestroy();
  });

  it("disconnects unauthenticated clients before joining a room", async () => {
    const gateway = new ModerationNoticeGateway(
      { authenticateIdentity: jest.fn().mockResolvedValue(null) } as unknown as SocketConnectionAuthService,
      {} as UserProfilesService
    );
    const socket = makeSocket();
    await gateway.handleConnection(socket as unknown as Socket);
    expect(socket.disconnect).toHaveBeenCalled();
    expect(socket.join).not.toHaveBeenCalled();
  });
});
