import { ConflictException } from "@nestjs/common";
import { ProbableWafflePlayerType, type ProbableWaffleGameInstance } from "@fuzzy-waddle/probable-waffle-protocol";
import { LobbyReservations } from "./lobby-reservations";

describe("LobbyReservations", () => {
  const mockLobby = (slots: number) =>
    ({
      gameInstanceMetadata: { data: { name: "Private lobby" } },
      players: Array.from({ length: slots }, (_, index) => ({
        playerNumber: index + 1,
        playerController: { data: { playerDefinition: { playerType: ProbableWafflePlayerType.NetworkOpen } } }
      })),
      isPlayer: () => false
    }) as unknown as ProbableWaffleGameInstance;

  it("reserves the whole party or leaves all seats available", () => {
    const reservations = new LobbyReservations();
    const lobby = mockLobby(2);
    expect(() => reservations.reserve(lobby, "game", "host", ["one", "two", "three"])).toThrow(ConflictException);
    expect(reservations.forGame("game")).toEqual([]);
    const first = reservations.reserve(lobby, "game", "host", ["one", "two"], { id: "party", revision: 1 });
    expect(first.map(({ playerNumber }) => playerNumber)).toEqual([1, 2]);
    expect(reservations.reserve(lobby, "game", "host", ["one", "two"], { id: "party", revision: 1 })).toEqual(first);
    expect(reservations.forUser("other")).toEqual([]);
  });

  it("reuses a direct invite's seat for a party and preserves it when the group does not fit", () => {
    const reservations = new LobbyReservations();
    const lobby = mockLobby(2);
    const direct = reservations.reserve(lobby, "game", "host", ["one"]);
    const party = { id: "party", revision: 1 };
    expect(() => reservations.reserve(lobby, "game", "host", ["one", "two", "three"], party)).toThrow(
      ConflictException
    );
    expect(reservations.forGame("game")).toEqual(direct);
    const group = reservations.reserve(lobby, "game", "host", ["one", "two"], party);
    expect(group.map(({ userId, playerNumber }) => [userId, playerNumber])).toEqual([
      ["one", 1],
      ["two", 2]
    ]);
    expect(reservations.forUser("one")).toEqual([group[0]]);
    expect(reservations.find(direct[0]!.id)).toBeUndefined();
  });
});
