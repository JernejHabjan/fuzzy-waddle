import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy
} from "@nestjs/common";
import { type AuthUser } from "@supabase/supabase-js";
import { AppUserRole, GameKey, GameKeys, UserAccountStatus } from "@fuzzy-waddle/platform-database-schema";
import { Subject } from "rxjs";
import type { BanUserDto, ModerationAccess } from "../../user-moderation";
import type { CurrentUserProfileDto } from "../../current-user-profile";
import { SupabaseProviderService } from "@fuzzy-waddle/platform-database-schema/server/supabase-provider/supabase-provider.service";
import { type UserProfilesServiceInterface } from "./user-profiles.service.interface";

@Injectable()
export class UserProfilesService implements UserProfilesServiceInterface, OnModuleDestroy {
  private readonly logger = new Logger(UserProfilesService.name);
  private readonly expiryTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly moderationUpdates = new Subject<ModerationAccess & { userId: string; affectedUserIds: string[] }>();
  readonly moderationChanges = this.moderationUpdates.asObservable();

  constructor(private readonly supabaseProviderService: SupabaseProviderService) {}

  onModuleDestroy(): void {
    for (const timer of this.expiryTimers.values()) clearTimeout(timer);
    this.expiryTimers.clear();
    this.moderationUpdates.complete();
  }

  async getCurrentUserProfile(user: AuthUser): Promise<CurrentUserProfileDto> {
    const profile = await this.getUserProfile(user, user.id);
    if (!profile) {
      throw new ForbiddenException("Profile not found");
    }

    return profile;
  }

  async getUserProfile(user: AuthUser, targetUserId: string): Promise<CurrentUserProfileDto | null> {
    const { data, error } = await this.supabaseProviderService.supabaseClient
      .from("user_profiles")
      .select(
        "email, display_name, username, avatar_url, bio, locale, timezone, website_url, app_role, account_status, banned_until, moderation_note, created_at, updated_at"
      )
      .eq("id", targetUserId)
      .maybeSingle();

    if (error) {
      console.error(error);
      throw error;
    }

    const profile = data;
    if (!profile) {
      return null;
    }

    const isViewerSelf = user.id === targetUserId;
    const bannedUntil = profile.banned_until ?? null;
    const isBanned = this.isBanned(profile.account_status, bannedUntil);
    if (!isViewerSelf && isBanned) return null;
    const accountStatus = isBanned ? profile.account_status : UserAccountStatus.Active;
    const playSummary = await this.getPlaySummary(targetUserId);

    return {
      id: targetUserId,
      email: isViewerSelf ? (profile.email ?? user.email ?? null) : null,
      displayName: profile.display_name ?? (isViewerSelf ? user.email?.split("@")[0] : undefined) ?? "Unknown",
      username: profile?.username ?? null,
      avatarUrl: profile?.avatar_url ?? null,
      bio: profile?.bio ?? null,
      locale: profile?.locale ?? null,
      timezone: profile?.timezone ?? null,
      websiteUrl: profile?.website_url ?? null,
      role: profile?.app_role ?? AppUserRole.User,
      accountStatus,
      bannedUntil: isBanned && accountStatus !== UserAccountStatus.Disabled ? bannedUntil : null,
      moderationNote: isViewerSelf && isBanned ? (profile.moderation_note ?? null) : null,
      isBanned,
      createdAt: profile?.created_at ?? (isViewerSelf ? user.created_at : null) ?? null,
      updatedAt: profile?.updated_at ?? null,
      playSummary
    };
  }

  async ensureOnlineAccess(userId: string): Promise<void> {
    const profile = await this.getProfileAccessState(userId);

    if (profile.accountStatus === UserAccountStatus.Disabled) {
      throw new ForbiddenException("User is banned");
    }

    if (profile.bannedUntil != null && new Date(profile.bannedUntil).getTime() > Date.now()) {
      throw new ForbiddenException("User is temporarily banned");
    }
  }

  async ensureModerator(userId: string): Promise<typeof AppUserRole.Moderator | typeof AppUserRole.Admin> {
    const profile = await this.getProfileAccessState(userId);

    if (profile.accountStatus === UserAccountStatus.Disabled) {
      throw new ForbiddenException("User is disabled");
    }

    if (profile.appRole === AppUserRole.Moderator || profile.appRole === AppUserRole.Admin) {
      return profile.appRole;
    }

    throw new ForbiddenException("Moderator access required");
  }

  async getModerationAccess(userId: string): Promise<ModerationAccess> {
    const { accountStatus, bannedUntil } = await this.getProfileAccessState(userId);
    const isBanned = this.isBanned(accountStatus, bannedUntil);
    return { isBanned, bannedUntil: isBanned && accountStatus !== UserAccountStatus.Disabled ? bannedUntil : null };
  }

  private isBanned(accountStatus: UserAccountStatus, bannedUntil: string | null): boolean {
    return (
      accountStatus === UserAccountStatus.Disabled || (bannedUntil != null && Date.parse(bannedUntil) > Date.now())
    );
  }

  async banUser(targetUserId: string, actorUserId: string, body: BanUserDto, online: string[] = []): Promise<void> {
    await this.ensureModerator(actorUserId);
    if (targetUserId === actorUserId) {
      throw new BadRequestException("You cannot ban yourself");
    }
    const bannedUntil = body.bannedUntil ?? null;
    if (bannedUntil && !(new Date(bannedUntil).getTime() > Date.now())) {
      throw new BadRequestException("The ban end time must be in the future");
    }
    await this.applyModeration(
      targetUserId,
      { isBanned: true, bannedUntil },
      online,
      body.moderationNote?.trim() || "Banned by moderator"
    );
  }

  async unbanUser(targetUserId: string, actorUserId: string, online: string[] = []): Promise<void> {
    await this.ensureModerator(actorUserId);
    if (targetUserId === actorUserId) {
      throw new BadRequestException("You cannot unban yourself");
    }
    await this.applyModeration(targetUserId, { isBanned: false, bannedUntil: null }, online);
  }

  private async applyModeration(
    userId: string,
    access: ModerationAccess,
    online: string[],
    note?: string
  ): Promise<void> {
    const { data: affectedUserIds, error } = await this.supabaseProviderService.supabaseClient.rpc(
      "set_user_moderation",
      {
        p_user: userId,
        p_ban: access.isBanned,
        p_online: online,
        p_until: access.bannedUntil ?? undefined,
        p_note: note
      }
    );

    if (error) {
      if (error.message === "moderated_user_not_found") throw new NotFoundException("User not found");
      throw error;
    }
    const affected = affectedUserIds ?? [];
    this.moderationUpdates.next({ ...access, userId, affectedUserIds: affected });
    clearTimeout(this.expiryTimers.get(userId));
    this.expiryTimers.delete(userId);
    if (access.bannedUntil) this.scheduleExpiry(userId, Date.parse(access.bannedUntil), affected);
  }

  private scheduleExpiry(userId: string, end: number, affectedUserIds: string[]): void {
    const delay = Math.min(Math.max(0, end - Date.now()), 2_147_483_647);
    const timer = setTimeout(() => {
      if (end > Date.now()) {
        this.scheduleExpiry(userId, end, affectedUserIds);
        return;
      }
      void this.getModerationAccess(userId)
        .then((access) => {
          if (this.expiryTimers.get(userId) !== timer) return;
          this.expiryTimers.delete(userId);
          if (!access.isBanned) this.moderationUpdates.next({ ...access, userId, affectedUserIds });
        })
        .catch(() => {
          if (this.expiryTimers.get(userId) !== timer) return;
          this.expiryTimers.delete(userId);
          this.logger.warn("Could not publish moderation expiry");
        });
    }, delay);
    timer.unref();
    this.expiryTimers.set(userId, timer);
  }

  private async getProfileAccessState(userId: string): Promise<{
    accountStatus: UserAccountStatus;
    appRole: AppUserRole;
    bannedUntil: string | null;
  }> {
    const { data, error } = await this.supabaseProviderService.supabaseClient
      .from("user_profiles")
      .select("account_status, app_role, banned_until")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      console.error(error);
      throw error;
    }

    return {
      accountStatus: data?.account_status ?? UserAccountStatus.Active,
      appRole: data?.app_role ?? AppUserRole.User,
      bannedUntil: data?.banned_until ?? null
    };
  }

  private async getPlaySummary(userId: string): Promise<CurrentUserProfileDto["playSummary"]> {
    const [participantsResult, scoresResult, achievementsResult] = await Promise.all([
      this.supabaseProviderService.supabaseClient
        .from("game_session_participants")
        .select("result_status, game_sessions!inner(game_key, started_at, completed_at, ended_at, session_status)")
        .eq("user_id", userId),
      this.supabaseProviderService.supabaseClient
        .from("game_score_records")
        .select("game_key, score_value, submitted_at")
        .eq("user_id", userId),
      this.supabaseProviderService.supabaseClient
        .from("user_achievement_unlocks")
        .select("achievement_definitions!inner(game_key)")
        .eq("user_id", userId)
    ]);

    if (participantsResult.error) {
      console.error(participantsResult.error);
      throw participantsResult.error;
    }

    if (scoresResult.error) {
      console.error(scoresResult.error);
      throw scoresResult.error;
    }

    if (achievementsResult.error) {
      console.error(achievementsResult.error);
      throw achievementsResult.error;
    }

    const knownGames = new Set<GameKey>(GameKeys);
    const gameStats = new Map<
      GameKey,
      {
        gameKey: GameKey;
        sessionsPlayed: number;
        completedSessions: number;
        wins: number;
        scoreSubmissions: number;
        bestScore: number | null;
        achievementsUnlocked: number;
        lastPlayedAt: string | null;
      }
    >();

    const ensureStat = (gameKey: GameKey) => {
      let stat = gameStats.get(gameKey);
      if (!stat) {
        stat = {
          gameKey,
          sessionsPlayed: 0,
          completedSessions: 0,
          wins: 0,
          scoreSubmissions: 0,
          bestScore: null,
          achievementsUnlocked: 0,
          lastPlayedAt: null
        };
        gameStats.set(gameKey, stat);
      }

      return stat;
    };

    for (const participant of participantsResult.data ?? []) {
      const session = Array.isArray(participant.game_sessions)
        ? participant.game_sessions[0]
        : participant.game_sessions;
      const gameKey = session?.game_key;
      if (!gameKey || !knownGames.has(gameKey)) {
        continue;
      }

      const stat = ensureStat(gameKey);
      stat.sessionsPlayed += 1;

      if (session.session_status === "completed") {
        stat.completedSessions += 1;
      }

      if (participant.result_status === "win") {
        stat.wins += 1;
      }

      const playedAt = session.completed_at ?? session.ended_at ?? session.started_at;
      if (playedAt && (!stat.lastPlayedAt || new Date(playedAt).getTime() > new Date(stat.lastPlayedAt).getTime())) {
        stat.lastPlayedAt = playedAt;
      }
    }

    for (const score of scoresResult.data ?? []) {
      const gameKey = score.game_key as GameKey;
      if (!gameKey || !knownGames.has(gameKey)) {
        continue;
      }

      const stat = ensureStat(gameKey);
      stat.scoreSubmissions += 1;
      if (score.score_value != null) {
        stat.bestScore = stat.bestScore == null ? score.score_value : Math.max(stat.bestScore, score.score_value);
      }
      if (
        score.submitted_at &&
        (!stat.lastPlayedAt || new Date(score.submitted_at).getTime() > new Date(stat.lastPlayedAt).getTime())
      ) {
        stat.lastPlayedAt = score.submitted_at;
      }
    }

    for (const unlock of achievementsResult.data ?? []) {
      const definition = Array.isArray(unlock.achievement_definitions)
        ? unlock.achievement_definitions[0]
        : unlock.achievement_definitions;
      const gameKey = definition?.game_key;
      if (!gameKey || !knownGames.has(gameKey)) {
        continue;
      }

      ensureStat(gameKey).achievementsUnlocked += 1;
    }

    const stats = Array.from(gameStats.values()).sort((left, right) => {
      if (right.sessionsPlayed !== left.sessionsPlayed) {
        return right.sessionsPlayed - left.sessionsPlayed;
      }

      if (right.scoreSubmissions !== left.scoreSubmissions) {
        return right.scoreSubmissions - left.scoreSubmissions;
      }

      return (new Date(right.lastPlayedAt ?? 0).getTime() || 0) - (new Date(left.lastPlayedAt ?? 0).getTime() || 0);
    });

    return {
      totalSessions: stats.reduce((sum, stat) => sum + stat.sessionsPlayed, 0),
      completedSessions: stats.reduce((sum, stat) => sum + stat.completedSessions, 0),
      wins: stats.reduce((sum, stat) => sum + stat.wins, 0),
      scoreSubmissions: stats.reduce((sum, stat) => sum + stat.scoreSubmissions, 0),
      achievementsUnlocked: stats.reduce((sum, stat) => sum + stat.achievementsUnlocked, 0),
      preferredGame: stats[0]?.gameKey ?? null,
      lastPlayedAt:
        stats
          .map((stat) => stat.lastPlayedAt)
          .filter((value): value is string => value != null)
          .sort((left, right) => new Date(right).getTime() - new Date(left).getTime())[0] ?? null,
      gameStats: stats
    };
  }
}
