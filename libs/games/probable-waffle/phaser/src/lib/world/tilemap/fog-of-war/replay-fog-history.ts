/** Tile discovery belongs to the replay run and accumulates even while another perspective is selected. */
export class ReplayFogHistory {
  private readonly exploredByPlayer = new Map<number, Set<number>>();
  private visibleByPlayer = new Map<number, Set<number>>();

  capture(visibleByPlayer: Map<number, Set<number>>): void {
    this.visibleByPlayer = visibleByPlayer;
    for (const [player, visible] of visibleByPlayer) {
      const explored = this.exploredByPlayer.get(player) ?? new Set<number>();
      visible.forEach((tile) => explored.add(tile));
      this.exploredByPlayer.set(player, explored);
    }
  }

  project(players: readonly number[]): { visible: Set<number>; explored: Set<number> } {
    const visible = new Set<number>();
    const explored = new Set<number>();
    for (const player of players) {
      this.visibleByPlayer.get(player)?.forEach((tile) => visible.add(tile));
      this.exploredByPlayer.get(player)?.forEach((tile) => explored.add(tile));
    }
    return { visible, explored };
  }
}
