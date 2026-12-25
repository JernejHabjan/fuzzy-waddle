import { placeTickets } from "./party-ticket-placement";

describe("party ticket placement", () => {
  it.each([2, 3, 4])("fills two exact teams of size %i without splitting a party", (size) => {
    const tickets = [
      { players: size - 1, maps: [1, 2] },
      { players: size, maps: [2] },
      { players: 1, maps: [2, 3] }
    ];
    const result = placeTickets(tickets, 2, size * 2, size);
    expect(result).toHaveLength(3);
    for (const team of [1, 2]) {
      expect(result?.filter((item) => item.team === team).reduce((sum, item) => sum + item.ticket.players, 0)).toBe(
        size
      );
    }
    expect(placeTickets(tickets, 1, size * 2, size)).toBeUndefined();
  });

  it("uses each ticket once and preserves atomic FFA admission", () => {
    const party = { players: 2, maps: [3] };
    expect(placeTickets([party], 3, 4)).toBeUndefined();
    expect(placeTickets([party, { players: 2, maps: [3] }], 3, 4)?.[0].ticket).toBe(party);
  });
});
