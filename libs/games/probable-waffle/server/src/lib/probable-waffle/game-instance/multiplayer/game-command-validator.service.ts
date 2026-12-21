import { Injectable, Logger } from "@nestjs/common";
import {
  type ActorDefinition,
  AllOrderTypes,
  GATE_CONTROL_ACTIONS,
  GATE_ORIENTATIONS,
  type GateControlAction,
  type GameCommand,
  ObjectNames,
  OrderType,
  type ProbableWaffleGameCommandEvent,
  type ProbableWaffleGameCommandType,
  ProbableWaffleGameCommandTypes,
  type ProbableWaffleGameInstance,
  ResearchType
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { User } from "@supabase/supabase-js";

/**
 * Result of batch validation.
 *
 * - `{ valid: true }` - relay the batch as-is to all peers.
 * - `{ valid: false, relayEmpty: true, reason }` - the player and tick are
 *   authoritative but the payload is bad; relay an empty batch so the lockstep
 *   barrier can advance without desync.
 * - `{ valid: false, relayEmpty: false, reason }` - security / ownership
 *   violation; drop the message entirely (no relay of any kind).
 */
export type GameCommandValidationResult =
  | { valid: true }
  | { valid: false; relayEmpty: boolean; reason: string; overrideTick?: number };

/**
 * Cheap server-side validation for incoming command batches.
 *
 * The server never runs the simulation, so it can only check:
 *   1. Player ownership - the JWT user must own the playerNumber they're
 *      submitting commands for.
 *   2. Sequence numbers - each player's tick must advance monotonically.
 *      On sequence mismatch, server relays an empty batch for the next
 *      canonical tick so lockstep does not stall permanently.
 *   3. Rate limiting - at most MAX_BATCHES_PER_SECOND batches per player
 *      per second; once the tick is confirmed authoritative, excess batches
 *      are replaced with an empty relay rather than dropped, so the lockstep
 *      barrier still advances.
 *   4. Payload schema - batch must be an array; individual command fields
 *      must not be wildly out of range.  Payload failures → RELAY EMPTY (the
 *      tick is authoritative but the commands cannot be applied).
 */
@Injectable()
export class GameCommandValidatorService {
  private readonly logger = new Logger(GameCommandValidatorService.name);
  private static readonly KNOWN_ORDER_TYPES = new Set(AllOrderTypes);
  private static readonly KNOWN_ACTOR_NAMES = new Set(Object.values(ObjectNames));
  private static readonly KNOWN_RESEARCH_TYPES = new Set(Object.values(ResearchType));
  private static readonly KNOWN_GATE_CONTROL_ACTIONS = new Set<GateControlAction>(GATE_CONTROL_ACTIONS);
  private static readonly KNOWN_COMMAND_TYPES = new Set<ProbableWaffleGameCommandType>(
    Object.values(ProbableWaffleGameCommandTypes)
  );

  /** Maximum tick jump allowed in one batch - guards against far-future exploits. */
  private static readonly MAX_TICK_JUMP = 10;

  /** Maximum command batches a player may send per second. */
  private static readonly MAX_BATCHES_PER_SECOND = 40;

  /** Maximum commands allowed in a single batch. */
  private static readonly MAX_COMMANDS_PER_BATCH = 100;
  private static readonly MAX_ACTOR_IDS_PER_COMMAND = 100;
  private static readonly MAX_TARGET_IDS_PER_COMMAND = 32;

  // last committed tick per (gameInstanceId → playerNumber)
  private readonly lastTick = new Map<string, Map<number, number>>();
  // Game instances recreated from client reseed can resume at high ticks.
  // Allow a one-time high initial tick per player for those instances only.
  private readonly allowHighInitialTickAfterReseed = new Set<string>();

  // rate-limit counters per (gameInstanceId → playerNumber) with rolling window
  private readonly rateBuckets = new Map<string, Map<number, { count: number; windowStart: number }>>();

  validate(
    event: ProbableWaffleGameCommandEvent,
    gameInstance: ProbableWaffleGameInstance,
    user: User
  ): GameCommandValidationResult {
    const { playerNumber, tick, commands, gameInstanceId } = event;
    const transportMeta = this.describeTransportMeta(event);

    // ── Phase 1: Security / authoritative checks ────────────────────────────
    // Failures here are protocol violations.  The batch is DROPPED entirely
    // (no relay) so a malicious sender cannot spoof a no-op commit for another
    // player's slot or inject stale/far-future ticks.

    // 1a. Ownership: the authenticated user must be the owner of this playerNumber.
    //    AI players have userId = null; only the current host may submit commands on their behalf.
    const player = gameInstance.getPlayerByNumber(playerNumber);
    if (!player) {
      this.logger.warn(
        `[GameCommand] Unknown playerNumber ${playerNumber} in instance ${gameInstanceId} ${transportMeta}`
      );
      return { valid: false, relayEmpty: false, reason: `unknown playerNumber ${playerNumber}` };
    }
    const playerUserId = player.playerController.data.userId;
    if (playerUserId !== user.id) {
      if (playerUserId !== null) {
        // Non-null userId mismatch- one human trying to control another human's units.
        this.logger.warn(
          `[GameCommand] Ownership violation: user ${user.id} tried to submit for player ${playerNumber} owned by ${playerUserId} ${transportMeta}`
        );
        return { valid: false, relayEmpty: false, reason: `ownership violation for player ${playerNumber}` };
      }
      // playerUserId === null → AI-owned slot. Only the current host may issue these commands.
      const hostUserId =
        (gameInstance.gameInstanceMetadata.data as { currentHostUserId?: string | null }).currentHostUserId ??
        gameInstance.gameInstanceMetadata.data.createdBy;
      if (hostUserId !== user.id) {
        this.logger.warn(
          `[GameCommand] AI-player command from non-host: user ${user.id} tried to submit for AI player ${playerNumber}, host is ${hostUserId} ${transportMeta}`
        );
        return { valid: false, relayEmpty: false, reason: `non-host AI command for player ${playerNumber}` };
      }
    }

    // 1b. Sequence: tick must advance (never go backwards, never jump too far).
    //     Advance the sequence tracker only after ownership is confirmed so a
    //     forged packet cannot poison another player's sequence state.
    const instanceKey = String(gameInstanceId);
    if (!this.lastTick.has(instanceKey)) this.lastTick.set(instanceKey, new Map());
    const playerTicks = this.lastTick.get(instanceKey)!;
    const prev = playerTicks.get(playerNumber) ?? -1;
    const canonicalTick = prev + 1;

    // Invalid ticks are converted into empty commits for the next canonical tick
    // so peers do not block forever on a missing slot from this player.
    if (!Number.isInteger(tick) || tick < 0) {
      this.logger.warn(`[GameCommand] Invalid tick ${tick} from player ${playerNumber} ${transportMeta}`);
      playerTicks.set(playerNumber, canonicalTick);
      return {
        valid: false,
        relayEmpty: true,
        reason: `invalid tick value ${tick}`,
        overrideTick: canonicalTick
      };
    }

    if (tick <= prev) {
      // Older heartbeats can still arrive after a newer tick was already
      // accepted for the same player. Clients now repair those gaps locally
      // when they observe accepted progress, so relaying the obsolete empty
      // batch here only creates noisy late echoes without adding authority.
      this.logger.warn(
        `[GameCommand] Stale batch: game=${gameInstanceId} player=${playerNumber} user=${user.id} emitter=${event.emitterUserId ?? "n/a"} ` +
          `sentTick=${tick} lastAcceptedTick=${prev} canonicalNextTick=${canonicalTick} commandCount=${commands.length} ${transportMeta}`
      );
      // Do not advance sequence state for stale duplicates/out-of-order old packets.
      // The authoritative slot for this tick already exists; advancing here can
      // force canonical tick drift and create stale-loop cascades.
      return {
        valid: false,
        relayEmpty: false,
        reason: `stale tick ${tick} (last: ${prev})`
      };
    }
    if (prev === -1 && this.allowHighInitialTickAfterReseed.has(instanceKey)) {
      playerTicks.set(playerNumber, tick);
    } else if (tick > prev + GameCommandValidatorService.MAX_TICK_JUMP + 1) {
      this.logger.warn(
        `[GameCommand] Tick jump too large: player ${playerNumber} jumped from ${prev} to ${tick} ${transportMeta}`
      );
      playerTicks.set(playerNumber, canonicalTick);
      return {
        valid: false,
        relayEmpty: true,
        reason: `tick jump too large (${prev} → ${tick})`,
        overrideTick: canonicalTick
      };
    } else {
      // Sequence accepted- record the tick now so subsequent checks can treat
      // this slot as authoritative even if the payload turns out to be invalid.
      playerTicks.set(playerNumber, tick);
    }

    // ── Phase 2: Payload / content checks ───────────────────────────────────
    // The tick and player are now confirmed as authoritative.  Any failure
    // below results in RELAY EMPTY so the lockstep barrier advances without
    // desync: the sender committed this slot but with no valid commands.

    // 2a. Schema: commands must be an array within size limits.
    if (!Array.isArray(commands)) {
      this.logger.warn(`[GameCommand] commands field is not an array from player ${playerNumber}`);
      return { valid: false, relayEmpty: true, reason: `commands field is not an array` };
    }
    if (commands.length > GameCommandValidatorService.MAX_COMMANDS_PER_BATCH) {
      this.logger.warn(`[GameCommand] Oversized batch (${commands.length}) from player ${playerNumber} - dropping`);
      return {
        valid: false,
        relayEmpty: true,
        reason: `oversized batch (${commands.length} > ${GameCommandValidatorService.MAX_COMMANDS_PER_BATCH})`
      };
    }

    // 2b. Rate limiting: sliding 1-second window.
    if (!this.rateBuckets.has(instanceKey)) this.rateBuckets.set(instanceKey, new Map());
    const buckets = this.rateBuckets.get(instanceKey)!;
    const now = Date.now();
    const bucket = buckets.get(playerNumber) ?? { count: 0, windowStart: now };
    if (now - bucket.windowStart > 1000) {
      bucket.count = 0;
      bucket.windowStart = now;
    }
    bucket.count++;
    buckets.set(playerNumber, bucket);
    if (bucket.count > GameCommandValidatorService.MAX_BATCHES_PER_SECOND) {
      this.logger.warn(`[GameCommand] Rate limit exceeded for player ${playerNumber} in instance ${gameInstanceId}`);
      return {
        valid: false,
        relayEmpty: true,
        reason: `rate limit exceeded (${bucket.count} batches/s)`
      };
    }

    // 2c. Per-command payload checks.
    const actorIndex = this.getActorIndex(gameInstance);
    for (const command of commands) {
      const payloadError = this.validateCommandPayload(
        command,
        tick,
        playerNumber,
        actorIndex,
        gameInstanceId,
        gameInstance,
        user
      );
      if (payloadError !== null) {
        return { valid: false, relayEmpty: true, reason: payloadError };
      }
    }

    return { valid: true };
  }

  /** Remove state for a game instance after it ends, to prevent memory leaks. */
  cleanup(gameInstanceId: string): void {
    this.lastTick.delete(gameInstanceId);
    this.rateBuckets.delete(gameInstanceId);
    this.allowHighInitialTickAfterReseed.delete(gameInstanceId);
  }

  /**
   * Allows one high initial tick after server-side instance recreation.
   * Without this, the first post-reseed batch would be dropped as a tick jump.
   */
  allowInitialTickBootstrap(gameInstanceId: string): void {
    this.allowHighInitialTickAfterReseed.add(gameInstanceId);
  }

  /**
   * Validates a single command's payload.
   * Returns null on success, or an error string describing the failure.
   */
  private validateCommandPayload(
    command: GameCommand,
    expectedTick: number,
    playerNumber: number,
    actorIndex: Map<string, ActorDefinition>,
    gameInstanceId: string,
    gameInstance: ProbableWaffleGameInstance,
    user: User
  ): string | null {
    if (!command || typeof command !== "object") {
      this.logger.warn(`[GameCommand] Non-object command in ${gameInstanceId}`);
      return `non-object command`;
    }

    const payload = command as RawGameCommand;
    const type = payload.type;
    if (!this.isKnownCommandType(type)) {
      this.logger.warn(`[GameCommand] Unknown command type ${String(type)} in ${gameInstanceId}`);
      return `unknown command type "${String(type)}"`;
    }
    if (payload.tick !== expectedTick || !Number.isInteger(payload.playerNumber)) {
      this.logger.warn(`[GameCommand] Inner command metadata mismatch for player ${playerNumber} in ${gameInstanceId}`);
      return `command metadata mismatch (tick=${String(payload.tick)}, player=${String(payload.playerNumber)})`;
    }
    const commandPlayerNumber = payload.playerNumber as number;
    if (commandPlayerNumber !== playerNumber) {
      const commandPlayer = gameInstance.getPlayerByNumber(commandPlayerNumber);
      const hostUserId =
        (gameInstance.gameInstanceMetadata.data as { currentHostUserId?: string | null }).currentHostUserId ??
        gameInstance.gameInstanceMetadata.data.createdBy;
      if (!commandPlayer || commandPlayer.playerController.data.userId !== null || hostUserId !== user.id) {
        this.logger.warn(
          `[GameCommand] Invalid delegated authority: outer player ${playerNumber} attempted command for ${commandPlayerNumber} in ${gameInstanceId}`
        );
        return `invalid delegated command authority for player ${commandPlayerNumber}`;
      }
    }

    const executionError = this.validateExecutionMetadata(payload.execution, commandPlayerNumber);
    if (executionError) return executionError;
    if (payload.execution && typeof payload.execution === "object") {
      const executionSource = (payload.execution as RawExecutionMetadata).source;
      const commandPlayer = gameInstance.getPlayerByNumber(commandPlayerNumber);
      if (commandPlayer?.playerController.data.userId === null && executionSource !== "ai") {
        return `AI command source does not match delegated player authority`;
      }
      if (commandPlayer?.playerController.data.userId !== null && executionSource === "ai") {
        return `AI command source cannot control a human player`;
      }
    }

    const actorIds = this.readActorIds(payload.actorIds);
    const actorIdsMayBeEmpty =
      type === ProbableWaffleGameCommandTypes.Concede || type === ProbableWaffleGameCommandTypes.CampaignCoopEvent;
    if (
      !actorIds ||
      (!actorIdsMayBeEmpty && actorIds.length === 0) ||
      actorIds.length > GameCommandValidatorService.MAX_ACTOR_IDS_PER_COMMAND
    ) {
      this.logger.warn(`[GameCommand] Invalid actorIds for player ${commandPlayerNumber} in ${gameInstanceId}`);
      return `invalid actorIds for player ${commandPlayerNumber}`;
    }
    const unknownActorIds: string[] = [];
    for (const actorId of actorIds) {
      const actor = actorIndex.get(actorId);
      if (!actor) {
        unknownActorIds.push(actorId);
        continue;
      }
      const hostUserId =
        (gameInstance.gameInstanceMetadata?.data as { currentHostUserId?: string | null } | undefined)
          ?.currentHostUserId ?? gameInstance.gameInstanceMetadata?.data?.createdBy;
      // Neutral wildlife has no player owner. Only the host may relay its movement.
      const hostNeutralSharkMove =
        hostUserId === user.id &&
        type === ProbableWaffleGameCommandTypes.Move &&
        actor.name === ObjectNames.Shark &&
        actor.owner?.ownerId == null;
      if (actor.owner?.ownerId !== commandPlayerNumber && !hostNeutralSharkMove) {
        this.logger.warn(
          `[GameCommand] Ownership violation for actor ${actorId} by player ${commandPlayerNumber} in ${gameInstanceId}`
        );
        return `actor "${actorId}" not owned by player ${commandPlayerNumber}`;
      }
    }
    if (unknownActorIds.length > 0) {
      // The API mirrors game-instance state for validation/history, but the host
      // scene is still the live authority for actor lifecycle during long-running
      // matches and desync correction. Rejecting commands here on "unknown actor"
      // would drop valid authoritative inputs whenever the server-side mirror lags.
      this.logger.warn(
        `[GameCommand] Allowing ${unknownActorIds.length} unknown actor id(s) for player ${playerNumber} in ${gameInstanceId}; ` +
          `server actor mirror is behind authoritative sim. sample=${unknownActorIds.slice(0, 3).join(",")}`
      );
    }

    switch (type) {
      case ProbableWaffleGameCommandTypes.Move: {
        if (!(payload.queue === true || payload.queue === false)) {
          this.logger.warn(`[GameCommand] Invalid queue flag for MOVE in ${gameInstanceId}`);
          return `invalid queue flag for MOVE`;
        }
        if (!this.isValidTileVector3(payload.tileVec3) || !this.isValidWorldVector3(payload.worldVec3)) {
          this.logger.warn(`[GameCommand] Invalid move vector payload in ${gameInstanceId}`);
          return `invalid move vector payload`;
        }
        return null;
      }
      case ProbableWaffleGameCommandTypes.ActorAction: {
        const orderType = typeof payload.orderType === "string" ? payload.orderType : undefined;
        const knownOrderType = this.toKnownOrderType(orderType);
        if (!(payload.queue === true || payload.queue === false)) {
          this.logger.warn(`[GameCommand] Invalid queue flag for ACTOR_ACTION in ${gameInstanceId}`);
          return `invalid queue flag for ACTOR_ACTION`;
        }
        if (payload.tileVec3 !== undefined && !this.isValidTileVector3(payload.tileVec3)) {
          this.logger.warn(`[GameCommand] Invalid tileVec3 for ACTOR_ACTION in ${gameInstanceId}`);
          return `invalid tileVec3 for ACTOR_ACTION`;
        }
        if (payload.orderType !== undefined && typeof payload.orderType !== "string") {
          this.logger.warn(`[GameCommand] Invalid orderType for ACTOR_ACTION in ${gameInstanceId}`);
          return `invalid orderType for ACTOR_ACTION`;
        }
        if (orderType !== undefined && knownOrderType === undefined) {
          this.logger.warn(`[GameCommand] Unknown orderType ${orderType} in ${gameInstanceId}`);
          return `unknown orderType "${orderType}"`;
        }
        if (knownOrderType === OrderType.Patrol || knownOrderType === OrderType.HoldPosition) {
          const requiresTile = knownOrderType === OrderType.Patrol;
          const tile = payload.tileVec3 as PartialVector3 | undefined;
          if (payload.queue || payload.targetObjectIds !== undefined || (requiresTile ? tile?.z !== 0 : !!tile)) {
            return `invalid target or queue for ${knownOrderType}`;
          }
        }
        if (payload.targetObjectIds !== undefined) {
          const targetIds = this.readActorIds(payload.targetObjectIds);
          if (!targetIds || targetIds.length > GameCommandValidatorService.MAX_TARGET_IDS_PER_COMMAND) {
            this.logger.warn(`[GameCommand] Invalid targetObjectIds for ACTOR_ACTION in ${gameInstanceId}`);
            return `invalid targetObjectIds for ACTOR_ACTION`;
          }
        }
        return null;
      }
      case ProbableWaffleGameCommandTypes.Stop:
        return null;
      case ProbableWaffleGameCommandTypes.Production: {
        if (!this.isKnownActorName(payload.actorName)) {
          this.logger.warn(`[GameCommand] Invalid actorName for PRODUCTION in ${gameInstanceId}`);
          return `invalid actorName for PRODUCTION`;
        }
        return null;
      }
      case ProbableWaffleGameCommandTypes.CancelProduction:
        if (!Number.isInteger(payload.queueIndex) || (payload.queueIndex as number) < 0) {
          this.logger.warn(`[GameCommand] Invalid queueIndex for CANCEL_PRODUCTION in ${gameInstanceId}`);
          return `invalid queueIndex for CANCEL_PRODUCTION`;
        }
        return null;
      case ProbableWaffleGameCommandTypes.Research:
        if (!this.isKnownResearchType(payload.researchType)) {
          this.logger.warn(`[GameCommand] Invalid researchType for RESEARCH in ${gameInstanceId}`);
          return `invalid researchType for RESEARCH`;
        }
        return null;
      case ProbableWaffleGameCommandTypes.CancelResearch:
        return null;
      case ProbableWaffleGameCommandTypes.GateControl:
        if (!this.isKnownGateControlAction(payload.action)) {
          this.logger.warn(`[GameCommand] Invalid action for GATE_CONTROL in ${gameInstanceId}`);
          return `invalid action for GATE_CONTROL`;
        }
        return null;
      case ProbableWaffleGameCommandTypes.Construct:
        if (!this.isKnownActorName(payload.actorName)) return `invalid actorName for CONSTRUCT`;
        if (
          payload.gateOrientation !== undefined &&
          ((payload.actorName !== ObjectNames.WoodenGate && payload.actorName !== ObjectNames.StoneGate) ||
            typeof payload.gateOrientation !== "string" ||
            !GATE_ORIENTATIONS.some((orientation) => orientation === payload.gateOrientation))
        ) {
          return `invalid gateOrientation for CONSTRUCT`;
        }
        if (
          payload.attachedGateActorId !== undefined &&
          (payload.actorName !== ObjectNames.Drawbridge || !this.isSafeIdentifier(payload.attachedGateActorId))
        ) {
          return `invalid attachedGateActorId for CONSTRUCT`;
        }
        if (!this.isValidTileVector3(payload.tileVec3)) return `invalid tileVec3 for CONSTRUCT`;
        if (!this.isSafeIdentifier(payload.siteKey)) return `invalid siteKey for CONSTRUCT`;
        return null;
      case ProbableWaffleGameCommandTypes.CastSpell:
        if (!this.isSafeIdentifier(payload.spellType)) return `invalid spellType for CAST_SPELL`;
        if (!this.isValidTileVector3(payload.tileVec3)) return `invalid tileVec3 for CAST_SPELL`;
        if (payload.targetObjectId !== undefined && !this.isSafeIdentifier(payload.targetObjectId)) {
          return `invalid targetObjectId for CAST_SPELL`;
        }
        return null;
      case ProbableWaffleGameCommandTypes.Unload:
        if (payload.passengerIds !== undefined) {
          const passengerIds = this.readActorIds(payload.passengerIds);
          if (!passengerIds || passengerIds.length > GameCommandValidatorService.MAX_TARGET_IDS_PER_COMMAND) {
            return `invalid passengerIds for UNLOAD`;
          }
        }
        if (payload.tileVec3 !== undefined && !this.isValidTileVector3(payload.tileVec3)) {
          return `invalid tileVec3 for UNLOAD`;
        }
        return null;
      case ProbableWaffleGameCommandTypes.SetRallyPoint:
        if (!this.isValidTileVector3(payload.tileVec3) || !this.isValidWorldVector3(payload.worldVec3)) {
          return `invalid vector payload for SET_RALLY_POINT`;
        }
        if (payload.targetObjectId !== undefined && !this.isSafeIdentifier(payload.targetObjectId)) {
          return `invalid targetObjectId for SET_RALLY_POINT`;
        }
        return null;
      case ProbableWaffleGameCommandTypes.Concede:
        if (typeof payload.reason !== "string" || payload.reason.length === 0 || payload.reason.length > 160) {
          return `invalid reason for CONCEDE`;
        }
        return null;
      case ProbableWaffleGameCommandTypes.CampaignCoopEvent: {
        const eventKind = (payload as { eventKind?: unknown }).eventKind;
        const targetId = (payload as { targetId?: unknown }).targetId;
        const skipped = (payload as { skipped?: unknown }).skipped;
        if (
          eventKind !== "cinematic-skip-vote" &&
          eventKind !== "cinematic-finished" &&
          eventKind !== "dialogue-acknowledged"
        ) {
          return `invalid eventKind for CAMPAIGN_COOP_EVENT`;
        }
        if (typeof targetId !== "string" || targetId.length === 0 || targetId.length > 160) {
          return `invalid targetId for CAMPAIGN_COOP_EVENT`;
        }
        if (skipped !== undefined && typeof skipped !== "boolean") {
          return `invalid skipped flag for CAMPAIGN_COOP_EVENT`;
        }
        return null;
      }
    }
  }

  private validateExecutionMetadata(value: unknown, playerNumber: number): string | null {
    if (value === undefined) return null;
    if (!value || typeof value !== "object") return `invalid command execution metadata`;
    const execution = value as RawExecutionMetadata;
    if (
      execution.schemaVersion !== 1 ||
      !this.isSafeIdentifier(execution.commandId) ||
      !this.isSafeIdentifier(execution.commitmentKey) ||
      !["human", "ai", "campaign", "replay"].includes(String(execution.source)) ||
      !Number.isSafeInteger(execution.authorityEpoch) ||
      (execution.authorityEpoch as number) < 0 ||
      !Number.isSafeInteger(execution.sequence) ||
      (execution.sequence as number) < 0
    ) {
      return `invalid command execution metadata`;
    }
    const expectedPrefix = `${playerNumber}:${execution.authorityEpoch}:${execution.sequence}:`;
    if (!(execution.commandId as string).startsWith(expectedPrefix)) {
      return `command identity does not match player/epoch/sequence`;
    }
    return null;
  }

  private isKnownCommandType(value: unknown): value is ProbableWaffleGameCommandType {
    return (
      typeof value === "string" &&
      GameCommandValidatorService.KNOWN_COMMAND_TYPES.has(value as ProbableWaffleGameCommandType)
    );
  }

  private readActorIds(value: unknown): string[] | null {
    if (!Array.isArray(value)) {
      return null;
    }
    const actorIds = value.filter((actorId): actorId is string => this.isSafeIdentifier(actorId));
    return actorIds.length === value.length && new Set(actorIds).size === actorIds.length ? actorIds : null;
  }

  private getActorIndex(gameInstance: ProbableWaffleGameInstance): Map<string, ActorDefinition> {
    const actorIndex = new Map<string, ActorDefinition>();
    for (const actor of gameInstance.gameState?.data.actors ?? []) {
      const actorId = actor.id?.id;
      if (!actorId) {
        continue;
      }
      actorIndex.set(actorId, actor);
    }
    return actorIndex;
  }

  private toKnownOrderType(orderType: string | undefined): OrderType | undefined {
    if (!orderType || !GameCommandValidatorService.KNOWN_ORDER_TYPES.has(orderType as OrderType)) {
      return undefined;
    }

    return orderType as OrderType;
  }

  private isKnownActorName(value: unknown): value is ObjectNames {
    return typeof value === "string" && GameCommandValidatorService.KNOWN_ACTOR_NAMES.has(value as ObjectNames);
  }

  private isKnownResearchType(value: unknown): value is ResearchType {
    return typeof value === "string" && GameCommandValidatorService.KNOWN_RESEARCH_TYPES.has(value as ResearchType);
  }

  private isKnownGateControlAction(value: unknown): value is GateControlAction {
    return (
      typeof value === "string" &&
      GameCommandValidatorService.KNOWN_GATE_CONTROL_ACTIONS.has(value as GateControlAction)
    );
  }

  private isValidTileVector3(value: unknown): boolean {
    if (!value || typeof value !== "object") {
      return false;
    }
    const vector = value as PartialVector3;
    return this.isFiniteInteger(vector.x) && this.isFiniteInteger(vector.y) && this.isFiniteInteger(vector.z);
  }

  private isValidWorldVector3(value: unknown): boolean {
    if (!value || typeof value !== "object") {
      return false;
    }
    const vector = value as PartialVector3;
    return this.isFiniteNumber(vector.x) && this.isFiniteNumber(vector.y) && this.isFiniteNumber(vector.z);
  }

  private isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
  }

  private isFiniteInteger(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && Number.isInteger(value);
  }

  private isSafeIdentifier(value: unknown): value is string {
    return typeof value === "string" && value.length > 0 && value.length <= 256 && /^[a-zA-Z0-9_.:@/-]+$/.test(value);
  }

  private describeTransportMeta(event: ProbableWaffleGameCommandEvent): string {
    const transportMeta = event.transportMeta;
    if (!transportMeta) {
      return "transportMeta=none";
    }

    return `transportMeta={clientSeq=${transportMeta.clientSequence} clientObservedTick=${transportMeta.clientObservedTick} clientAckTick=${transportMeta.clientAcknowledgedLocalTick} clientSource=${transportMeta.clientSource} serverRelaySeq=${transportMeta.serverRelaySequence ?? "none"}}`;
  }
}

type RawGameCommand = {
  type?: unknown;
  tick?: unknown;
  playerNumber?: unknown;
  actorIds?: unknown;
  queue?: unknown;
  tileVec3?: unknown;
  worldVec3?: unknown;
  orderType?: unknown;
  targetObjectIds?: unknown;
  actorName?: unknown;
  queueIndex?: unknown;
  researchType?: unknown;
  action?: unknown;
  gateOrientation?: unknown;
  attachedGateActorId?: unknown;
  execution?: unknown;
  siteKey?: unknown;
  spellType?: unknown;
  targetObjectId?: unknown;
  passengerIds?: unknown;
  reason?: unknown;
};

type RawExecutionMetadata = {
  schemaVersion?: unknown;
  commandId?: unknown;
  commitmentKey?: unknown;
  source?: unknown;
  authorityEpoch?: unknown;
  sequence?: unknown;
};

type PartialVector3 = {
  x?: unknown;
  y?: unknown;
  z?: unknown;
};
