import { GameCommandValidatorService } from "../game-command-validator.service";
import {
  ObjectNames,
  type ProbableWaffleGameCommandEvent,
  type ProbableWaffleGameInstance,
  ResearchType
} from "@fuzzy-waddle/probable-waffle-protocol";

describe("GameCommandValidatorService", () => {
  let service: GameCommandValidatorService;

  beforeEach(() => {
    service = new GameCommandValidatorService();
  });

  function createGameInstance(): ProbableWaffleGameInstance {
    return {
      getPlayerByNumber: jest.fn((playerNumber: number) => ({
        playerController: {
          data: {
            userId: playerNumber === 2 ? null : "user-1"
          }
        }
      })),
      gameInstanceMetadata: {
        data: { createdBy: "user-1", currentHostUserId: "user-1" }
      },
      gameState: {
        data: {
          actors: [
            { id: { id: "neutral-shark" }, name: ObjectNames.Shark },
            { id: { id: "neutral-hare" }, name: ObjectNames.Hare },
            {
              id: { id: "actor-1" },
              owner: { ownerId: 1 },
              translatable: {}
            },
            {
              id: { id: "actor-2" },
              owner: { ownerId: 1 },
              name: ObjectNames.FrostForge,
              production: {
                queue: []
              },
              research: {
                researches: []
              }
            },
            {
              id: { id: "actor-3" },
              owner: { ownerId: 1 },
              name: ObjectNames.AnkGuard,
              production: {
                queue: []
              },
              research: {
                researches: []
              }
            },
            {
              id: { id: "ai-actor-1" },
              owner: { ownerId: 2 },
              translatable: {}
            }
          ]
        }
      }
    } as unknown as ProbableWaffleGameInstance;
  }

  function createMoveEvent(
    worldX: number,
    worldY: number,
    tick = 0,
    actorId = "actor-1"
  ): ProbableWaffleGameCommandEvent {
    return {
      gameInstanceId: "gi-1",
      emitterUserId: "user-1",
      tick,
      playerNumber: 1,
      commands: [
        {
          type: "MOVE",
          tick,
          playerNumber: 1,
          actorIds: [actorId],
          tileVec3: { x: 10, y: 10, z: 0 },
          worldVec3: { x: worldX, y: worldY, z: 0 },
          queue: false
        }
      ]
    };
  }

  function createQueueEvent(
    command: ProbableWaffleGameCommandEvent["commands"][number]
  ): ProbableWaffleGameCommandEvent {
    return {
      gameInstanceId: "gi-1",
      emitterUserId: "user-1",
      tick: 0,
      playerNumber: 1,
      commands: [command]
    };
  }

  it("permits only the host to move a neutral shark", () => {
    const event = createMoveEvent(640, 0, 0, "neutral-shark");
    expect(service.validate(event, createGameInstance(), { id: "user-1" } as never)).toEqual({ valid: true });

    const nonHostInstance = createGameInstance();
    Object.assign(nonHostInstance.gameInstanceMetadata.data, { currentHostUserId: "other-user" });
    expect(new GameCommandValidatorService().validate(event, nonHostInstance, { id: "user-1" } as never)).toMatchObject(
      { valid: false, relayEmpty: true }
    );
  });

  it("does not grant the host control of other neutral animals or shark actions", () => {
    const move = createMoveEvent(640, 0, 0, "neutral-hare");
    expect(service.validate(move, createGameInstance(), { id: "user-1" } as never)).toMatchObject({
      valid: false,
      relayEmpty: true
    });
    const action = createQueueEvent({
      type: "STOP",
      tick: 0,
      playerNumber: 1,
      actorIds: ["neutral-shark"]
    });
    expect(
      new GameCommandValidatorService().validate(action, createGameInstance(), { id: "user-1" } as never)
    ).toMatchObject({ valid: false, relayEmpty: true });
  });

  it("accepts move commands with consistent tile and world coordinates", () => {
    expect(service.validate(createMoveEvent(640, 0), createGameInstance(), { id: "user-1" } as never)).toEqual({
      valid: true
    });
  });

  it("accepts move commands even when tile and world coordinates differ", () => {
    expect(service.validate(createMoveEvent(960, 0), createGameInstance(), { id: "user-1" } as never)).toEqual({
      valid: true
    });
  });

  it("accepts production commands from production buildings", () => {
    expect(
      service.validate(
        createQueueEvent({
          type: "PRODUCTION",
          tick: 0,
          playerNumber: 1,
          actorIds: ["actor-2"],
          actorName: ObjectNames.SkaduweeWorker
        }),
        createGameInstance(),
        { id: "user-1" } as never
      )
    ).toEqual({ valid: true });
  });

  it("accepts production commands from non-production actors while semantic validation is disabled", () => {
    expect(
      service.validate(
        createQueueEvent({
          type: "PRODUCTION",
          tick: 0,
          playerNumber: 1,
          actorIds: ["actor-1"],
          actorName: ObjectNames.SkaduweeWorker
        }),
        createGameInstance(),
        { id: "user-1" } as never
      )
    ).toEqual({ valid: true });
  });

  it("accepts research commands from research buildings", () => {
    expect(
      service.validate(
        createQueueEvent({
          type: "RESEARCH",
          tick: 0,
          playerNumber: 1,
          actorIds: ["actor-3"],
          researchType: ResearchType.FirestormSpell
        }),
        createGameInstance(),
        { id: "user-1" } as never
      )
    ).toEqual({ valid: true });
  });

  it("accepts production commands for any known unit while semantic validation is disabled", () => {
    expect(
      service.validate(
        createQueueEvent({
          type: "PRODUCTION",
          tick: 0,
          playerNumber: 1,
          actorIds: ["actor-2"],
          actorName: ObjectNames.TivaraMacemanMale
        }),
        createGameInstance(),
        { id: "user-1" } as never
      )
    ).toEqual({ valid: true });
  });

  it("accepts research commands for any known research while semantic validation is disabled", () => {
    expect(
      service.validate(
        createQueueEvent({
          type: "RESEARCH",
          tick: 0,
          playerNumber: 1,
          actorIds: ["actor-3"],
          researchType: ResearchType.HealingLightSpell
        }),
        createGameInstance(),
        { id: "user-1" } as never
      )
    ).toEqual({ valid: true });
  });

  it("drops (no relay) when user does not own the playerNumber", () => {
    const result = service.validate(createMoveEvent(640, 0), createGameInstance(), { id: "other-user" } as never);
    expect(result).toEqual({ valid: false, relayEmpty: false, reason: expect.any(String) });
  });

  it("drops stale duplicate ticks without advancing the canonical tick", () => {
    const instance = createGameInstance();
    const user = { id: "user-1" } as never;
    // First batch establishes tick 0
    service.validate(createMoveEvent(640, 0), instance, user);
    // Repeat tick 0 — must be dropped
    const result = service.validate(createMoveEvent(640, 0), instance, user);
    expect(result).toEqual({
      valid: false,
      relayEmpty: false,
      reason: expect.stringContaining("stale tick")
    });
  });

  it("relays empty on unknown command type (payload error)", () => {
    const event: ProbableWaffleGameCommandEvent = {
      gameInstanceId: "gi-1",
      emitterUserId: "user-1",
      tick: 0,
      playerNumber: 1,
      commands: [{ type: "UNKNOWN_TYPE" } as never]
    };
    const result = service.validate(event, createGameInstance(), { id: "user-1" } as never);
    expect(result).toEqual({ valid: false, relayEmpty: true, reason: expect.any(String) });
  });

  it("accepts unknown actor id when server actor mirror is behind", () => {
    const event: ProbableWaffleGameCommandEvent = {
      gameInstanceId: "gi-1",
      emitterUserId: "user-1",
      tick: 0,
      playerNumber: 1,
      commands: [
        {
          type: "MOVE",
          tick: 0,
          playerNumber: 1,
          actorIds: ["nonexistent-actor"],
          tileVec3: { x: 10, y: 10, z: 0 },
          worldVec3: { x: 640, y: 0, z: 0 },
          queue: false
        }
      ]
    };
    const result = service.validate(event, createGameInstance(), { id: "user-1" } as never);
    expect(result).toEqual({ valid: true });
  });

  it("accepts high first tick after reseed bootstrap is enabled", () => {
    service.allowInitialTickBootstrap("gi-1");
    const result = service.validate(createMoveEvent(640, 0, 93), createGameInstance(), { id: "user-1" } as never);
    expect(result).toEqual({ valid: true });
  });

  it("accepts valid GATE_CONTROL commands and relays empty on invalid action", () => {
    expect(
      service.validate(
        createQueueEvent({
          type: "GATE_CONTROL",
          tick: 0,
          playerNumber: 1,
          actorIds: ["actor-1"],
          action: "toggle"
        }),
        createGameInstance(),
        { id: "user-1" } as never
      )
    ).toEqual({ valid: true });

    expect(
      service.validate(
        {
          ...createQueueEvent({
            type: "GATE_CONTROL",
            tick: 1,
            playerNumber: 1,
            actorIds: ["actor-1"],
            action: "destroy" as never
          }),
          tick: 1
        },
        createGameInstance(),
        { id: "user-1" } as never
      )
    ).toEqual({ valid: false, relayEmpty: true, reason: "invalid action for GATE_CONTROL" });
  });

  it("validates gate orientation on construction commands", () => {
    const command = {
      type: "CONSTRUCT",
      tick: 0,
      playerNumber: 1,
      actorIds: ["actor-1"],
      actorName: ObjectNames.WoodenGate,
      tileVec3: { x: 1, y: 2, z: 0 },
      siteKey: "gate-site",
      gateOrientation: "topRight"
    } as const;
    expect(service.validate(createQueueEvent(command), createGameInstance(), { id: "user-1" } as never)).toEqual({
      valid: true
    });
    expect(
      service.validate(
        {
          ...createQueueEvent({ ...command, tick: 1, actorName: ObjectNames.StoneGate, gateOrientation: "bottomLeft" }),
          tick: 1
        },
        createGameInstance(),
        { id: "user-1" } as never
      )
    ).toEqual({ valid: true });
    expect(
      service.validate(
        { ...createQueueEvent({ ...command, tick: 2, gateOrientation: "sideways" } as never), tick: 2 },
        createGameInstance(),
        { id: "user-1" } as never
      )
    ).toEqual({ valid: false, relayEmpty: true, reason: "invalid gateOrientation for CONSTRUCT" });
  });

  it("validates attachedGateActorId on drawbridge construction commands", () => {
    const command = {
      type: "CONSTRUCT",
      tick: 0,
      playerNumber: 1,
      actorIds: ["actor-1"],
      actorName: ObjectNames.Drawbridge,
      tileVec3: { x: 2, y: 2, z: 0 },
      siteKey: "drawbridge-site",
      attachedGateActorId: "gate-1"
    } as const;
    expect(service.validate(createQueueEvent(command), createGameInstance(), { id: "user-1" } as never)).toEqual({
      valid: true
    });
    expect(
      service.validate(
        {
          ...createQueueEvent({ ...command, tick: 1, actorName: ObjectNames.Wall } as never),
          tick: 1
        },
        createGameInstance(),
        { id: "user-1" } as never
      )
    ).toEqual({ valid: false, relayEmpty: true, reason: "invalid attachedGateActorId for CONSTRUCT" });
  });

  it("accepts a host-delegated AI command with deterministic execution identity", () => {
    const event: ProbableWaffleGameCommandEvent = {
      gameInstanceId: "gi-1",
      emitterUserId: "user-1",
      tick: 0,
      playerNumber: 1,
      commands: [
        {
          type: "STOP",
          tick: 0,
          playerNumber: 2,
          actorIds: ["ai-actor-1"],
          execution: {
            schemaVersion: 1,
            commandId: "2:4:9:gi-1",
            commitmentKey: "ai-stop-9",
            source: "ai",
            authorityEpoch: 4,
            sequence: 9
          }
        }
      ]
    };
    expect(service.validate(event, createGameInstance(), { id: "user-1" } as never)).toEqual({ valid: true });
  });

  it("accepts a typed production rally-point command", () => {
    expect(
      service.validate(
        createQueueEvent({
          type: "SET_RALLY_POINT",
          tick: 0,
          playerNumber: 1,
          actorIds: ["actor-2"],
          tileVec3: { x: 7, y: 8, z: 0 },
          worldVec3: { x: 480, y: 320, z: 0 }
        }),
        createGameInstance(),
        { id: "user-1" } as never
      )
    ).toEqual({ valid: true });
  });

  it("relays an empty batch for malformed deterministic command identity", () => {
    const event = createQueueEvent({
      type: "STOP",
      tick: 0,
      playerNumber: 1,
      actorIds: ["actor-1"],
      execution: {
        schemaVersion: 1,
        commandId: "2:0:0:wrong-player",
        commitmentKey: "stop:actor-1",
        source: "human",
        authorityEpoch: 0,
        sequence: 0
      }
    });
    expect(service.validate(event, createGameInstance(), { id: "user-1" } as never)).toEqual({
      valid: false,
      relayEmpty: true,
      reason: expect.stringContaining("identity")
    });
  });

  it("rejects execution source metadata that claims AI authority over a human player", () => {
    const event = createQueueEvent({
      type: "STOP",
      tick: 0,
      playerNumber: 1,
      actorIds: ["actor-1"],
      execution: {
        schemaVersion: 1,
        commandId: "1:0:0:gi-1",
        commitmentKey: "stop:actor-1",
        source: "ai",
        authorityEpoch: 0,
        sequence: 0
      }
    });
    expect(service.validate(event, createGameInstance(), { id: "user-1" } as never)).toEqual({
      valid: false,
      relayEmpty: true,
      reason: expect.stringContaining("human player")
    });
  });
});
