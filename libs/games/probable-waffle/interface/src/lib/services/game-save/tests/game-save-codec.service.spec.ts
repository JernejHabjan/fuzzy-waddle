import { webcrypto } from "node:crypto";
import { CompressionStream as NodeCompressionStream, DecompressionStream as NodeDecompressionStream } from "node:stream/web";
import { TestBed } from "@angular/core/testing";
import {
  ObjectNames, ProbableWaffleGameInstance, ProbableWaffleGameState, ProbableWafflePlayer,
  ProbableWafflePlayerController, ProbableWafflePlayerState, type ProbableWaffleGameInstanceData,
  ResearchType, type SharedQueueSnapshotData
} from "@fuzzy-waddle/probable-waffle-protocol";
import { createAiProductionPolicyFixture } from
  "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/production/ai-production-policy-fixture";
import { aiDeadline } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/contracts/ai-core-types";
import { GameSaveCodecService } from "../game-save-codec.service";

describe("GameSaveCodecService", () => {
  const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  const originalCompressionStream = Object.getOwnPropertyDescriptor(globalThis, "CompressionStream");
  const originalDecompressionStream = Object.getOwnPropertyDescriptor(globalThis, "DecompressionStream");

  beforeAll(() => {
    Object.defineProperty(globalThis, "crypto", {
      configurable: true,
      value: webcrypto as unknown as Crypto
    });
    Object.defineProperty(globalThis, "CompressionStream", {
      configurable: true,
      value: NodeCompressionStream
    });
    Object.defineProperty(globalThis, "DecompressionStream", {
      configurable: true,
      value: NodeDecompressionStream
    });
  });

  afterAll(() => {
    if (originalCrypto) Object.defineProperty(globalThis, "crypto", originalCrypto);
    if (originalCompressionStream) Object.defineProperty(globalThis, "CompressionStream", originalCompressionStream);
    else Reflect.deleteProperty(globalThis, "CompressionStream");
    if (originalDecompressionStream) {
      Object.defineProperty(globalThis, "DecompressionStream", originalDecompressionStream);
    } else {
      Reflect.deleteProperty(globalThis, "DecompressionStream");
    }
  });

  it("round-trips game instance data", async () => {
    const service = TestBed.inject(GameSaveCodecService);
    const data = { players: [] } as unknown as ProbableWaffleGameInstanceData;

    const encoded = await service.encode(data);

    await expect(service.decode(encoded)).resolves.toEqual(data);
  });

  it("retains original AI failure age, leases, retry debt, epoch, RNG and full mixed queue metadata through the real codec", async () => {
    const { state } = createAiProductionPolicyFixture();
    const brain = { ...state, lastCommittedTick: 1999, authority: { ...state.authority,
      authorityEpoch: 4, pendingCommandIds: ["purchase"], reconciliationDeadline: aiDeadline(2001) },
      reservations: [{ claimId: "claim:original" as const, ownerPlanId: "plan:opening" as const, createdTick: 1500,
        state: { kind: "provisional" as const, expiresAt: aiDeadline(2000) }, prerequisites: [],
        priority: { urgencyClass: 2, utility: 850 } }],
      scheduler: { ...state.scheduler, decisionSequence: 17, rngState: [23, 7], boundaryFaults: [{
        owner: "optional", failures: 3, lastFailureTick: 1950, retryAtTick: 2030,
        reason: "technical_fault:Error", recoveredTick: null }] },
      blockers: [{ blockerId: "blocker:original" as const, planId: "plan:opening" as const,
        cause: "resource" as const, causeId: "wood", enteredTick: 1400, deadline: aiDeadline(2000), status: "waiting" as const }] };
    const sharedQueue = { schemaVersion: 1, queues: [[{
      type: "Production", totalTime: 1000, remainingTime: 400,
      productionData: { actorName: ObjectNames.TivaraWorkerMale,
        costData: { costType: 0, productionTime: 1000, resources: { food: 37, wood: 2 }, refundFactor: 0.5 } },
      commandContext: { playerNumber: 2, actorIds: ["producer"], execution: { schemaVersion: 1,
        commandId: "purchase", commitmentKey: "worker", source: "ai", authorityEpoch: 4, sequence: 17,
        intentId: "train", effectId: "worker-effect" } }
    }, { type: "Research", researchData: ResearchType.SnowstormSpell, totalTime: 500, remainingTime: 0,
      researchCost: { resources: { minerals: 13 }, refundFactor: 0.25 } }], []] } satisfies SharedQueueSnapshotData;
    const game = new ProbableWaffleGameInstance();
    game.gameState = new ProbableWaffleGameState({ actors: [{ name: ObjectNames.Sandhold, sharedQueue }],
      pause: false, score: 0, simulationTick: 1999,
      pendingCommandBatches: [{ tick: 2001, playerNumber: 1, commands: [{ type: "CONCEDE", playerNumber: 2,
        actorIds: [], reason: "codec-envelope-control", tick: 2001, execution: { schemaVersion: 1, source: "ai",
          commandId: "unsent-original", commitmentKey: "unsent", authorityEpoch: 4, sequence: 18,
          effectId: "effect:unsent", intentId: "intent:unsent" } }] }] });
    const player = new ProbableWafflePlayer(new ProbableWafflePlayerState(), new ProbableWafflePlayerController());
    player.playerState.data.aiBehaviorTreeState = { blackboard: {}, brainState: brain, controllerCadence: { schemaVersion: 1,
      elapsedMilliseconds: 50, queuedAfterBoundary: true, completedDecisionSequence: 17 } };
    game.players = [player];
    const codec = TestBed.inject(GameSaveCodecService);
    const encoded = await codec.encode(game.data);
    const restored = new ProbableWaffleGameInstance(await codec.decode(encoded));
    expect(restored.gameState?.data.simulationTick).toBe(1999);
    expect(restored.gameState?.data.actors[0]?.sharedQueue).toEqual(sharedQueue);
    expect(restored.gameState?.data.pendingCommandBatches).toEqual(game.gameState.data.pendingCommandBatches);
    expect(restored.players[0]?.playerState.data.aiBehaviorTreeState).toEqual(player.playerState.data.aiBehaviorTreeState);
  });

  it("preserves scoreData and scoreSnapshots Maps across save encode/decode", async () => {
    const game = new ProbableWaffleGameInstance();
    game.gameState = new ProbableWaffleGameState({
      actors: [],
      pause: false,
      score: 0,
      scoreData: new Map([
        [
          1,
          {
            playerNumber: 1,
            playerName: "Alice",
            playerType: "Human",
            factionType: "humans",
            gameResult: "pending",
            eliminated: false,
            finalScore: 120,
            metrics: { units_produced: 5 }
          }
        ]
      ]),
      scoreSnapshots: [
        {
          timestamp: 5000,
          playerScores: new Map([[1, { unitsCount: 5, buildingsCount: 2, totalResources: 400, armyValue: 50, score: 120 }]])
        }
      ]
    });

    const codec = TestBed.inject(GameSaveCodecService);
    const encoded = await codec.encode(game.data);
    const restored = new ProbableWaffleGameInstance(await codec.decode(encoded));

    expect(restored.gameState?.data.scoreData?.get(1)?.metrics["units_produced"]).toBe(5);
    expect(restored.gameState?.data.scoreSnapshots?.[0]?.playerScores.get(1)?.score).toBe(120);
  });

  it("compresses large repetitive replay payloads without stream backpressure deadlock", async () => {
    const service = TestBed.inject(GameSaveCodecService);
    // Exceed typical 64 KB Web Streams buffer to verify concurrent read/write draining.
    const largePayload = {
      players: Array.from({ length: 1200 }, (_, index) => ({
        playerStateData: { resources: { food: 500, wood: 500, stone: 250, minerals: 100 }, index },
        playerControllerData: { userId: `player-${index % 4}` }
      }))
    } as unknown as ProbableWaffleGameInstanceData;
    const rawJsonLength = JSON.stringify(largePayload).length;
    expect(rawJsonLength).toBeGreaterThan(100_000);

    const encoded = await service.encode(largePayload);
    expect(encoded.length).toBeLessThan(rawJsonLength * 0.25);
    await expect(service.decode(encoded)).resolves.toEqual(largePayload);
  });
});
