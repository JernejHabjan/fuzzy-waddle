import { TestBed } from "@angular/core/testing";
import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { EMPTY, Subject } from "rxjs";
import { GatewayChatEvent, type ChatAck, type ChatMessage } from "../../chat";
import { ChatService } from "./chat.service";
import { AuthenticatedSocketService } from "./authenticated-socket.service";
import { createAuthenticatedSocketServiceStub } from "./authenticated-socket.service.stub";

describe("Chat", () => {
  let service: ChatService;
  const live = new Subject<ChatMessage>();
  const connected = new Subject<void>();
  const socket = {
    ioSocket: { id: "initial", connected: true, timeout: () => ({ emitWithAck }) },
    fromEvent: (event: string) => (event === "connect" ? connected : live),
    emit: jest.fn()
  };
  const emitWithAck = jest.fn<Promise<ChatAck>, []>();

  beforeEach(() => {
    emitWithAck.mockReset().mockResolvedValue({ ok: true });
    TestBed.configureTestingModule({
      providers: [
        ChatService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { sessionChanges: EMPTY } },
        {
          provide: AuthenticatedSocketService,
          useValue: { ...createAuthenticatedSocketServiceStub, getSocket: async () => socket }
        }
      ]
    });
    service = TestBed.inject(ChatService);
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });

  it("recovers messages sent during a disconnect even when a live message arrives before the subscribe ack", async () => {
    const channelId = "room";
    const makeMessage = (id: number): ChatMessage => ({
      id,
      gameInstanceId: channelId,
      text: "Message " + id,
      userId: "user",
      fullName: "User",
      createdAt: new Date()
    });
    const view = service.view(channelId);
    view.messages.push(makeMessage(1));
    view.resumeAfter = 1;
    const listener = await service.getMessageListener(channelId);
    let caughtUp: () => void = () => undefined;
    const recovered = new Promise<void>((resolve) => (caughtUp = resolve));
    const subscription = listener?.subscribe(({ id }) => {
      if (id === 3) caughtUp();
    });
    const http = TestBed.inject(HttpTestingController);
    await Promise.resolve();
    http.expectOne(({ params }) => params.get("afterId") === "1").flush({ messages: [], total: 0, hasMore: false });
    await Promise.resolve();

    let acknowledge: (value: ChatAck) => void = () => undefined;
    emitWithAck.mockReturnValueOnce(new Promise((resolve) => (acknowledge = resolve)));
    socket.ioSocket.id = "reconnected";
    connected.next();
    live.next(makeMessage(4));
    acknowledge({ ok: true });
    await Promise.resolve();
    http
      .expectOne(({ params }) => params.get("afterId") === "1")
      .flush({
        messages: [makeMessage(2), makeMessage(3), makeMessage(4)],
        total: 3,
        hasMore: false
      });
    await recovered;
    expect(view.messages.map(({ id }) => id)).toEqual([1, 2, 3, 4]);
    expect(view.resumeAfter).toBe(4);
    subscription?.unsubscribe();
    http.verify();
  });
});
