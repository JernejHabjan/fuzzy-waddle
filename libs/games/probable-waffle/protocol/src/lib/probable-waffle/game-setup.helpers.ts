import { ProbableWafflePlayer, ProbableWafflePlayerType } from "../game-instance/probable-waffle/player";
import { getTeamColorByPlayerNumber, TEAM_COLOR_PALETTE } from "./team-color-palette";
import type { GameInstanceId, PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";

export class GameSetupHelpers {
  public static readonly palette = TEAM_COLOR_PALETTE;

  public static getStringColorForPlayer(
    playerNumber: PlayerNumber,
    _totalPlayers: number = 8,
    _gameInstanceId: GameInstanceId | undefined = undefined
  ): string {
    return getTeamColorByPlayerNumber(playerNumber).hex;
  }

  public static getHexColorForPlayer(
    playerNumber: PlayerNumber,
    _totalPlayers: number = 8,
    _gameInstanceId: GameInstanceId | undefined = undefined
  ): number {
    return getTeamColorByPlayerNumber(playerNumber).hexNumber;
  }

  public static getHslColorForPlayer(
    playerNumber: PlayerNumber,
    _totalPlayers: number = 8,
    _gameInstanceId: GameInstanceId | undefined = undefined
  ): {
    hue: number;
    saturation: number;
    lightness: number;
  } {
    return getTeamColorByPlayerNumber(playerNumber).hsl;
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
