import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { asSocialUserId, GatewayPresenceEvent } from "@fuzzy-waddle/platform-identity";
import { BehaviorSubject, EMPTY, Subject } from "rxjs";
import { AuthenticatedSocketService } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service";
import { createAuthenticatedSocketServiceStub } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service.stub";
import { FriendsService } from "./friends.service";

describe("FriendsService", () => {
  it("recovers from initial socket and snapshot failures, then stops retrying on sign-out", async () => {
    jest.useFakeTimers();
    try {
      const session = { user: { id: "viewer" } };
      const sessions = new BehaviorSubject<typeof session | null>(session);
      const snapshot = new Subject();
      const socket = {
        ioSocket: { connected: true },
        fromEvent: (event: string) => (event === GatewayPresenceEvent.PresenceSnapshot ? snapshot : EMPTY),
        emit: jest.fn()
      };
      const getSocket = jest.fn().mockResolvedValueOnce(undefined).mockResolvedValue(socket);
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          { provide: AuthenticatedSocketService, useValue: { getSocket } },
          { provide: AuthService, useValue: { session, sessionChanges: sessions, userId: "viewer" } }
        ]
      });
      const service = TestBed.inject(FriendsService);
      await jest.advanceTimersByTimeAsync(5000);
      expect(socket.emit).toHaveBeenCalledTimes(1);
      snapshot.next(null);
      await jest.advanceTimersByTimeAsync(5000);
      expect(socket.emit).toHaveBeenCalledTimes(2);
      snapshot.next({ revision: 1, friends: {}, relationships: [], blocks: [] });
      expect(service.available()).toBe(true);
      snapshot.next(null);
      sessions.next(null);
      await jest.advanceTimersByTimeAsync(5000);
      expect(socket.emit).toHaveBeenCalledTimes(2);
      expect(service.snapshot()).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it("sends an authenticated friend request through the social HTTP contract", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthenticatedSocketService, useValue: createAuthenticatedSocketServiceStub },
        { provide: AuthService, useValue: { sessionChanges: EMPTY, session: null } }
      ]
    });
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(FriendsService);
    const userId = asSocialUserId("friend");
    const request = service.change({ action: "request", userId });
    const intercepted = http.expectOne(
      ({ url, method }) => url.endsWith("/api/social/friend-requests") && method === "POST"
    );
    expect(intercepted.request.body).toEqual({ targetUserId: userId });
    intercepted.flush({});
    await request;
    http.verify();
  });
});
