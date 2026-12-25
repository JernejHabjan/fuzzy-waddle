import { ConflictException, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { GameInstanceId } from "@fuzzy-waddle/platform-game-sessions";
import { ProbableWafflePlayerType, type ProbableWaffleGameInstance } from "@fuzzy-waddle/probable-waffle-protocol";
import type { LobbyAdmissionInvitation } from "@fuzzy-waddle/probable-waffle-protocol";

export interface LobbyReservation extends LobbyAdmissionInvitation {
  userId: string;
  inviterId: string;
  playerNumber: number;
  party?: { id: string; revision: number };
}

/** Keeps unclaimed seats outside the player roster until the intended user redeems a grant. */
@Injectable()
export class LobbyReservations {
  private readonly grants = new Map<string, LobbyReservation>();

  find(id: string): LobbyReservation | undefined {
    const grant = this.grants.get(id);
    return grant && Date.parse(grant.expiresAt) > Date.now() ? grant : undefined;
  }

  forUser(userId: string): LobbyReservation[] {
    return [...this.grants.values()].filter((grant) => grant.userId === userId && this.find(grant.id));
  }

  forGame(id: GameInstanceId): LobbyReservation[] {
    return [...this.grants.values()].filter((grant) => grant.gameInstanceId === id && this.find(grant.id));
  }

  reserve(
    game: ProbableWaffleGameInstance,
    gameId: GameInstanceId,
    inviterId: string,
    userIds: readonly string[],
    party?: LobbyReservation["party"]
  ): readonly LobbyReservation[] {
    const known = this.forGame(gameId);
    const candidates = [...new Set(userIds)].filter((user) => !game.isPlayer(user));
    const existing = known.filter(
      (grant) =>
        candidates.includes(grant.userId) &&
        grant.inviterId === inviterId &&
        grant.party?.id === party?.id &&
        grant.party?.revision === party?.revision
    );
    const missing = candidates.filter((id) => !existing.some((grant) => grant.userId === id));
    // Replace grants for the same recipient when switching between direct and party invitations.
    // Keep them in place until the entire replacement batch fits.
    const replaced = known.filter((grant) => missing.includes(grant.userId));
    const slots = game.players.filter(
      (player) =>
        player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.NetworkOpen &&
        !known.some((grant) => grant.playerNumber === player.playerNumber && !replaced.includes(grant))
    );
    if (missing.length > slots.length) throw new ConflictException("The lobby has too few open player slots");
    if (missing.some((id) => this.forUser(id).filter((grant) => !replaced.includes(grant)).length >= 5))
      throw new ConflictException("A player has too many open invites");

    const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
    const reservations = missing.map((userId, index) => {
      const playerNumber = slots[index]?.playerNumber;
      if (playerNumber === undefined) throw new ConflictException("The lobby seat is unavailable");
      return {
        id: randomUUID(),
        gameInstanceId: gameId,
        lobbyName: game.gameInstanceMetadata.data.name ?? "Custom lobby",
        userId,
        inviterId,
        playerNumber,
        expiresAt,
        party
      } satisfies LobbyReservation;
    });
    for (const grant of replaced) this.release(grant.id);
    for (const grant of reservations) this.grants.set(grant.id, grant);
    return [...existing, ...reservations];
  }

  release(id: string): void {
    this.grants.delete(id);
  }

  clean(revoke: (grant: LobbyReservation) => boolean): void {
    for (const grant of this.grants.values()) {
      if (!this.find(grant.id) || revoke(grant)) this.release(grant.id);
    }
  }
}
