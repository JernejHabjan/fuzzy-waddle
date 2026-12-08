import { TestBed } from "@angular/core/testing";
import { Subject } from "rxjs";
import {
  ProbableWaffleCommunicators,
  ProbableWaffleGatewayEvent,
  type ProbableWaffleMinimapSignalEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleCommunicatorService } from "./probable-waffle-communicator.service";

function createMockSocket() {
  const streams = new Map<string, Subject<unknown>>();
  const emit = jest.fn();
  const rawSocket = { on: jest.fn(), off: jest.fn(), removeListener: jest.fn(), id: "sock-1" };
  return {
    emit,
    ioSocket: rawSocket,
    fromEvent: jest.fn((eventName: string) => {
      let stream = streams.get(eventName);
      if (!stream) {
        stream = new Subject<unknown>();
        streams.set(eventName, stream);
      }
      return stream.asObservable();
    }),
    pushIncoming(eventName: string, payload: unknown) {
      streams.get(eventName)?.next(payload);
    }
  };
}

describe("ProbableWaffleCommunicatorService", () => {
  let service: ProbableWaffleCommunicatorService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ProbableWaffleCommunicatorService);
  });

  afterEach(() => {
    service.ngOnDestroy();
  });

  it("should be created", () => {
    expect(service).toBeTruthy();
  });

  it("does not create a minimap signal communicator without a multiplayer socket", () => {
    service.startCommunication("test-game" as never);

    expect(service.minimapSignal).toBeUndefined();

    service.stopCommunication("test-game" as never);
  });

  it("creates minimapSignal with a socket, forwards outgoing/incoming events, and tears down cleanly without duplicates on restart", () => {
    const socket = createMockSocket();
    service.startCommunication("game-1" as never, socket as never);

    expect(service.minimapSignal).toBeDefined();

    const received: ProbableWaffleMinimapSignalEvent[] = [];
    service.minimapSignal!.on.subscribe((event) => received.push(event));

    const outgoing: ProbableWaffleMinimapSignalEvent = {
      gameInstanceId: "game-1",
      emitterUserId: null,
      playerNumber: 1,
      tile: { x: 4, y: 7 }
    };
    service.minimapSignal!.sendToServer(outgoing);

    expect(socket.emit).toHaveBeenCalledWith(ProbableWaffleGatewayEvent.ProbableWaffleMessage, {
      gameInstanceId: "game-1",
      communicator: ProbableWaffleCommunicators.MinimapSignal,
      payload: outgoing
    });
    expect(received).toEqual([]);

    const incoming: ProbableWaffleMinimapSignalEvent = {
      gameInstanceId: "game-1",
      emitterUserId: "ally-user",
      playerNumber: 2,
      tile: { x: 9, y: 3 }
    };
    socket.pushIncoming(ProbableWaffleGatewayEvent.ProbableWaffleMessage, {
      gameInstanceId: "game-1",
      communicator: ProbableWaffleCommunicators.MinimapSignal,
      payload: incoming
    });
    expect(received).toEqual([incoming]);

    // Restarting communication replaces the communicator without leaving duplicate socket listeners.
    service.startCommunication("game-1" as never, socket as never);
    const receivedAfterRestart: ProbableWaffleMinimapSignalEvent[] = [];
    service.minimapSignal!.on.subscribe((event) => receivedAfterRestart.push(event));

    socket.pushIncoming(ProbableWaffleGatewayEvent.ProbableWaffleMessage, {
      gameInstanceId: "game-1",
      communicator: ProbableWaffleCommunicators.MinimapSignal,
      payload: incoming
    });
    expect(received).toHaveLength(1);
    expect(receivedAfterRestart).toEqual([incoming]);

    service.stopCommunication("game-1" as never, socket as never);
    expect(service.minimapSignal).toBeUndefined();
  });
});
