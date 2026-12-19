/** A ticket's members stay together unless the queue is free-for-all. */
export interface PlacementTicket {
  players: number;
  maps: readonly number[];
}

/** Bounded by team capacities rather than by combinations of waiting tickets. */
export function placeTickets<T extends PlacementTicket>(
  tickets: readonly T[],
  map: number,
  players: number,
  teamSize?: number
): ReadonlyArray<{ ticket: T; team: number }> | undefined {
  const capacity = teamSize ?? players;
  const stride = capacity + 1;
  const completed = teamSize ? capacity * (stride + 1) : capacity;
  const placements = new Map<number, Array<{ ticket: T; team: number }>>([[0, []]]);
  for (const ticket of tickets) {
    if (!ticket.maps.includes(map)) continue;
    // Snapshot existing states so a ticket can participate only once.
    for (const [slots, assignment] of [...placements].reverse()) {
      if ((slots % stride) + ticket.players <= capacity) {
        const next = slots + ticket.players;
        if (!placements.has(next)) placements.set(next, [...assignment, { ticket, team: 1 }]);
      }
      if (teamSize && Math.floor(slots / stride) + ticket.players <= capacity) {
        const next = slots + ticket.players * stride;
        if (!placements.has(next)) placements.set(next, [...assignment, { ticket, team: 2 }]);
      }
    }
    const match = placements.get(completed);
    if (match) return match;
  }
  return undefined;
}
