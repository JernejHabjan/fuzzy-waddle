import { DestroyRef, Injectable, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { distinctUntilChanged, firstValueFrom, interval, map, startWith, Subscription } from "rxjs";
import { environment } from "@fuzzy-waddle/environments/environment";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { AuthenticatedSocketService } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service";
import {
  FriendshipDirection,
  PartyChangedEvent,
  type PartyCommand,
  type PartySnapshot,
  type PublicSocialProfile,
  type SocialSnapshot
} from "@fuzzy-waddle/platform-identity";
import type { GameInstanceId } from "@fuzzy-waddle/platform-game-sessions";
import {
  LobbyAdmissionInvitationEvent,
  MatchmakingStatusChangedEvent,
  ProbableWaffleGameInstanceEvent,
  type LobbyAdmissionInvitation,
  type MatchmakingSearchStatus
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { PartyClientServiceInterface } from "./party-client.service.interface";

/** Synchronizes parties and room grants to the current account and recovers a matched ticket after reconnect. */
@Injectable({ providedIn: "root" })
export class PartyClientService implements PartyClientServiceInterface {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly sockets = inject(AuthenticatedSocketService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly partyUrl = environment.api + "api/social/party";
  private readonly socialUrl = environment.api + "api/social";
  private readonly lobbyUrl = environment.api + "api/probable-waffle/lobby-invitations";
  private readonly matchmakingUrl = environment.api + "api/probable-waffle/matchmaking";
  private readonly queueUrl = this.matchmakingUrl + "/status";
  private readonly current = signal<PartySnapshot | null>(null);
  private readonly invitations = signal<readonly LobbyAdmissionInvitation[]>([]);
  private readonly search = signal<MatchmakingSearchStatus>({ state: "idle" });
  readonly state = this.current.asReadonly();
  readonly lobbyInvites = this.invitations.asReadonly();
  readonly queue = this.search.asReadonly();
  private listeners = new Subscription();
  private owner: string | null = null;
  private refreshGeneration = 0;
  private matchClaim?: GameInstanceId;
  private socketRetryTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.auth.sessionChanges
      .pipe(
        startWith(this.auth.session),
        map((session) => session?.user.id ?? null),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((userId) => void this.connect(userId));
    this.destroyRef.onDestroy(() => {
      this.owner = null;
      clearTimeout(this.socketRetryTimer);
      this.listeners.unsubscribe();
    });
  }

  /** The global Friends panel and matchmaking screen can both observe the same assignment. */
  claimMatch(id: GameInstanceId): boolean {
    if (this.matchClaim === id) return false;
    this.matchClaim = id;
    return true;
  }

  releaseMatch(id: GameInstanceId): void {
    if (this.matchClaim === id) this.matchClaim = undefined;
  }

  async refresh(): Promise<void> {
    const owner = this.owner;
    if (!owner) return;
    const generation = ++this.refreshGeneration;
    try {
      const [party, invitations, queue] = await Promise.all([
        firstValueFrom(this.http.get<PartySnapshot>(this.partyUrl)),
        firstValueFrom(this.http.get<LobbyAdmissionInvitation[]>(this.lobbyUrl)),
        firstValueFrom(this.http.get<MatchmakingSearchStatus>(this.queueUrl))
      ]);
      if (this.owner !== owner || this.refreshGeneration !== generation) return;
      this.current.set(party);
      this.invitations.set(invitations);
      this.search.set(queue);
    } catch (error) {
      if (
        this.owner === owner &&
        this.refreshGeneration === generation &&
        error instanceof HttpErrorResponse &&
        error.status === 403
      )
        this.clearOnlineState();
      // The next reconnect or scheduled refresh recovers the viewer's state.
    }
  }

  async command(command: PartyCommand): Promise<void> {
    const owner = this.owner;
    const result = await firstValueFrom(this.http.post<PartySnapshot>(this.partyUrl, command));
    if (owner && this.owner === owner) this.current.set(result);
    await this.refresh();
  }

  async listFriends(): Promise<readonly PublicSocialProfile[]> {
    if (!this.owner) return [];
    const snapshot = await firstValueFrom(this.http.get<SocialSnapshot>(this.socialUrl));
    return snapshot.relationships
      .filter((relationship) => relationship.direction === FriendshipDirection.Friend)
      .map((relationship) => relationship.user);
  }

  async inviteLobby(gameInstanceId: GameInstanceId, friendId?: string): Promise<void> {
    await firstValueFrom(this.http.post(this.lobbyUrl, { gameInstanceId, friendId }));
  }

  async acceptLobby(id: string): Promise<GameInstanceId> {
    const result = await firstValueFrom(
      this.http.post<{ gameInstanceId: GameInstanceId }>(this.lobbyUrl + "/" + id + "/accept", {})
    );
    await this.refresh();
    return result.gameInstanceId;
  }

  async declineLobby(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(this.lobbyUrl + "/" + id));
    await this.refresh();
  }

  async confirmMatchmaking(): Promise<void> {
    await firstValueFrom(this.http.post(this.matchmakingUrl + "/confirm", {}));
    await this.refresh();
  }

  async declineMatchmaking(): Promise<void> {
    await firstValueFrom(this.http.post(this.matchmakingUrl + "/decline", {}));
    await this.refresh();
  }

  private async connect(userId: string | null): Promise<void> {
    clearTimeout(this.socketRetryTimer);
    this.listeners.unsubscribe();
    this.listeners = new Subscription();
    this.owner = userId;
    this.matchClaim = undefined;
    this.clearOnlineState();
    if (!userId) return;

    void this.refresh();
    this.listeners.add(interval(10_000).subscribe(() => void this.refresh()));
    await this.attachSocket(userId);
  }

  private async attachSocket(userId: string): Promise<void> {
    const socket = await this.sockets.getSocket().catch(() => undefined);
    if (this.owner !== userId) return;
    if (!socket) {
      clearTimeout(this.socketRetryTimer);
      this.socketRetryTimer = setTimeout(() => void this.attachSocket(userId), 2_000);
      return;
    }
    for (const event of [
      "connect",
      PartyChangedEvent,
      LobbyAdmissionInvitationEvent,
      MatchmakingStatusChangedEvent,
      ProbableWaffleGameInstanceEvent.GameFound
    ]) {
      this.listeners.add(socket.fromEvent(event).subscribe(() => void this.refresh()));
    }
    this.listeners.add(socket.fromEvent("disconnect").subscribe(() => this.clearOnlineState()));
    // Sync immediately once the socket is live in case an event was missed before attachment.
    void this.refresh();
  }
  private clearOnlineState(): void {
    ++this.refreshGeneration;
    this.current.set(null);
    this.invitations.set([]);
    this.search.set({ state: "idle" });
  }
}
