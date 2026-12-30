import { HttpClient } from "@angular/common/http";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { environment } from "@fuzzy-waddle/environments/environment";
import { catchError, map, of } from "rxjs";
import { FriendshipDirection, type SocialSnapshot } from "../../social/friendship";

/** Reads the authenticated viewer's snapshot. No target profile ID is sent. */
@Component({
  selector: "fuzzy-waddle-profile-friends",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (friends(); as users) {
      <ul>
        @for (friend of users; track friend.id) {
          <li>{{ friend.displayName }}</li>
        } @empty {
          <li>No accepted friends yet.</li>
        }
      </ul>
    } @else if (friends() === null) {
      <p>Could not load your friends.</p>
    } @else {
      <p role="status">Loading friends…</p>
    }
  `
})
export class ProfileFriendsComponent {
  protected readonly friends = toSignal(
    inject(HttpClient)
      .get<SocialSnapshot>(environment.api + "api/social")
      .pipe(
        map(({ relationships }) =>
          relationships.filter(({ direction }) => direction === FriendshipDirection.Friend).map(({ user }) => user)
        ),
        catchError(() => of(null))
      )
  );
}
