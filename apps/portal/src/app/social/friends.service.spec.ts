import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { asSocialUserId } from "@fuzzy-waddle/platform-identity";
import { EMPTY } from "rxjs";
import { AuthenticatedSocketService } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service";
import { createAuthenticatedSocketServiceStub } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service.stub";
import { FriendsService } from "./friends.service";

describe("FriendsService", () => {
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
