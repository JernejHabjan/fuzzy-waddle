import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Cron, CronExpression } from "@nestjs/schedule";
import type { User } from "@supabase/supabase-js";
import type { Subscription } from "rxjs";
import { PartyService } from "@fuzzy-waddle/platform-identity/server/social/party.service";
import { PresenceService } from "@fuzzy-waddle/platform-identity/server/social/presence.service";
import { asSocialUserId } from "@fuzzy-waddle/platform-identity";
import {
  createPlayerLobbyDefinition,
  FactionType,
  getMapMaxPlayers,
  getRandomFactionType,
  type MatchmakingActivity,
  MatchmakingTeamConfiguration,
  ProbableWaffleGameInstance,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  type ProbableWaffleGameStateData,
  ProbableWaffleLevels,
  type ProbableWaffleMapEnum,
  ProbableWafflePlayerType,
  ProbableWaffleTerrainVisibility,
  type RequestGameSearchForMatchMakingDto,
  type MatchmakingSearchStatus
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameSessionState, type GameInstanceId } from "@fuzzy-waddle/platform-game-sessions";
import { GameInstanceService } from "../game-instance/game-instance.service";
import { GameInstanceGateway } from "../game-instance/game-instance.gateway";
import { RoomServerService } from "../game-room/room-server.service";
import { GameSessionService } from "../game-session/game-session.service";
import { GameInstanceHolderService } from "../game-instance/game-instance-holder.service";
import type { MatchmakingServiceInterface } from "./matchmaking.service.interface";
import { placeTickets, type PlacementTicket } from "./party-ticket-placement";

interface Ticket extends PlacementTicket {
  owner: User;
  leaderName: string;
  members: ReadonlyArray<{ id: string; faction: FactionType | null }>;
  mode: MatchmakingTeamConfiguration;
  capacity: number;
  party?: { id: string; revision: number };
  allowInParty?: boolean;
  expiresAt: number;
}

interface PendingPartyQueue {
  readonly id: string;
  readonly ticket: Ticket;
  readonly approved: Set<string>;
  readonly expiresAt: number;
}

const PARTY_QUEUE_CONFIRM_MS = 60_000;

/** One in-memory queue owner serializes ticket changes and admission to a completed match. */
@Injectable()
export class MatchmakingService implements MatchmakingServiceInterface, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MatchmakingService.name);
  private readonly tickets = new Set<Ticket>();
  private readonly queued = new Map<string, Ticket>();
  private readonly proposals = new Set<PendingPartyQueue>();
  private readonly pendingByUser = new Map<string, PendingPartyQueue>();
  private readonly found = new Map<string, { game: GameInstanceId; expiresAt: number }>();
  private tail: Promise<unknown> = Promise.resolve();
  private changes?: Subscription;

  constructor(
    private readonly gameInstanceService: GameInstanceService,
    private readonly roomServerService: RoomServerService,
    private readonly gameInstanceGateway: GameInstanceGateway,
    private readonly gameSessionService: GameSessionService,
    private readonly gameInstanceHolderService: GameInstanceHolderService,
    private readonly parties: PartyService,
    private readonly presence: PresenceService
  ) {}

  /** Use the queue and game state directly so hidden rooms and multi-player queues are counted correctly. */
  getActivity(): MatchmakingActivity {
    const online = new Set<string>(this.presence.onlineUserIds());
    const inGame = new Set<string>();
    for (const game of this.gameInstanceHolderService.openGameInstances) {
      const state = game.gameInstanceMetadata.data.sessionState;
      if (
        state !== GameSessionState.MovingPlayersToGame &&
        state !== GameSessionState.StartingTheGame &&
        state !== GameSessionState.InProgress
      ) {
        continue;
      }
      for (const player of game.players) {
        const { userId, playerDefinition } = player.playerController.data;
        if (userId && online.has(userId) && playerDefinition?.playerType === ProbableWafflePlayerType.Human) {
          inGame.add(userId);
        }
      }
    }

    const searching = new Set<string>();
    const now = Date.now();
    for (const ticket of this.tickets) {
      if (ticket.expiresAt <= now) continue;
      for (const { id } of ticket.members) {
        if (online.has(id) && !inGame.has(id)) searching.add(id);
      }
    }
    return { online: online.size, searching: searching.size, inGame: inGame.size };
  }

  onModuleInit(): void {
    if (Number(process.env.SOCIAL_QUEUE_REPLICAS ?? 1) !== 1) {
      throw new Error("Social matchmaking requires one queue owner");
    }
    this.changes = this.parties.changes.subscribe((users) => {
      for (const ticket of new Set(users.map((user) => this.queued.get(user)))) {
        if (!ticket) continue;
        void this.serial(async () => {
          if (this.tickets.has(ticket) && !(await this.isCurrent(ticket))) {
            this.remove(ticket);
            this.notifyMembers(ticket.members);
          }
        }).catch(() => this.logger.warn("Could not revalidate a matchmaking ticket"));
      }
      for (const proposal of new Set(users.map((user) => this.pendingByUser.get(user)))) {
        if (!proposal) continue;
        void this.serial(async () => {
          if (this.proposals.has(proposal) && !(await this.isCurrent(proposal.ticket))) {
            this.removeProposal(proposal);
            this.notifyMembers(proposal.ticket.members);
          }
        }).catch(() => this.logger.warn("Could not revalidate a matchmaking ready check"));
      }
    });
  }

  onModuleDestroy(): void {
    this.changes?.unsubscribe();
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleCron(): Promise<void> {
    await this.serial(() => {
      const now = Date.now();
      for (const ticket of this.tickets) {
        if (ticket.expiresAt <= now) {
          this.remove(ticket);
          this.notifyMembers(ticket.members);
        }
      }
      for (const proposal of this.proposals) {
        if (proposal.expiresAt <= now) {
          this.removeProposal(proposal);
          this.notifyMembers(proposal.ticket.members);
        }
      }
      for (const [id, match] of this.found) if (match.expiresAt <= now) this.found.delete(id);
    });
  }

  status(user: User): MatchmakingSearchStatus {
    return this.statusFor(user.id);
  }

  private statusFor(userId: string): MatchmakingSearchStatus {
    const match = this.found.get(userId);
    if (
      match &&
      match.expiresAt > Date.now() &&
      this.gameInstanceService.findGameInstance(match.game)?.isPlayer(userId)
    ) {
      return { state: "matched", gameInstanceId: match.game };
    }
    const proposal = this.pendingByUser.get(userId);
    if (proposal && proposal.expiresAt > Date.now()) {
      return {
        state: "confirming",
        proposalId: proposal.id,
        leaderId: proposal.ticket.owner.id,
        leaderName: proposal.ticket.leaderName,
        mode: proposal.ticket.mode,
        playerCount: proposal.ticket.capacity,
        approvedCount: proposal.approved.size,
        totalCount: proposal.ticket.members.length,
        viewerApproved: proposal.approved.has(userId),
        expiresAt: new Date(proposal.expiresAt).toISOString()
      };
    }
    return { state: (this.queued.get(userId)?.expiresAt ?? 0) > Date.now() ? "queued" : "idle" };
  }

  requestGameSearchForMatchMaking(dto: RequestGameSearchForMatchMakingDto, user: User): Promise<void> {
    return this.serial(async () => {
      const ticket = await this.createTicket(dto, user);
      for (const { id } of ticket.members) {
        const queued = this.queued.get(id);
        if (queued && queued.expiresAt <= Date.now()) this.remove(queued);
        const pending = this.pendingByUser.get(id);
        if (pending && pending.expiresAt <= Date.now()) this.removeProposal(pending);
      }
      const existing = this.queued.get(user.id);
      if (
        existing?.owner.id === user.id &&
        existing.mode === ticket.mode &&
        existing.capacity === ticket.capacity &&
        existing.party?.id === ticket.party?.id &&
        existing.party?.revision === ticket.party?.revision &&
        existing.maps.join() === ticket.maps.join() &&
        existing.members.find(({ id }) => id === user.id)?.faction === dto.factionType
      ) {
        await this.tryMatch(existing);
        return;
      }
      const existingProposal = this.pendingByUser.get(user.id);
      if (
        existingProposal?.ticket.owner.id === user.id &&
        existingProposal.ticket.mode === ticket.mode &&
        existingProposal.ticket.capacity === ticket.capacity &&
        existingProposal.ticket.party?.id === ticket.party?.id &&
        existingProposal.ticket.party?.revision === ticket.party?.revision &&
        existingProposal.ticket.maps.join() === ticket.maps.join()
      ) {
        this.notifyMembers(existingProposal.ticket.members);
        return;
      }
      if (
        ticket.members.some(
          ({ id }) => this.queued.has(id) || this.pendingByUser.has(id) || this.statusFor(id).state === "matched"
        )
      ) {
        throw new ConflictException("A player already has a search or match");
      }
      if (ticket.members.length > 1) {
        const proposal: PendingPartyQueue = {
          id: randomUUID(),
          ticket,
          approved: new Set([user.id]),
          expiresAt: Date.now() + PARTY_QUEUE_CONFIRM_MS
        };
        this.proposals.add(proposal);
        for (const { id } of ticket.members) this.pendingByUser.set(id, proposal);
        this.notifyMembers(ticket.members);
        return;
      }
      await this.enqueueTicket(ticket);
    });
  }

  confirmPartyQueue(user: User): Promise<void> {
    return this.serial(async () => {
      const proposal = this.pendingByUser.get(user.id);
      if (!proposal || proposal.expiresAt <= Date.now()) {
        if (proposal) {
          this.removeProposal(proposal);
          this.notifyMembers(proposal.ticket.members);
        }
        throw new ConflictException("The matchmaking ready check has expired");
      }
      if (!(await this.isCurrent(proposal.ticket))) {
        this.removeProposal(proposal);
        this.notifyMembers(proposal.ticket.members);
        throw new ConflictException("The party has changed. Start matchmaking again.");
      }
      proposal.approved.add(user.id);
      if (proposal.approved.size < proposal.ticket.members.length) {
        this.notifyMembers(proposal.ticket.members);
        return;
      }
      this.removeProposal(proposal);
      await this.enqueueTicket(proposal.ticket);
    });
  }

  declinePartyQueue(user: User): Promise<void> {
    return this.serial(() => {
      const proposal = this.pendingByUser.get(user.id);
      if (!proposal) return;
      this.removeProposal(proposal);
      this.notifyMembers(proposal.ticket.members);
    });
  }

  stopRequestGameSearchForMatchmaking(user: User): Promise<void> {
    return this.serial(() => {
      const proposal = this.pendingByUser.get(user.id);
      if (proposal?.ticket.owner.id === user.id) {
        this.removeProposal(proposal);
        this.notifyMembers(proposal.ticket.members);
      }
      const ticket = this.queued.get(user.id);
      if (ticket?.owner.id === user.id) {
        this.remove(ticket);
        this.notifyMembers(ticket.members);
      }
    });
  }

  private async enqueueTicket(ticket: Ticket): Promise<void> {
    if (ticket.members.some(({ id }) => this.queued.has(id) || this.statusFor(id).state === "matched")) {
      throw new ConflictException("A player already has a search or match");
    }
    this.tickets.add(ticket);
    for (const { id } of ticket.members) {
      this.queued.set(id, ticket);
      this.presence.setActivity(asSocialUserId(id), "queued");
    }
    this.notifyMembers(ticket.members);
    try {
      await this.tryMatch(ticket);
    } catch (error) {
      if (this.tickets.has(ticket)) {
        this.remove(ticket);
        this.notifyMembers(ticket.members);
      }
      throw error;
    }
  }

  private async createTicket(dto: RequestGameSearchForMatchMakingDto, user: User): Promise<Ticket> {
    if (!dto || typeof dto !== "object") throw new BadRequestException("Invalid matchmaking options");
    const mode = dto.teamConfiguration ?? MatchmakingTeamConfiguration.FreeForAll;
    if (
      !Object.values(MatchmakingTeamConfiguration).includes(mode) ||
      !Array.isArray(dto.mapPoolIds) ||
      dto.mapPoolIds.length === 0 ||
      dto.mapPoolIds.length > 50 ||
      !dto.mapPoolIds.every(Number.isInteger) ||
      (dto.factionType !== null &&
        (typeof dto.factionType !== "number" || typeof FactionType[dto.factionType] !== "string"))
    ) {
      throw new BadRequestException("Invalid matchmaking options");
    }
    const maps = [...new Set(dto.mapPoolIds)];
    const levels = maps.map((id) => ProbableWaffleLevels[id as ProbableWaffleMapEnum]);
    if (levels.some((level) => !level || level.testOnly || (level.devOnly && process.env.NODE_ENV === "production"))) {
      throw new BadRequestException("Matchmaking map pool contains an unavailable map");
    }
    const teamSize = this.teamSize(mode);
    const capacity = teamSize
      ? teamSize * 2
      : (dto.playerCount ?? (levels[0] ? getMapMaxPlayers(levels[0].mapInfo) : 0));
    if (
      (dto.playerCount !== undefined && dto.playerCount !== capacity) ||
      !Number.isInteger(capacity) ||
      capacity < 2 ||
      capacity > 8 ||
      levels.some((level) => {
        const mapSeats = getMapMaxPlayers(level.mapInfo);
        return teamSize ? mapSeats < capacity : mapSeats !== capacity;
      })
    ) {
      throw new BadRequestException("Choose maps matching the requested player count");
    }

    const solo = dto.solo === true;
    const { party } = solo ? { party: null } : await this.parties.snapshot(user);
    if (!solo && dto.partyRevision !== undefined && party?.revision !== dto.partyRevision) {
      throw new ConflictException("The party has changed. Refresh and retry.");
    }
    if (!solo && party && party.leaderId !== user.id) {
      throw new ForbiddenException("Only the party leader can queue");
    }
    const members = party?.members.map(({ id }) => ({ id, faction: id === user.id ? dto.factionType : null })) ?? [
      { id: user.id, faction: dto.factionType }
    ];
    if (members.length > (teamSize ?? capacity)) throw new BadRequestException("The party is too large for this mode");
    if (party && members.some(({ id }) => this.presence.getState(asSocialUserId(id)) === "offline")) {
      throw new ConflictException("All party members must be online to queue");
    }
    if (party && members.some(({ id }) => this.presence.getState(asSocialUserId(id)) === "in_game")) {
      throw new ConflictException("A party member is currently in an active game.");
    }
    const leaderName =
      party?.members.find(({ id }) => id === user.id)?.displayName ??
      (typeof user.user_metadata?.["display_name"] === "string" ? user.user_metadata["display_name"] : undefined) ??
      "Party leader";
    return {
      owner: user,
      leaderName,
      members,
      players: members.length,
      maps,
      mode,
      capacity,
      party: party ? { id: party.id, revision: party.revision } : undefined,
      allowInParty: solo,
      expiresAt: Date.now() + 15 * 60_000
    };
  }

  private async tryMatch(newTicket: Ticket): Promise<void> {
    const candidates = [...this.tickets].filter(
      ({ mode, capacity, expiresAt }) =>
        mode === newTicket.mode && capacity === newTicket.capacity && expiresAt > Date.now()
    );
    for (const map of newTicket.maps) {
      // An invalid ticket can win placement ahead of a valid combination on the same map.
      for (;;) {
        const selection = placeTickets(candidates, map, newTicket.capacity, this.teamSize(newTicket.mode));
        if (!selection) break;
        const validity = await Promise.all(selection.map(({ ticket }) => this.isCurrent(ticket)));
        const invalid = selection.filter(({ ticket }, index) => !validity[index] || ticket.expiresAt <= Date.now());
        if (invalid.length) {
          for (const { ticket } of invalid) {
            this.remove(ticket);
            const index = candidates.indexOf(ticket);
            if (index >= 0) candidates.splice(index, 1);
          }
          continue;
        }
        this.promote(selection, map as ProbableWaffleMapEnum, newTicket.mode);
        return;
      }
    }
  }

  private async isCurrent(ticket: Ticket): Promise<boolean> {
    if (!ticket.party && ticket.allowInParty) return true;
    const { party } = await this.parties.snapshot(ticket.owner);
    if (!ticket.party) return !party;
    return (
      party?.id === ticket.party.id &&
      party.revision === ticket.party.revision &&
      party.leaderId === ticket.owner.id &&
      ticket.members.every(({ id }) => this.presence.getState(asSocialUserId(id)) !== "offline")
    );
  }

  private promote(
    selection: ReadonlyArray<{ ticket: Ticket; team: number }>,
    map: ProbableWaffleMapEnum,
    mode: MatchmakingTeamConfiguration
  ): void {
    const owner = selection[0]?.ticket.owner;
    if (!owner) return;
    const instance = new ProbableWaffleGameInstance({
      gameInstanceMetadataData: {
        name: "Matchmaking",
        createdBy: owner.id,
        type: ProbableWaffleGameInstanceType.Matchmaking,
        visibility: ProbableWaffleGameInstanceVisibility.Public,
        sessionState: GameSessionState.MovingPlayersToGame,
        startOptions: {},
        rndSeed: Math.floor(Math.random() * 1_000_000)
      },
      gameModeData: {
        map,
        terrainVisibility: ProbableWaffleTerrainVisibility.MapExplored,
        tieConditions: { maximumTimeLimitInMinutes: 60 },
        winConditions: { noEnemyPlayersLeft: true },
        loseConditions: { allBuildingsMustBeEliminated: true },
        mapTuning: { unitCap: 100 },
        difficultyModifiers: {},
        startingResources: "standard",
        gatherRateMultiplier: 1,
        dayNightMode: "default"
      },
      gameStateData: {} as ProbableWaffleGameStateData
    });

    let playerNumber = 0;
    const assignedToTeam = new Map<number, number>();
    const userIds: string[] = [];
    for (const { ticket, team } of selection) {
      for (const member of ticket.members) {
        const teamIndex = assignedToTeam.get(team) ?? 0;
        assignedToTeam.set(team, teamIndex + 1);
        const slot = mode === MatchmakingTeamConfiguration.FreeForAll ? playerNumber : teamIndex * 2 + team - 1;
        playerNumber += 1;
        instance.addPlayer(
          instance.initPlayer({
            userId: member.id,
            playerDefinition: {
              player: createPlayerLobbyDefinition(slot + 1, slot),
              factionType: member.faction ?? getRandomFactionType(),
              playerType: ProbableWafflePlayerType.Human,
              team: mode === MatchmakingTeamConfiguration.FreeForAll ? slot + 1 : team
            }
          })
        );
        userIds.push(member.id);
      }
    }
    const game = instance.gameInstanceMetadata.data.gameInstanceId;
    if (!game) throw new Error("Matchmaking instance has no ID");
    this.gameInstanceService.addGameInstance(instance, owner);
    for (const { ticket } of selection) this.remove(ticket);
    for (const id of userIds) {
      this.found.set(id, { game, expiresAt: Date.now() + 15 * 60_000 });
      this.presence.setActivity(asSocialUserId(id), "in_game");
    }
    this.gameInstanceGateway.emitGameFound({ userIds, gameInstanceId: game });
    this.roomServerService.roomEvent("game_instance_metadata", instance, owner);
    void this.gameSessionService
      .createSession({
        gameInstanceId: game,
        gameType: "Matchmaking",
        mapId: map,
        createdByUserId: owner.id,
        humanPlayerCount: userIds.length
      })
      .catch(() => undefined);
  }

  private remove(ticket: Ticket): void {
    this.tickets.delete(ticket);
    for (const { id } of ticket.members) {
      this.queued.delete(id);
      this.presence.setActivity(asSocialUserId(id), null);
    }
  }

  private removeProposal(proposal: PendingPartyQueue): void {
    this.proposals.delete(proposal);
    for (const { id } of proposal.ticket.members) {
      if (this.pendingByUser.get(id) === proposal) this.pendingByUser.delete(id);
    }
  }

  private notifyMembers(members: ReadonlyArray<{ id: string }>): void {
    this.gameInstanceGateway.emitMatchmakingStatusChanged(members.map(({ id }) => id));
  }

  private teamSize(mode: MatchmakingTeamConfiguration): number | undefined {
    switch (mode) {
      case MatchmakingTeamConfiguration.TwoVsTwo:
        return 2;
      case MatchmakingTeamConfiguration.ThreeVsThree:
        return 3;
      case MatchmakingTeamConfiguration.FourVsFour:
        return 4;
      default:
        return undefined;
    }
  }

  private serial<T>(operation: () => T | Promise<T>): Promise<T> {
    const result = this.tail.then(operation);
    this.tail = result.catch(() => undefined);
    return result;
  }
}
