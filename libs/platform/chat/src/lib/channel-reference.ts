/** A single persisted conversation, independent of which surface presents it. */
export type ChatChannelRef = { kind: "global" } | { kind: "game-session"; gameInstanceId: string };

export const globalChatChannel = { kind: "global" } as const;

export const chatChannelFor = (id?: string | null): ChatChannelRef =>
  id ? { kind: "game-session", gameInstanceId: id } : globalChatChannel;

export const chatChannelKey = (channel: ChatChannelRef): string =>
  channel.kind === "game-session" ? "chat:game-session:" + channel.gameInstanceId : "chat:global";

export const chatChannelGameId = (channel: ChatChannelRef): string | undefined =>
  channel.kind === "game-session" ? channel.gameInstanceId : undefined;

export const isChatRequestId = (id: unknown): id is string =>
  typeof id === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);

export function isChatChannelRef(value: unknown): value is ChatChannelRef {
  if (!value || typeof value !== "object" || !("kind" in value)) return false;
  return (
    (value.kind === "global" && !("gameInstanceId" in value)) ||
    (value.kind === "game-session" && "gameInstanceId" in value && isChatRequestId(value.gameInstanceId))
  );
}
