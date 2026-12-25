import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from "@angular/core";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { type PartyCommand, type PublicSocialProfile } from "@fuzzy-waddle/platform-identity";
import { ProbableWaffleGameInstanceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { GameInstanceClientService } from "../communicators/game-instance-client.service";
import { PartyClientService } from "./party-client.service";

@Component({
  selector: "probable-waffle-party-controls",
  templateUrl: "./party-controls.component.html",
  styleUrl: "./party-controls.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PartyControlsComponent {
  readonly friends = input<readonly PublicSocialProfile[]>([]);
  private readonly game = inject(GameInstanceClientService);
  protected readonly partyClient = inject(PartyClientService);
  protected readonly auth = inject(AuthService);
  protected readonly busy = signal(false);
  protected readonly message = signal("");
  protected readonly party = computed(() => this.partyClient.state()?.party);
  protected readonly leader = computed(() => !!this.party() && this.party()?.leaderId === this.auth.userId);
  protected readonly partyMemberIds = computed(() => new Set(this.party()?.members.map((m) => m.id) ?? []));
  protected readonly invitableFriends = computed(() => {
    const memberIds = this.partyMemberIds();
    return this.friends().filter((friend) => !memberIds.has(friend.id) || !!this.hostLobbyId);
  });

  constructor() {
    effect(() => {
      const queue = this.partyClient.queue();
      if (queue.state !== "matched" || this.game.currentGameInstanceId) return;
      if (!this.partyClient.claimMatch(queue.gameInstanceId)) return;
      void this.game
        .joinGameInstanceAsPlayerForMatchmaking(queue.gameInstanceId)
        .then(() => this.game.navigateToLobbyOrDirectlyToGame())
        .catch(() => {
          this.partyClient.releaseMatch(queue.gameInstanceId);
          this.message.set("Could not join your party's match.");
        });
    });
  }

  protected get hostLobbyId(): string | undefined {
    const game = this.game.gameInstance;
    if (
      game?.gameInstanceMetadata.data.type !== ProbableWaffleGameInstanceType.SelfHosted ||
      !this.auth.userId ||
      !game.isHost(this.auth.userId)
    )
      return;
    return this.game.currentGameInstanceId ?? undefined;
  }

  protected command(command: PartyCommand): void {
    void this.perform(() => this.partyClient.command(command));
  }

  protected inviteLobby(friendId?: string): void {
    const id = this.hostLobbyId;
    if (id) void this.perform(() => this.partyClient.inviteLobby(id, friendId), "Lobby invitation sent.");
  }

  protected acceptLobby(id: string): void {
    void this.perform(async () => {
      if (this.game.currentGameInstanceId) throw new Error("Leave your current room before joining the lobby.");
      const game = await this.partyClient.acceptLobby(id);
      await this.game.joinGameInstanceAsPlayer(game);
      await this.game.navigateToLobbyOrDirectlyToGame();
    });
  }

  protected declineLobby(id: string): void {
    void this.perform(() => this.partyClient.declineLobby(id));
  }

  private async perform(action: () => Promise<void>, success = ""): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set("");
    try {
      await action();
      this.message.set(success);
    } catch (error) {
      this.message.set(error instanceof Error ? error.message : "The party action was unavailable.");
    } finally {
      this.busy.set(false);
    }
  }
}
