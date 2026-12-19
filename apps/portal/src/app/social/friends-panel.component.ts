import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from "@angular/forms";
import { FriendshipDirection, type PublicSocialProfile } from "@fuzzy-waddle/platform-identity";
import { FriendsService } from "./friends.service";
import { PartyControlsComponent } from "@fuzzy-waddle/probable-waffle-interface";
import type { FriendCommand } from "./friends.service.interface";

@Component({
  selector: "fuzzy-waddle-friends-panel",
  imports: [ReactiveFormsModule, PartyControlsComponent],
  templateUrl: "./friends-panel.component.html",
  styleUrl: "./friends-panel.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FriendsPanelComponent {
  protected readonly friends = inject(FriendsService);
  protected readonly username = new FormControl("", {
    nonNullable: true,
    validators: [Validators.required, Validators.minLength(3), Validators.maxLength(30)]
  });
  protected readonly searchForm = new FormGroup({ username: this.username });
  protected readonly searching = signal(false);
  protected readonly changing = signal(false);
  protected readonly result = signal<PublicSocialProfile | null>(null);
  protected readonly status = signal("");
  protected readonly direction = FriendshipDirection;
  protected readonly relationships = computed(() => this.friends.snapshot()?.relationships ?? []);
  protected readonly resultRelationship = computed(() => {
    const userId = this.result()?.id;
    return this.relationships().find((relationship) => relationship.user.id === userId);
  });
  protected readonly accepted = computed(() =>
    this.relationships()
      .filter(({ direction }) => direction === FriendshipDirection.Friend)
      .map(({ user }) => user)
  );
  protected readonly inboundCount = computed(
    () => this.relationships().filter((relationship) => relationship.direction === FriendshipDirection.Inbound).length
  );

  protected async search(): Promise<void> {
    if (this.username.invalid || this.searching()) return;
    this.searching.set(true);
    this.result.set(null);
    this.status.set("");
    try {
      const profile = await this.friends.find(this.username.value);
      this.result.set(profile);
      if (!profile) this.status.set("No player found with that username.");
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
      if (command.action === "block" || command.action === "request") this.result.set(null);
    } catch {
      this.status.set("Could not update your friends list.");
    } finally {
      this.changing.set(false);
    }
  }
}
