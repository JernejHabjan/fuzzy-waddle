import type { AuthUser } from "@supabase/supabase-js";
import type { Socket } from "socket.io";
import { chatChannelFor, chatChannelKey } from "../../channel-reference";
import { GatewayChatEvent } from "../../chat";
import { ChatGateway } from "./chat.gateway";
import type { ChatService } from "./chat.service";
import { GameChatAccessRegistry } from "./game-chat-access-registry";
import type { UserProfilesService } from "@fuzzy-waddle/platform-identity/server/user-profiles/user-profiles.service";
import type { SocketConnectionAuthService } from "@fuzzy-waddle/platform-identity/server/auth/socket-connection-auth.service";

describe("ChatGateway", () => {
  const room = chatChannelFor("5ad72178-ab9e-4ebe-8aa9-b592696af993");
  const user = { id: "member" } as AuthUser;
  const outsider = { id: "outsider" } as AuthUser;
  const requestId = "e8f67950-aaa4-4728-95fd-8af166d40e36";

  it("allows room subscribers only while they are admitted and rechecks them before delivery", async () => {
    const access = new GameChatAccessRegistry();
    access.register((_room, viewer) => {
      if (viewer.id !== user.id) throw new Error("Unavailable");
    });
    const message = { id: 1, text: "Filtered" };
    const persist = jest.fn().mockResolvedValue(message);
    const gateway = new ChatGateway(
      { postMessage: persist } as unknown as ChatService,
      {} as SocketConnectionAuthService,
      access,
      { ensureOnlineAccess: jest.fn().mockResolvedValue(undefined) } as unknown as UserProfilesService
    );
    const member = { data: { chatUser: user }, emit: jest.fn(), leave: jest.fn() };
    const removed = { data: { chatUser: outsider }, emit: jest.fn(), leave: jest.fn() };
    const socket = { rooms: new Set([chatChannelKey(room)]), join: jest.fn(), data: {} } as unknown as Socket;
    Object.assign(gateway, { server: { in: () => ({ fetchSockets: async () => [member, removed] }) } });
    await expect(gateway.subscribe(outsider, room, socket)).resolves.toEqual({ ok: false, error: "unavailable" });
    await expect(gateway.send(user, { channel: room, requestId, text: "Hello" })).resolves.toEqual({
      ok: true,
      message
    });
    expect(persist).toHaveBeenCalledWith("Hello", user, "5ad72178-ab9e-4ebe-8aa9-b592696af993", requestId);
    expect(member.emit).toHaveBeenCalledWith(GatewayChatEvent.CHAT_MESSAGE, {
      ...message,
      text: "Hello",
      filteredText: "Filtered"
    });
    expect(removed.leave).toHaveBeenCalledWith(chatChannelKey(room));
    expect(removed.emit).not.toHaveBeenCalled();
    persist.mockResolvedValue(null);
    await expect(gateway.send(user, { channel: room, requestId, text: "Hello" })).resolves.toEqual({ ok: true });
    expect(member.emit).toHaveBeenCalledTimes(1);
  });
});
