import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit
} from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import type { AuthUser } from "@supabase/supabase-js";
import { Subject, Subscription } from "rxjs";
import type { Json } from "@fuzzy-waddle/platform-database-schema";
import { SupabaseProviderService } from "@fuzzy-waddle/platform-database-schema/server/supabase-provider/supabase-provider.service";
import { type PartyCommand, type PartySnapshot } from "../../social/party";
import { asSocialUserId, type SocialUserId } from "../../social/social-identifiers";
import { UserProfilesService } from "../user-profiles/user-profiles.service";
import { PresenceService } from "./presence.service";
import { SocialService } from "./social.service";
import type { PartyServiceInterface } from "./party.service.interface";

type PartyUpdate = { snapshot: PartySnapshot; affected: string[]; partyId: string | null };

/** Coordinates durable party commands with authenticated presence and private invalidations. */
@Injectable()
export class PartyService implements PartyServiceInterface, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PartyService.name);
  private readonly subscriptions = new Subscription();
  private readonly updates = new Subject<readonly SocialUserId[]>();
  readonly changes = this.updates.asObservable();

  constructor(
    private readonly supabase: SupabaseProviderService,
    private readonly presence: PresenceService,
    private readonly social: SocialService,
    private readonly profiles: UserProfilesService
  ) {}

  onModuleInit(): void {
    this.subscriptions.add(this.presence.changes.subscribe(({ userId }) => this.reconcile(userId)));
    this.subscriptions.add(
      this.social.relationshipChanges.subscribe((userIds) => {
        for (const id of userIds) this.reconcile(id);
      })
    );
    this.subscriptions.add(
      this.profiles.moderationChanges.subscribe(({ affectedUserIds }) => this.notify(affectedUserIds))
    );
  }

  onModuleDestroy(): void {
    this.subscriptions.unsubscribe();
    this.updates.complete();
  }

  async snapshot(user: Pick<AuthUser, "id">): Promise<PartySnapshot> {
    return (await this.apply(user.id, "snapshot")).snapshot;
  }

  async command(user: AuthUser, command: PartyCommand): Promise<PartySnapshot> {
    if (command.action === "invite" && command.targetUserId) {
      if (this.presence.getState(command.targetUserId) === "in_game") {
        throw new ConflictException("That player is currently in an active game.");
      }
    }
    const update = await this.apply(user.id, command.action, command);
    this.notify(update.affected);
    return update.snapshot;
  }

  /** Reaps abandoned parties and expires invitations even when no relevant socket reconnects. */
  @Cron(CronExpression.EVERY_MINUTE)
  async maintain(): Promise<void> {
    const { error } = await this.supabase.supabaseClient.rpc("social_party_maintain", {
      p_online: [...this.presence.onlineUserIds()]
    });
    if (error) this.logger.warn("Party maintenance failed");
  }

  private reconcile(userId: SocialUserId): void {
    void this.apply(userId, "reconcile")
      .then((update) => this.notify(update.affected))
      .catch(() => {
        this.logger.warn("Could not reconcile party membership");
      });
  }

  private notify(affectedUserIds: readonly string[]): void {
    const users = affectedUserIds.map(asSocialUserId);
    if (users.length > 0) this.updates.next(users);
  }

  private async apply(actor: string, action: string, command?: PartyCommand): Promise<PartyUpdate> {
    const { data, error } = await this.supabase.supabaseClient.rpc("social_party_command", {
      p_actor: actor,
      p_action: action,
      p_online: [...this.presence.onlineUserIds()],
      p_target: command?.targetUserId,
      p_invite: command?.invitationId,
      p_revision: command?.revision
    });
    if (error) {
      switch (error.message) {
        case "party_leader_required":
          throw new ForbiddenException("Only the current party leader can do that");
        case "party_revision_conflict":
          throw new ConflictException("The party has changed. Refresh and retry.");
        case "party_full":
          throw new ConflictException("The party is full");
        case "party_already_joined":
          throw new ConflictException("Leave your current party before joining another one");
        case "party_invitation_rate_limited":
          throw new HttpException("Too many invitations", HttpStatus.TOO_MANY_REQUESTS);
        case "party_invitation_unavailable":
        case "party_member_unavailable":
        case "party_action_invalid":
        case "social_user_unavailable":
          throw new BadRequestException("This party action is unavailable");
        default:
          throw new InternalServerErrorException("Party service is unavailable");
      }
    }
    return this.decode(data);
  }

  private decode(value: Json | null): PartyUpdate {
    if (
      !value ||
      Array.isArray(value) ||
      typeof value !== "object" ||
      !value.snapshot ||
      !Array.isArray(value.affected) ||
      !value.affected.every((id) => typeof id === "string")
    ) {
      throw new InternalServerErrorException("Invalid party response");
    }
    // The service-role RPC builds this projection from fixed columns.
    return value as unknown as PartyUpdate;
  }
}
