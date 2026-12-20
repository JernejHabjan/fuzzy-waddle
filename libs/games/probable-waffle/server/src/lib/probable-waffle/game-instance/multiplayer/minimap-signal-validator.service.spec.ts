import { MinimapSignalValidatorService } from "./minimap-signal-validator.service";
import {
  type ProbableWaffleGameInstance,
  type ProbableWaffleMinimapSignalEvent,
  ProbableWaffleLevels,
  ProbableWaffleMapEnum,
  ProbableWafflePlayerType
} from "@fuzzy-waddle/probable-waffle-protocol";

describe("MinimapSignalValidatorService", () => {
  let service: MinimapSignalValidatorService;

  beforeEach(() => {
    service = new MinimapSignalValidatorService();
  });

  function gameInstance(
    playerOverrides: Partial<{
      userId: string | null;
      leftOrKilled: boolean;
      playerType: ProbableWafflePlayerType;
    }> = {},
    overrides: Record<string, unknown> = {}
  ): ProbableWaffleGameInstance {
    return {
      gameMode: { data: { map: ProbableWaffleMapEnum.Sandbox } },
      getPlayerByNumber: jest.fn().mockReturnValue({
        playerController: {
          data: {
            userId: playerOverrides.userId ?? "user-1",
            leftOrKilled: playerOverrides.leftOrKilled ?? false,
            playerDefinition: { playerType: playerOverrides.playerType ?? ProbableWafflePlayerType.Human }
          }
        }
      }),
      ...overrides
    } as unknown as ProbableWaffleGameInstance;
  }

  function signal(tile: unknown = { x: 1, y: 1 }): ProbableWaffleMinimapSignalEvent {
    return { gameInstanceId: "gi-1", emitterUserId: null, playerNumber: 1, tile: tile as { x: number; y: number } };
  }

  it("accepts a valid human player's in-bounds tile", () => {
    expect(service.validate(signal(), gameInstance(), { id: "user-1" } as never)).toBe(true);
  });

  it("rejects a signal whose claimed player belongs to another user or spectator", () => {
    expect(service.validate(signal(), gameInstance(), { id: "user-2" } as never)).toBe(false);
    expect(
      service.validate(signal(), gameInstance({}, { getPlayerByNumber: jest.fn().mockReturnValue(undefined) }), {
        id: "spectator-1"
      } as never)
    ).toBe(false);
  });

  it("rejects eliminated and non-human players", () => {
    expect(service.validate(signal(), gameInstance({ leftOrKilled: true }), { id: "user-1" } as never)).toBe(false);
    expect(
      service.validate(signal(), gameInstance({ playerType: ProbableWafflePlayerType.AI }), { id: "user-1" } as never)
    ).toBe(false);
  });

  it("rejects malformed, fractional, and out-of-bounds tiles", () => {
    const sandbox = ProbableWaffleLevels[ProbableWaffleMapEnum.Sandbox];
    expect(service.validate(signal(null), gameInstance(), { id: "user-1" } as never)).toBe(false);
    expect(service.validate(signal({ x: Number.NaN, y: 1 }), gameInstance(), { id: "user-1" } as never)).toBe(false);
    expect(service.validate(signal({ x: 1.5, y: 1 }), gameInstance(), { id: "user-1" } as never)).toBe(false);
    expect(service.validate(signal({ x: -1, y: 1 }), gameInstance(), { id: "user-1" } as never)).toBe(false);
    expect(
      service.validate(signal({ x: sandbox.mapInfo.widthTiles, y: 0 }), gameInstance(), { id: "user-1" } as never)
    ).toBe(false);
    expect(
      service.validate(signal({ x: 0, y: sandbox.mapInfo.heightTiles }), gameInstance(), { id: "user-1" } as never)
    ).toBe(false);
  });

  it("rate-limits repeated signals from the same player and resets after cleanup", () => {
    expect(service.validate(signal(), gameInstance(), { id: "user-1" } as never)).toBe(true);
    expect(service.validate(signal({ x: 2, y: 2 }), gameInstance(), { id: "user-1" } as never)).toBe(false);

    service.cleanup("gi-1");
    expect(service.validate(signal({ x: 2, y: 2 }), gameInstance(), { id: "user-1" } as never)).toBe(true);
  });
});
