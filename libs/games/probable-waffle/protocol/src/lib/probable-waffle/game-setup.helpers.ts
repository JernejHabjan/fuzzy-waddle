import { ProbableWafflePlayer, ProbableWafflePlayerType } from "../game-instance/probable-waffle/player";
import { SeededRandom } from "./seeded-random";
import type { GameInstanceId, PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";

export class GameSetupHelpers {
  private static colors = [
    { hue: 215, saturation: 60, lightness: 50 }, // Steel Blue
    { hue: 15, saturation: 65, lightness: 50 }, // Burnt Sienna
    { hue: 190, saturation: 60, lightness: 45 }, // Deep Cyan
    { hue: 45, saturation: 70, lightness: 50 }, // Desert Sand / Ochre
    { hue: 280, saturation: 50, lightness: 55 }, // Muted Amethyst
    { hue: 35, saturation: 75, lightness: 45 }, // Copper Orange
    { hue: 210, saturation: 70, lightness: 40 }, // Midnight Indigo (Replacing the near-white Sky Blue)
    { hue: 335, saturation: 60, lightness: 50 } // Crimson Rose
  ];

  public static getStringColorForPlayer(
    playerNumber: PlayerNumber,
    totalPlayers: number = 8,
    gameInstanceId: GameInstanceId | undefined
  ): string {
    const { hue, saturation, lightness } = this.getHslColorForPlayer(playerNumber, totalPlayers, gameInstanceId);
    return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
  }

  public static getHexColorForPlayer(
    playerNumber: PlayerNumber,
    totalPlayers: number = 8,
    gameInstanceId: GameInstanceId | undefined
  ): number {
    const { hue, saturation, lightness } = this.getHslColorForPlayer(playerNumber, totalPlayers, gameInstanceId);
    const h = (((hue % 360) + 360) % 360) / 360;
    const s = Math.max(0, Math.min(1, saturation / 100));
    const l = Math.max(0, Math.min(1, lightness / 100));
    if (s === 0) {
      const gray = Math.round(l * 255);
      return (gray << 16) | (gray << 8) | gray;
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hueToRgb = (t: number) => {
      const wrapped = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
      if (wrapped < 1 / 6) return p + (q - p) * 6 * wrapped;
      if (wrapped < 1 / 2) return q;
      if (wrapped < 2 / 3) return p + (q - p) * (2 / 3 - wrapped) * 6;
      return p;
    };
    const r = Math.round(hueToRgb(h + 1 / 3) * 255);
    const g = Math.round(hueToRgb(h) * 255);
    const b = Math.round(hueToRgb(h - 1 / 3) * 255);
    return (r << 16) | (g << 8) | b;
  }

  public static getHslColorForPlayer(
    playerNumber: PlayerNumber,
    totalPlayers: number = 8,
    gameInstanceId: GameInstanceId | undefined
  ): {
    hue: number;
    saturation: number;
    lightness: number;
  } {
    if (playerNumber === 0 || playerNumber === undefined) throw new Error("Player number must be 1 or higher");
    // 1. Start with the default order
    let sessionColors = [...this.colors];

    // 2. If a seed is provided, shuffle the array deterministically
    if (gameInstanceId) {
      const seededRng = new SeededRandom(gameInstanceId);
      sessionColors = seededRng.shuffle(sessionColors);
    }

    // 3. Return the color based on player number (1-indexed)
    const colors = sessionColors[(playerNumber - 1) % sessionColors.length]!;
    if (!colors) {
      console.error(
        `No color found for player number ${playerNumber}. Total players: ${totalPlayers}, GameInstanceId: ${gameInstanceId}`
      );
      throw new Error("Color not found for player");
    }
    return colors;
  }

  public static getFirstFreePosition(players: ProbableWafflePlayer[]) {
    const playerPositions = players.map((p) => p.playerController.data.playerDefinition!.player.playerPosition);
    // iterate from 0 to players.length and find first number that doesn't exist in playerPositions
    for (let i = 0; i < players.length; i++) {
      if (!playerPositions.includes(i)) {
        return i;
      }
    }
    return players.length;
  }

  public static getFirstFreePlayerNumber(players: ProbableWafflePlayer[]) {
    const playerNumbers = players.map((p) => p.playerNumber);
    // iterate from 1 to players.length+1 and find first number that doesn't exist in playerPositions
    for (let i = 1; i < players.length + 1; i++) {
      if (!playerNumbers.includes(i)) {
        return i;
      }
    }
    return players.length + 1;
  }

  static getFirstNetworkOpenPlayer(players: ProbableWafflePlayer[]): ProbableWafflePlayer | null {
    // noinspection UnnecessaryLocalVariableJS
    const player =
      players.find(
        (p) => p.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.NetworkOpen
      ) ?? null;
    return player;
  }
}
