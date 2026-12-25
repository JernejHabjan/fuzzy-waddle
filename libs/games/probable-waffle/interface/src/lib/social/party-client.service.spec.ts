import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { AuthenticatedSocketService } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service";
import { createAuthenticatedSocketServiceStub } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service.stub";
import { EMPTY } from "rxjs";
import { PartyClientService } from "./party-client.service";

describe("PartyClientService", () => {
  it("sends a seat claim for the selected lobby invitation", async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { sessionChanges: EMPTY } },
        { provide: AuthenticatedSocketService, useValue: createAuthenticatedSocketServiceStub }
      ]
    });
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(PartyClientService);
    const accepted = service.acceptLobby("invite");
    const request = http.expectOne(
      ({ url, method }) => method === "POST" && url.endsWith("/lobby-invitations/invite/accept")
    );
    request.flush({ gameInstanceId: "game" });
    await expect(accepted).resolves.toBe("game");
    http.verify();
  });
});
