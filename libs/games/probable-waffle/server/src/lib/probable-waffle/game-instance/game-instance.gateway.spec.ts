import {
  ProbableWaffleCommunicators,
  ProbableWaffleGatewayEvent,
  ProbableWaffleMapEnum,
  ProbableWafflePlayerType,
  type ProbableWaffleMinimapSignalEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameInstanceGateway } from "./game-instance.gateway";
import { MinimapSignalValidatorService } from "./multiplayer/minimap-signal-validator.service";

it("does not run match termination or host migration for a spectator departure", () => {
  const gateway = Object.create(GameInstanceGateway.prototype) as GameInstanceGateway;
  const isLeaving = Reflect.get(gateway, "isParticipantLeaving").bind(gateway);
  expect(isLeaving({ communicator: ProbableWaffleCommunicators.SpectatorDataChange, payload: { property: "left" } })).toBe(false);
  expect(isLeaving({ communicator: ProbableWaffleCommunicators.PlayerDataChange, payload: { property: "left" } })).toBe(true);
});

it("binds a newly admitted player to a players-only room before sending the join echo", async () => {
  const gateway = Object.create(GameInstanceGateway.prototype) as GameInstanceGateway;
  const steps: string[] = [];
  const updateGameState = jest.fn(() => {
    steps.push("admit player");
    return { success: true };
  });
  const registerSocket = jest.fn();
  const emit = jest.fn(() => steps.push("send join snapshot"));
  const relay = jest.fn(() => steps.push("relay player join"));
  const join = jest.fn(() => steps.push("join room"));
  const snapshot = { gameInstanceMetadataData: { gameInstanceId: "gi-1" } };
  Object.assign(gateway, {
    gameStateServerService: { ensureAuthorizedMutation: jest.fn(), updateGameState },
    gameInstanceService: {
      findGameInstance: jest.fn(() => ({
        gameInstanceMetadata: { data: { allowObservers: false } },
        isPlayer: () => true,
        data: snapshot
      }))
    },
    disconnectTracker: { registerSocket },
    roomServerService: { emitCertainGameInstanceEventsToAllUsers: jest.fn() }
  });
  const body = {
    gameInstanceId: "gi-1",
    communicator: ProbableWaffleCommunicators.PlayerDataChange,
    payload: {
      gameInstanceId: "gi-1",
      emitterUserId: "player",
      property: "joinedFromNetwork",
      data: { playerControllerData: { userId: "player" } }
    }
  } as const;
  await gateway.broadcastProbableWaffleAction(
    { id: "player" } as Parameters<GameInstanceGateway["broadcastProbableWaffleAction"]>[0],
    body,
    { id: "socket", join, emit, to: () => ({ emit: relay }) } as unknown as Parameters<
      GameInstanceGateway["broadcastProbableWaffleAction"]
    >[2]
  );
  expect(steps).toEqual(["admit player", "join room", "send join snapshot", "relay player join"]);
  expect(registerSocket).toHaveBeenCalledWith("socket", "player", "gi-1");
  expect(emit).toHaveBeenCalledWith(ProbableWaffleGatewayEvent.ProbableWaffleAction, {
    ...body,
    payload: { ...body.payload, joinSnapshot: snapshot }
  });
  expect(relay).toHaveBeenCalledWith(ProbableWaffleGatewayEvent.ProbableWaffleAction, body);
});

it("defers a players-only lobby subscription and ignores cleanup before admission", async () => {
  const gateway = Object.create(GameInstanceGateway.prototype) as GameInstanceGateway;
  const ensureCanAccessGameRoom = jest.fn();
  const markExplicitQuit = jest.fn();
  const join = jest.fn();
  const leave = jest.fn();
  Object.assign(gateway, {
    gameStateServerService: { ensureCanAccessGameRoom },
    gameInstanceService: { shouldDeferGameRoomJoin: () => true },
    disconnectTracker: { markExplicitQuit }
  });
  const user = { id: "guest" } as Parameters<GameInstanceGateway["broadcastProbableWaffleWebsocketRoom"]>[0];
  const socket = { id: "socket", rooms: new Set<string>(), join, leave } as unknown as Parameters<
    GameInstanceGateway["broadcastProbableWaffleWebsocketRoom"]
  >[2];
  await gateway.broadcastProbableWaffleWebsocketRoom(user, { type: "join", gameInstanceId: "gi-1" }, socket);
  await gateway.broadcastProbableWaffleWebsocketRoom(user, { type: "leave", gameInstanceId: "gi-1" }, socket);
  expect(ensureCanAccessGameRoom).not.toHaveBeenCalled();
  expect(join).not.toHaveBeenCalled();
  expect(leave).not.toHaveBeenCalled();
  expect(markExplicitQuit).not.toHaveBeenCalled();
});

describe("GameInstanceGateway.relayMinimapSignal", () => {
  function createPlayer(
    playerNumber: number,
    userId: string | null,
    options: { team?: number; playerType?: ProbableWafflePlayerType; leftOrKilled?: boolean } = {}
  ) {
    return {
      playerNumber,
      playerController: {
        data: {
          userId,
          leftOrKilled: options.leftOrKilled ?? false,
          playerDefinition: {
            playerType: options.playerType ?? ProbableWafflePlayerType.Human,
            team: options.team
          }
        }
      }
    };
  }

  function setupGateway(
    players: ReturnType<typeof createPlayer>[],
    socketsByUser: Record<string, string[]>
  ) {
    const emitted: Array<{ socketId: string; event: string; body: unknown }> = [];
    const gateway = Object.create(GameInstanceGateway.prototype) as GameInstanceGateway;
    const gameInstance = {
      gameMode: { data: { map: ProbableWaffleMapEnum.Sandbox } },
      players,
      getPlayerByNumber: (playerNumber: number) => players.find((p) => p.playerNumber === playerNumber)
    };
    Object.assign(gateway, {
      minimapSignalValidator: new MinimapSignalValidatorService(),
      gameInstanceService: { findGameInstance: jest.fn((id: string) => (id === "gi-1" ? gameInstance : undefined)) },
      disconnectTracker: {
        getActiveSocketIdsForPlayer: jest.fn((userId: string) => socketsByUser[userId] ?? [])
      },
      server: {
        to: jest.fn((socketId: string) => ({
          emit: jest.fn((event: string, body: unknown) => emitted.push({ socketId, event, body }))
        }))
      }
    });
    const relay = Reflect.get(gateway, "relayMinimapSignal").bind(gateway) as (
      gameInstanceId: string,
      signal: ProbableWaffleMinimapSignalEvent | undefined,
      user: { id: string }
    ) => void;
    return { relay, emitted };
  }

  it("relays only to active human teammates across all their sockets and excludes sender, opponents, AI, and eliminated allies", () => {
    const { relay, emitted } = setupGateway(
      [
        createPlayer(1, "sender", { team: 1 }),
        createPlayer(2, "ally-active", { team: 1 }),
        createPlayer(3, "ally-eliminated", { team: 1, leftOrKilled: true }),
        createPlayer(4, null, { team: 1, playerType: ProbableWafflePlayerType.AI }),
        createPlayer(5, "opponent", { team: 2 })
      ],
      {
        sender: ["sock-sender"],
        "ally-active": ["sock-ally-1", "sock-ally-2"],
        "ally-eliminated": ["sock-dead"],
        opponent: ["sock-opp"]
      }
    );

    const signal: ProbableWaffleMinimapSignalEvent = {
      gameInstanceId: "gi-1",
      emitterUserId: null,
      playerNumber: 1,
      tile: { x: 4, y: 6 }
    };
    relay("gi-1", signal, { id: "sender" });

    expect(emitted).toEqual([
      {
        socketId: "sock-ally-1",
        event: ProbableWaffleGatewayEvent.ProbableWaffleMessage,
        body: {
          gameInstanceId: "gi-1",
          communicator: ProbableWaffleCommunicators.MinimapSignal,
          payload: { ...signal, emitterUserId: "sender" }
        }
      },
      {
        socketId: "sock-ally-2",
        event: ProbableWaffleGatewayEvent.ProbableWaffleMessage,
        body: {
          gameInstanceId: "gi-1",
          communicator: ProbableWaffleCommunicators.MinimapSignal,
          payload: { ...signal, emitterUserId: "sender" }
        }
      }
    ]);
  });

  it("does not relay signals in FFA matches without shared teams", () => {
    const { relay, emitted } = setupGateway(
      [createPlayer(1, "sender"), createPlayer(2, "other-human")],
      { sender: ["sock-1"], "other-human": ["sock-2"] }
    );

    relay(
      "gi-1",
      { gameInstanceId: "gi-1", emitterUserId: null, playerNumber: 1, tile: { x: 2, y: 2 } },
      { id: "sender" }
    );

    expect(emitted).toEqual([]);
  });

  it("rejects payloads whose gameInstanceId does not match the authenticated room gameInstanceId", () => {
    const { relay, emitted } = setupGateway(
      [createPlayer(1, "sender", { team: 1 }), createPlayer(2, "ally", { team: 1 })],
      { ally: ["sock-ally"] }
    );

    relay(
      "other-game",
      { gameInstanceId: "gi-1", emitterUserId: null, playerNumber: 1, tile: { x: 2, y: 2 } },
      { id: "sender" }
    );

    expect(emitted).toEqual([]);
  });
});
