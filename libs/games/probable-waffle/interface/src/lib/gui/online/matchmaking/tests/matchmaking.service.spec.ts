import { TestBed } from "@angular/core/testing";

import { MatchmakingService } from "../matchmaking.service";
import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { AuthenticatedSocketService } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service";
import { createAuthenticatedSocketServiceStub } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service.stub";
import { GameInstanceClientService } from "../../../../communicators/game-instance-client.service";
import { gameInstanceClientServiceStub } from "../../../../communicators/game-instance-client.service.stub";
import { ProbableWaffleMapEnum } from "@fuzzy-waddle/probable-waffle-protocol";
import { environment } from "@fuzzy-waddle/environments/environment";
import { PartyClientService } from "../../../../social/party-client.service";
import { partyClientServiceStub } from "../../../../social/party-client.service.stub";

describe("MatchmakingService", () => {
  let service: MatchmakingService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthenticatedSocketService, useValue: createAuthenticatedSocketServiceStub },
        { provide: PartyClientService, useValue: partyClientServiceStub },
        {
          provide: GameInstanceClientService,
          useValue: gameInstanceClientServiceStub
        }
      ]
    });
    service = TestBed.inject(MatchmakingService);
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });

  it("never offers test-only maps in multiplayer matchmaking", () => {
    expect(service.matchmakingOptions.levels.some((level) => level.id === ProbableWaffleMapEnum.AiOpenEconomy)).toBe(
      false
    );
  });

  it("polls again after a failed request and stops when the lobby unsubscribes", () => {
    jest.useFakeTimers();
    const http = TestBed.inject(HttpTestingController);
    const request = { method: "GET", url: environment.api + "api/probable-waffle/matchmaking/activity" };
    const next = jest.fn();
    const subscription = service.watchActivity().subscribe(next);
    try {
      jest.advanceTimersByTime(0);
      http.expectOne(request).flush(null, { status: 503, statusText: "Unavailable" });
      expect(next).toHaveBeenLastCalledWith(null);

      jest.advanceTimersByTime(10_000);
      const counts = { online: 5, searching: 2, inGame: 3 };
      http.expectOne(request).flush(counts);
      expect(next).toHaveBeenLastCalledWith(counts);

      subscription.unsubscribe();
      jest.advanceTimersByTime(10_000);
      http.verify();
    } finally {
      subscription.unsubscribe();
      jest.useRealTimers();
    }
  });

  it("cancels the server ticket after an in-flight start completes", async () => {
    let finishStart: () => void = () => undefined;
    let markStart: () => void = () => undefined;
    const started = new Promise<void>((resolve) => (markStart = resolve));
    const client = TestBed.inject(GameInstanceClientService);
    const start = jest.spyOn(client, "requestGameSearchForMatchmaking").mockImplementationOnce(() => {
      markStart();
      return new Promise<void>((resolve) => (finishStart = resolve));
    });
    const cancel = jest.spyOn(client, "stopRequestGameSearchForMatchmaking");
    try {
      const request = service.startSearching();
      await started;
      const cancellation = service.cancelSearching();
      expect(cancel).not.toHaveBeenCalled();
      finishStart();
      await Promise.all([request, cancellation]);
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(service.searching).toBe(false);
    } finally {
      start.mockRestore();
      cancel.mockRestore();
    }
  });
});
