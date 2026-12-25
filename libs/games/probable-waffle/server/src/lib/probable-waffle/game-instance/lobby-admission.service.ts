import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit
} from "@nestjs/common";
import { Subscription } from "rxjs";
import { Cron, CronExpression } from "@nestjs/schedule";
import type { AuthUser } from "@supabase/supabase-js";
import { FriendRelationshipStatus } from "@fuzzy-waddle/platform-database-schema";
import type { GameInstanceId } from "@fuzzy-waddle/platform-game-sessions";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import { asSocialUserId } from "@fuzzy-waddle/platform-identity";
import { PartyService } from "@fuzzy-waddle/platform-identity/server/social/party.service";
import { PresenceService } from "@fuzzy-waddle/platform-identity/server/social/presence.service";
import { SocialService } from "@fuzzy-waddle/platform-identity/server/social/social.service";
import {
  type LobbyAdmissionInvitation,
  type ProbableWaffleGameInstance,
  ProbableWaffleGameInstanceType,
  ProbableWaffleListeners,
  ProbableWafflePlayerType,
  type ProbableWafflePlayerDataChangeEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import { RoomServerService } from "../game-room/room-server.service";
import { GameInstanceGateway } from "./game-instance.gateway";
import { GameInstanceHolderService } from "./game-instance-holder.service";
import { LobbyReservations, type LobbyReservation } from "./lobby-reservations";
import type { LobbyAdmissionServiceInterface } from "./lobby-admission.service.interface";

@Injectable()
export class LobbyAdmissionService implements LobbyAdmissionServiceInterface, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LobbyAdmissionService.name);
  private readonly listeners = new Subscription();
  constructor(
    private readonly reservations: LobbyReservations,
    private readonly games: GameInstanceHolderService,
    private readonly parties: PartyService,
    private readonly social: SocialService,
    private readonly gateway: GameInstanceGateway,
    private readonly roomServer: RoomServerService,
    private readonly presence: PresenceService
  ) {}

  onModuleInit(): void {
    this.listeners.add(
      this.parties.changes.subscribe((users) => {
        for (const id of users) {
          const grants = this.reservations.forUser(id);
          for (const grant of grants)
            void this.authorized({ id }, grant)
              .then((valid) => {
                if (!valid) this.reservations.release(grant.id);
              })
              .catch(() => this.logger.warn("Could not revalidate a lobby invitation"));
        }
      })
    );
  }

  onModuleDestroy(): void {
    this.listeners.unsubscribe();
  }

  async invite(actor: AuthUser, gameId: GameInstanceId, friendId?: string): Promise<void> {
    let targets: readonly string[];
    let partyRevision: LobbyReservation["party"];
    if (friendId) {
      if (!(await this.isFriend(actor, friendId))) throw new ForbiddenException("Lobby invite unavailable");
      targets = [friendId];
    } else {
      const { party } = await this.parties.snapshot(actor);
      if (!party || party.leaderId !== actor.id) throw new ForbiddenException("Only a party leader can bring a party");
      targets = party.members.filter(({ id }) => id !== actor.id).map(({ id }) => id);
      partyRevision = { id: party.id, revision: party.revision };
    }
    const game = this.openLobby(gameId);
    if (!game?.isHost(actor.id)) throw new ForbiddenException("Lobby invite unavailable");
    if (targets.some((id) => this.isInActiveGameAsPlayer(id, game))) {
      throw new ConflictException(
        friendId ? "That player is currently in an active game." : "A party member is currently in an active game."
      );
    }
    const grants = this.reservations.reserve(game, gameId, actor.id, targets, partyRevision);
    for (const grant of grants) this.gateway.emitLobbyInvite(asSocialUserId(grant.userId));
  }

  async list(actor: AuthUser): Promise<LobbyAdmissionInvitation[]> {
    const grants = this.reservations.forUser(actor.id);
    if (!grants.length) return [];
    const validity = await Promise.all(grants.map((grant) => this.authorized(actor, grant)));
    const invitations: LobbyAdmissionInvitation[] = [];
    for (const [index, grant] of grants.entries()) {
      if (validity[index] && this.reservations.find(grant.id)) {
        const { id, gameInstanceId, lobbyName, expiresAt } = grant;
        invitations.push({ id, gameInstanceId, lobbyName, expiresAt });
      } else {
        this.reservations.release(grant.id);
      }
    }
    return invitations;
  }

  async accept(actor: AuthUser, id: string): Promise<GameInstanceId> {
    const grant = this.reservations.find(id);
    if (!grant || grant.userId !== actor.id || !(await this.authorized(actor, grant)) || !this.reservations.find(id)) {
      throw new ForbiddenException("Lobby invite unavailable");
    }
    const game = this.openLobby(grant.gameInstanceId);
    if (!game?.isHost(grant.inviterId)) throw new ForbiddenException("Lobby invite unavailable");
    if (!game.isPlayer(actor.id)) {
      if (
        game.isSpectator(actor.id) ||
        this.games.openGameInstances.some((instance) => {
          const state = instance.gameInstanceMetadata.data.sessionState;
          return (
            instance !== game &&
            state !== GameSessionState.Stopped &&
            state !== GameSessionState.ToScoreScreen &&
            instance.isPlayer(actor.id)
          );
        })
      ) {
        throw new ConflictException("Leave the current room before accepting the invite");
      }
      const seat = game.getPlayerByNumber(grant.playerNumber);
      if (seat?.playerController.data.playerDefinition?.playerType !== ProbableWafflePlayerType.NetworkOpen) {
        this.reservations.release(id);
        throw new ConflictException("Reserved lobby seat is unavailable");
      }
      const playerName =
        (typeof actor.user_metadata?.["full_name"] === "string" && actor.user_metadata["full_name"].trim()) ||
        (typeof actor.user_metadata?.["display_name"] === "string" && actor.user_metadata["display_name"].trim()) ||
        undefined;
      const payload = {
        gameInstanceId: grant.gameInstanceId,
        emitterUserId: actor.id,
        property: "joinedFromNetwork",
        data: { playerNumber: grant.playerNumber, playerControllerData: { userId: actor.id }, playerName }
      } satisfies ProbableWafflePlayerDataChangeEvent;
      ProbableWaffleListeners.playerChanged(game, payload);
      this.presence.setActivity(asSocialUserId(actor.id), "in_lobby");
      this.gateway.emitLobbyMemberJoined(grant.gameInstanceId, payload);
      this.roomServer.roomEvent("player.joined", game, actor);
    }
    this.reservations.release(id);
    return grant.gameInstanceId;
  }

  decline(actor: AuthUser, id: string): void {
    const grant = this.reservations.find(id);
    if (grant?.userId === actor.id) this.reservations.release(id);
  }

  @Cron(CronExpression.EVERY_MINUTE)
  clean(): void {
    this.reservations.clean((grant) => !this.openLobby(grant.gameInstanceId));
  }

  private isInActiveGameAsPlayer(userId: string, excludeGame?: ProbableWaffleGameInstance): boolean {
    if (this.presence.getState(asSocialUserId(userId)) === "in_game") return true;
    return this.games.openGameInstances.some((instance) => {
      if (instance === excludeGame) return false;
      const state = instance.gameInstanceMetadata.data.sessionState;
      return (
        state !== GameSessionState.NotStarted &&
        state !== GameSessionState.Stopped &&
        state !== GameSessionState.ToScoreScreen &&
        instance.isPlayer(userId)
      );
    });
  }

  private async authorized(actor: Pick<AuthUser, "id">, grant: LobbyReservation): Promise<boolean> {
    if (!this.openLobby(grant.gameInstanceId)?.isHost(grant.inviterId)) return false;
    if (!grant.party) return this.isFriend(actor, grant.inviterId);
    const { party } = await this.parties.snapshot(actor);
    return (
      party?.id === grant.party.id && party.revision === grant.party.revision && party.leaderId === grant.inviterId
    );
  }

  private async isFriend(actor: Pick<AuthUser, "id">, id: string): Promise<boolean> {
    const { relationships } = await this.social.getSnapshot(actor);
    return relationships.some(({ status, user }) => status === FriendRelationshipStatus.Accepted && user.id === id);
  }

  private openLobby(id: GameInstanceId): ProbableWaffleGameInstance | undefined {
    const game = this.games.findGameInstance(id);
    const metadata = game?.gameInstanceMetadata.data;
    return metadata?.type === ProbableWaffleGameInstanceType.SelfHosted &&
      (metadata.sessionState ?? GameSessionState.NotStarted) === GameSessionState.NotStarted
      ? game
      : undefined;
  }
}
