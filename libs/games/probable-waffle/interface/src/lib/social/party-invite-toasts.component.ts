import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, signal } from "@angular/core";
import type { Party } from "@fuzzy-waddle/platform-identity";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { MatchmakingTeamConfiguration } from "@fuzzy-waddle/probable-waffle-protocol";
import { GameInstanceClientService } from "../communicators/game-instance-client.service";
import { PartyClientService } from "./party-client.service";

interface PartyNotice {
  readonly id: number;
  readonly text: string;
}

@Component({
  selector: "probable-waffle-party-invite-toasts",
  templateUrl: "./party-invite-toasts.component.html",
  styleUrl: "./party-invite-toasts.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PartyInviteToastsComponent {
  private readonly auth = inject(AuthService);
  private readonly game = inject(GameInstanceClientService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly partyClient = inject(PartyClientService);
  protected readonly busy = signal(false);
  protected readonly error = signal("");
  protected readonly notices = signal<readonly PartyNotice[]>([]);
  private nextNoticeId = 1;
  private initialized = false;
  private lastParty: Party | null = null;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();

  constructor() {
    effect(() => {
      const snapshot = this.partyClient.state();
      if (snapshot === null) {
        this.initialized = false;
        this.lastParty = null;
        this.clearNotices();
        return;
      }
      const party = snapshot.party ?? null;

      if (this.initialized) {
        this.emitPartyChanges(this.lastParty, party);
      }

      this.initialized = true;
      this.lastParty = party;
    });

    // Mounted globally in AppComponent so every party member joins matched games from any route.
    effect(() => {
      const queue = this.partyClient.queue();
      if (queue.state !== "matched" || this.game.currentGameInstanceId) return;
      if (!this.partyClient.claimMatch(queue.gameInstanceId)) return;
      void this.game
        .joinGameInstanceAsPlayerForMatchmaking(queue.gameInstanceId)
        .then(() => this.game.navigateToLobbyOrDirectlyToGame())
        .catch(() => {
          this.partyClient.releaseMatch(queue.gameInstanceId);
          this.error.set("Could not join your party's match.");
        });
    });

    this.destroyRef.onDestroy(() => {
      this.clearNotices();
    });
  }

  private clearNotices(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    this.notices.set([]);
  }

  protected modeLabel(mode: MatchmakingTeamConfiguration): string {
    return mode === MatchmakingTeamConfiguration.FreeForAll ? "Free For All" : mode;
  }

  protected dismissNotice(id: number): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    this.notices.update((list) => list.filter((notice) => notice.id !== id));
  }

  protected acceptParty(invitationId: string): void {
    void this.perform(() => this.partyClient.command({ action: "accept", invitationId }));
  }

  protected declineParty(invitationId: string): void {
    void this.perform(() => this.partyClient.command({ action: "decline", invitationId }));
  }

  protected acceptLobby(invitationId: string): void {
    void this.perform(async () => {
      if (this.game.currentGameInstanceId) {
        throw new Error("Leave your current room before joining the lobby.");
      }
      const gameId = await this.partyClient.acceptLobby(invitationId);
      await this.game.joinGameInstanceAsPlayer(gameId);
      await this.game.navigateToLobbyOrDirectlyToGame();
    });
  }

  protected declineLobby(invitationId: string): void {
    void this.perform(() => this.partyClient.declineLobby(invitationId));
  }

  protected confirmMatchmaking(): void {
    void this.perform(() => this.partyClient.confirmMatchmaking());
  }

  protected declineMatchmaking(): void {
    void this.perform(() => this.partyClient.declineMatchmaking());
  }

  private emitPartyChanges(previous: Party | null, current: Party | null): void {
    if (previous && !current) {
      this.pushNotice("Your party was disbanded or you are no longer in it.");
      return;
    }

    if (!previous || !current || previous.id !== current.id) return;

    const viewerId = this.auth.userId;
    const prevMembers = new Map(previous.members.map((member) => [member.id, member]));
    const currMembers = new Map(current.members.map((member) => [member.id, member]));

    for (const member of current.members) {
      if (member.id !== viewerId && !prevMembers.has(member.id)) {
        this.pushNotice(`${member.displayName} joined your party.`);
      }
    }

    for (const member of previous.members) {
      if (member.id !== viewerId && !currMembers.has(member.id)) {
        this.pushNotice(`${member.displayName} left the party.`);
      }
    }

    if (previous.leaderId !== current.leaderId && current.leaderId) {
      if (current.leaderId === viewerId) {
        this.pushNotice("You are now the party leader.");
      } else {
        const leader = currMembers.get(current.leaderId);
        if (leader) {
          this.pushNotice(`${leader.displayName} is now the party leader.`);
        }
      }
    }
  }

  private pushNotice(text: string): void {
    const id = this.nextNoticeId++;
    this.notices.update((list) => [...list, { id, text }]);
    this.timers.set(
      id,
      setTimeout(() => this.dismissNotice(id), 5_000)
    );
  }

  private async perform(action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set("");
    try {
      await action();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : "Could not respond to the invitation.");
    } finally {
      this.busy.set(false);
    }
  }
}
