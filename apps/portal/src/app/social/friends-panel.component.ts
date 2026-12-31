import { HttpClient } from "@angular/common/http";
import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from "@angular/forms";
import { Router } from "@angular/router";
import { firstValueFrom } from "rxjs";
import { environment } from "@fuzzy-waddle/environments/environment";
import type { LittleMuncherRoom } from "@fuzzy-waddle/little-muncher-protocol";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import { FriendshipDirection, type PublicSocialProfile } from "@fuzzy-waddle/platform-identity";
import {
  GameInstanceClientService,
  PartyClientService,
  PartyControlsComponent
} from "@fuzzy-waddle/probable-waffle-interface";
import type { ProbableWaffleRoom } from "@fuzzy-waddle/probable-waffle-protocol";
import { FriendsService } from "./friends.service";
import type { FriendCommand } from "./friends.service.interface";

interface SpectatableFriendActivity {
  readonly game: "little-muncher" | "aota";
  readonly gameInstanceId: string;
  readonly label: string;
}

@Component({
  selector: "fuzzy-waddle-friends-panel",
  imports: [ReactiveFormsModule, PartyControlsComponent],
  templateUrl: "./friends-panel.component.html",
  styleUrl: "./friends-panel.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FriendsPanelComponent {
  protected readonly friends = inject(FriendsService);
  private readonly partyClient = inject(PartyClientService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly gameInstanceClient = inject(GameInstanceClientService);

  protected readonly searchTerm = new FormControl("", {
    nonNullable: true,
    validators: [Validators.required, Validators.minLength(3), Validators.maxLength(80)]
  });
  protected readonly searchForm = new FormGroup({ query: this.searchTerm });
  protected readonly searching = signal(false);
  protected readonly changing = signal(false);
  protected readonly spectating = signal(false);
  protected readonly results = signal<PublicSocialProfile[]>([]);
  protected readonly status = signal("");
  protected readonly activities = signal<Readonly<Record<string, SpectatableFriendActivity>>>({});
  private activitiesGeneration = 0;
  protected readonly direction = FriendshipDirection;
  protected readonly relationships = computed(() => this.friends.snapshot()?.relationships ?? []);
  protected readonly resultRelationships = computed(
    () => new Map(this.relationships().map((relationship) => [relationship.user.id, relationship]))
  );
  protected readonly accepted = computed(() =>
    this.relationships()
      .filter(({ direction }) => direction === FriendshipDirection.Friend)
      .map(({ user }) => user)
  );
  protected readonly inGameFriendIds = computed(() => {
    const friendsPresence = this.friends.snapshot()?.friends ?? {};
    return new Set(
      Object.entries(friendsPresence)
        .filter(([, state]) => state === "in_game")
        .map(([id]) => id)
    );
  });
  protected readonly inboundCount = computed(
    () =>
      this.relationships().filter((relationship) => relationship.direction === FriendshipDirection.Inbound).length +
      (this.partyClient.state()?.invitations.length ?? 0) +
      this.partyClient.lobbyInvites().length
  );

  protected onToggle(event: Event): void {
    const details = event.currentTarget as HTMLDetailsElement | null;
    if (details?.open) {
      void this.refreshActivities();
    }
  }

  protected async spectate(activity: SpectatableFriendActivity): Promise<void> {
    if (this.spectating()) return;
    this.spectating.set(true);
    this.status.set("");
    try {
      if (activity.game === "little-muncher") {
        await this.router.navigate(["/little-muncher"], {
          queryParams: { spectate: activity.gameInstanceId }
        });
        return;
      }
      await this.gameInstanceClient.joinGameInstanceAsSpectator(activity.gameInstanceId);
      await this.gameInstanceClient.navigateToLobbyOrDirectlyToGame();
    } catch {
      this.status.set("Could not join that game as spectator.");
    } finally {
      this.spectating.set(false);
    }
  }

  private async refreshActivities(): Promise<void> {
    if (!this.friends.active()) return;
    const generation = ++this.activitiesGeneration;
    const next: Record<string, SpectatableFriendActivity> = {};
    const [lmRooms, aotaRooms] = await Promise.all([
      firstValueFrom(this.http.get<LittleMuncherRoom[]>(environment.api + "api/little-muncher/get-rooms")).catch(
        () => []
      ),
      firstValueFrom(
        this.http.get<ProbableWaffleRoom[]>(environment.api + "api/probable-waffle/spectator-rooms")
      ).catch(() => [])
    ]);
    if (generation !== this.activitiesGeneration) return;

    for (const room of lmRooms) {
      const ownerId = room.gameInstanceMetadataData.createdBy;
      const gameInstanceId = room.gameInstanceMetadataData.gameInstanceId;
      if (ownerId && gameInstanceId) {
        next[ownerId] = {
          game: "little-muncher",
          gameInstanceId,
          label: "Playing Little Muncher"
        };
      }
    }

    for (const room of aotaRooms) {
      const gameInstanceId = room.gameInstanceMetadataData.gameInstanceId;
      if (!gameInstanceId) continue;
      const inProgress = room.gameInstanceMetadataData.sessionState !== GameSessionState.NotStarted;
      const label = inProgress ? "Playing AOTA" : "In AOTA lobby";
      for (const player of room.players) {
        const userId = player.controllerData.userId;
        if (!userId) continue;
        // Prefer active matches over lobby or other entries.
        if (!next[userId] || (inProgress && next[userId].label === "In AOTA lobby")) {
          next[userId] = { game: "aota", gameInstanceId, label };
        }
      }
    }

    this.activities.set(next);
  }

  protected async search(): Promise<void> {
    if (this.searchTerm.invalid || this.searching()) return;
    this.searching.set(true);
    this.results.set([]);
    this.status.set("");
    try {
      const results = await this.friends.search(this.searchTerm.value);
      this.results.set(results);
      if (!results.length) this.status.set("No players found.");
    } catch {
      this.status.set("Could not search for players.");
    } finally {
      this.searching.set(false);
    }
  }

  protected async change(command: FriendCommand): Promise<void> {
    if (this.changing()) return;
    this.changing.set(true);
    this.status.set("");
    try {
      await this.friends.change(command);
      if (command.action === "block" || command.action === "request") {
        this.results.update((results) => results.filter(({ id }) => id !== command.userId));
      }
    } catch {
      this.status.set("Could not update your friends list.");
    } finally {
      this.changing.set(false);
    }
  }
}
