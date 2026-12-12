import { Test, TestingModule } from "@nestjs/testing";
import { GameStateServerService } from "./game-state-server.service";
import { GameInstanceService } from "./game-instance.service";
import { GameInstanceServiceStub } from "./game-instance.service.stub";
import { GameCommandValidatorService } from "./multiplayer/game-command-validator.service";
import { PauseStateValidatorService } from "./multiplayer/pause-state-validator.service";
import { PlayerStateValidatorService } from "./multiplayer/player-state-validator.service";
import { MinimapSignalValidatorService } from "./multiplayer/minimap-signal-validator.service";
import {
  OrderType,
  ProbableWaffleCommunicators,
  ProbableWaffleGameCommandTypes,
  ProbableWafflePlayerDataChangeProperties,
  type GameCommand,
  type ProbableWaffleGameCommandEvent,
  type ProbableWaffleGameInstance,
  type ProbableWaffleSnapshotResponseEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { User } from "@supabase/supabase-js";

const host = { id: "host" } as User;
const peer = { id: "peer" } as User;

function commandBatch(tick: number, commands: GameCommand[] = []): ProbableWaffleGameCommandEvent {
  return { gameInstanceId: "game", emitterUserId: host.id, playerNumber: 1, tick, commands };
}

describe("GameStateServerService", () => {
  let service: GameStateServerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GameStateServerService,
        GameCommandValidatorService,
        PlayerStateValidatorService,
        PauseStateValidatorService,
        MinimapSignalValidatorService,
        { provide: GameInstanceService, useValue: GameInstanceServiceStub }
      ]
    }).compile();

    service = module.get<GameStateServerService>(GameStateServerService);

    const game = {
      gameInstanceMetadata: { data: { gameInstanceId: "game", currentHostUserId: host.id } },
      gameState: { data: { actors: [{ id: { id: "actor-1" }, owner: { ownerId: 1 } }] } },
      getPlayerByNumber: (playerNumber: number) => ({
        playerController: { data: { userId: playerNumber === 1 ? host.id : peer.id } }
      }),
      isPlayer: (id: string) => id === host.id || id === peer.id,
      isSpectator: (id: string) => id === "viewer"
    };
    jest
      .spyOn(GameInstanceServiceStub, "findGameInstance")
      .mockReturnValue(game as unknown as ProbableWaffleGameInstance);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function submitBatch(payload: ProbableWaffleGameCommandEvent, user: User = host) {
    return service.updateGameState(
      { gameInstanceId: payload.gameInstanceId, communicator: ProbableWaffleCommunicators.GameCommand, payload },
      user
    );
  }

  function reconnectTail(tick: number, commandTail?: ProbableWaffleGameCommandEvent[]) {
    const payload: ProbableWaffleSnapshotResponseEvent = {
      gameInstanceId: "game",
      emitterUserId: host.id,
      targetUserId: peer.id,
      reason: "reconnect",
      snapshot: { tick, actors: [], playerStates: {} },
      commandTail
    };
    expect(
      service.updateGameState(
        { gameInstanceId: "game", communicator: ProbableWaffleCommunicators.SnapshotResponse, payload },
        host
      )
    ).toEqual({ success: true });
    return payload.commandTail;
  }

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("routes a host snapshot only to a participant in the same game", () => {
    const payload: ProbableWaffleSnapshotResponseEvent = {
      gameInstanceId: "game",
      emitterUserId: host.id,
      targetUserId: "viewer",
      snapshot: { tick: 1, actors: [], playerStates: {} }
    };
    const event = {
      gameInstanceId: "game",
      communicator: ProbableWaffleCommunicators.SnapshotResponse,
      payload
    } as const;
    expect(service.updateGameState(event, host)).toEqual({ success: true });
    payload.targetUserId = "outsider";
    expect(service.updateGameState(event, host)).toEqual({ success: false, relayEmpty: false });
    payload.targetUserId = "viewer";
    expect(service.updateGameState(event, peer)).toEqual({ success: false, relayEmpty: false });
  });

  it.each([
    ProbableWafflePlayerDataChangeProperties.CommandIssuedMove,
    ProbableWafflePlayerDataChangeProperties.CommandIssuedActor
  ])("rejects retired %s events at the server", (property) => {
    const result = service.updateGameState(
      {
        gameInstanceId: "game",
        communicator: ProbableWaffleCommunicators.PlayerDataChange,
        payload: { gameInstanceId: "game", emitterUserId: host.id, property, data: {} }
      },
      host
    );

    expect(result).toEqual({ success: false, relayEmpty: false });
    expect(reconnectTail(0)).toEqual([]);
  });

  it("reconnects with committed batches in server order and replaces a host-supplied tail", () => {
    const move = {
      type: ProbableWaffleGameCommandTypes.Move,
      tick: 1,
      playerNumber: 1,
      actorIds: ["actor-1"],
      tileVec3: { x: 2, y: 3, z: 0 },
      worldVec3: { x: 20, y: 30, z: 0 },
      queue: false
    } as const;
    const batch = commandBatch(1, [
      move,
      {
        type: ProbableWaffleGameCommandTypes.ActorAction,
        tick: 1,
        playerNumber: 1,
        actorIds: ["actor-1"],
        orderType: OrderType.HoldPosition,
        queue: false
      }
    ]);
    const peerBatch = { ...commandBatch(1), playerNumber: 2, emitterUserId: peer.id };
    const expected = [peerBatch, structuredClone(batch), commandBatch(2), commandBatch(3)];

    expect(submitBatch(commandBatch(0))).toEqual({ success: true });
    expect(submitBatch(peerBatch, peer)).toEqual({ success: true });
    expect(submitBatch(batch)).toEqual({ success: true });
    batch.commands.length = 0;
    expect(submitBatch(commandBatch(1))).toEqual({ success: false, relayEmpty: false });
    expect(submitBatch(commandBatch(2), peer)).toEqual({ success: false, relayEmpty: false });
    expect(submitBatch(commandBatch(2, [{ ...move, tick: 2, tileVec3: { x: NaN, y: 3, z: 0 } }]))).toMatchObject({
      success: false,
      relayEmpty: true
    });
    expect(submitBatch(commandBatch(100))).toMatchObject({ success: false, relayEmpty: true, overrideTick: 3 });

    const tail = reconnectTail(0, [commandBatch(100)]);
    expect(tail).toEqual(expected);
    tail![1].commands.length = 0;
    expect(reconnectTail(1)).toEqual(expected.slice(2));
    expect(reconnectTail(0)).toEqual(expected);
  });

  it("evicts the oldest committed batches and clears history when the match is cleaned up", () => {
    let now = 0;
    jest.spyOn(Date, "now").mockImplementation(() => now);
    const ticks = Array.from({ length: 1_026 }, (_, tick) => tick);
    for (const tick of ticks) {
      now += 1_001;
      expect(submitBatch(commandBatch(tick))).toEqual({ success: true });
    }

    expect(reconnectTail(0)?.map(({ tick }) => tick)).toEqual(ticks.slice(2));
    service.cleanup("game");
    expect(reconnectTail(0)).toEqual([]);
  });
});
