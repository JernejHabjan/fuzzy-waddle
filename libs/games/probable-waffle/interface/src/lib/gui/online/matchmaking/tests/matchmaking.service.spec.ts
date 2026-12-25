import { TestBed } from "@angular/core/testing";

import { MatchmakingService } from "../matchmaking.service";
import { RoomsService } from "../../../../communicators/rooms/rooms.service";
import { roomsServiceStub } from "../../../../communicators/rooms/rooms.service.stub";
import { GameInstanceClientService } from "../../../../communicators/game-instance-client.service";
import { gameInstanceClientServiceStub } from "../../../../communicators/game-instance-client.service.stub";
import { ProbableWaffleMapEnum } from "@fuzzy-waddle/probable-waffle-protocol";
import { PartyClientService } from "../../../../social/party-client.service";
import { partyClientServiceStub } from "../../../../social/party-client.service.stub";

describe("MatchmakingService", () => {
  let service: MatchmakingService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: PartyClientService, useValue: partyClientServiceStub },
        {
          provide: RoomsService,
          useValue: roomsServiceStub
        },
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
