# Friends, parties, and multiplayer delivery

The friendship and block foundation from [#798](https://github.com/JernejHabjan/fuzzy-waddle/pull/798)
is on `develop`. This roadmap covers [#641](https://github.com/JernejHabjan/fuzzy-waddle/issues/641)
and [#642](https://github.com/JernejHabjan/fuzzy-waddle/issues/642).

1. **Friends and presence ([#808](https://github.com/JernejHabjan/fuzzy-waddle/pull/808)).**
   Track authenticated sockets by ID. Keep the 15-second reconnect grace, resolve the current
   audience before publishing, and refresh versioned snapshots after reconnect and relationship
   changes. Ship the Friends panel with exact username search, requests, presence, and blocks.
   Prove multi-tab accuracy, disconnect during setup, and block or unfriend during grace.
2. **Party core ([#763](https://github.com/JernejHabjan/fuzzy-waddle/pull/763), after #808).**
   Persist invitations and membership. Enforce one party per user, a four-member cap, five-minute
   invites, rate limits, and revision-checked leader commands. Support create, invite, accept,
   decline, kick, leave, transfer, and disband. Transfer leadership to the earliest-joined online
   member after departure or grace expiry. Suspend leader actions while everyone is offline and
   clean up abandoned parties. Prove concurrent acceptance and reconnect across tabs.
3. **Custom lobbies ([#763](https://github.com/JernejHabjan/fuzzy-waddle/pull/763)).**
   Support direct friend invites and whole-party moves through server-owned, user-bound admission.
   Reserve every position before navigation and release unclaimed slots on expiry or cancellation.
   Keep the lobby host in charge of lobby settings. Close #642 after direct invites and party invites
   work end to end.
4. **Party matchmaking ([#763](https://github.com/JernejHabjan/fuzzy-waddle/pull/763)).**
   Keep solo queues as one-member tickets. Key searches by player count and mode, intersect map pools,
   and reserve slots atomically. Open Frontier supplies eight mirrored spawns, so 2v2, 3v3, 4v4,
   and FFA can use the same matcher without changing the existing small maps.
   Keep members on one team in team modes and on distinct teams in FFA. Serialize cancellation,
   party revisions, and promotion. Recover committed matches on reconnect and publish coarse player
   activity as its owning flows land. Close #641 after custom lobbies and all queue modes pass.
5. **Contextual chat ([#800](https://github.com/JernejHabjan/fuzzy-waddle/pull/800), in parallel).**
   Share authenticated socket lifecycle. Keep Global outside rooms, Room by default in lobbies, and
   Match only during play. Use one persisted lobby-to-match conversation, server-owned subscriptions,
   and session-local unread state. Revoke room access on departure or removal. Keep delivery
   independently shippable from parties and matchmaking.

Reuse platform identity for social state, platform chat for chat delivery, and Probable Waffle for
lobby and matchmaking authority. Presence and matchmaking retain single-server ownership. Run
focused tests per change, validate Supabase migrations, and playtest with multiple profiles through
reconnect, private room admission, match promotion, and lobby-to-match chat. Keep all three PRs in
draft through review.
