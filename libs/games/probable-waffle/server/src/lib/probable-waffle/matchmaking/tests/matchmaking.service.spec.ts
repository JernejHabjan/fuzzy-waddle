import { Test, TestingModule } from "@nestjs/testing";
import { MatchmakingService } from "../matchmaking.service";
import { GameInstanceService } from "../../game-instance/game-instance.service";
import { GameInstanceGateway } from "../../game-instance/game-instance.gateway";
import { GameInstanceGatewayStub } from "../../game-instance/game-instance.gateway.stub";
import { RoomServerService } from "../../game-room/room-server.service";
import { GameInstanceServiceStub } from "../../game-instance/game-instance.service.stub";
import { roomServerServiceStub } from "../../game-room/room-server.service.stub";
import { GameSessionService } from "../../game-session/game-session.service";
import { gameSessionServiceStub } from "../../game-session/game-session.service.stub";
import {
  MatchmakingTeamConfiguration,
  ProbableWaffleMapEnum,
  type ProbableWaffleGameInstance
} from "@fuzzy-waddle/probable-waffle-protocol";
import { BadRequestException } from "@nestjs/common";
import type { User } from "@supabase/supabase-js";
import { PartyService } from "@fuzzy-waddle/platform-identity/server/social/party.service";
import { partyServiceStub } from "@fuzzy-waddle/platform-identity/server/social/party.service.stub";
import { PresenceService } from "@fuzzy-waddle/platform-identity/server/social/presence.service";
import { presenceServiceStub } from "@fuzzy-waddle/platform-identity/server/social/presence.service.stub";

describe("MatchmakingService", () => {
  let service: MatchmakingService;
  const published = jest.fn((_game: ProbableWaffleGameInstance) => undefined);
  const found = jest.fn();

  beforeEach(async () => {
    published.mockClear();
    found.mockClear();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MatchmakingService,
        { provide: PartyService, useValue: partyServiceStub },
        { provide: PresenceService, useValue: presenceServiceStub },
        {
          provide: GameInstanceService,
          useValue: { ...GameInstanceServiceStub, addGameInstance: published, findGameInstance: () => undefined }
        },
        {
          provide: GameInstanceGateway,
          useValue: { ...GameInstanceGatewayStub, emitGameFound: found }
        },
        {
          provide: RoomServerService,
          useValue: roomServerServiceStub
        },
        {
          provide: GameSessionService,
          useValue: gameSessionServiceStub
        }
      ]
    }).compile();

    service = module.get<MatchmakingService>(MatchmakingService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("rejects test-only maps before opening or joining a public matchmaking game", async () => {
    await expect(
      service.requestGameSearchForMatchMaking(
        {
          mapPoolIds: [ProbableWaffleMapEnum.AiOpenEconomy],
          factionType: null
        },
        {} as User
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.requestGameSearchForMatchMaking(
        {
          mapPoolIds: [ProbableWaffleMapEnum.AiMultiplayer],
          factionType: null
        },
        {} as User
      )
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it.each([
    [MatchmakingTeamConfiguration.TwoVsTwo, 4],
    [MatchmakingTeamConfiguration.ThreeVsThree, 6],
    [MatchmakingTeamConfiguration.FourVsFour, 8],
    [MatchmakingTeamConfiguration.FreeForAll, 8]
  ])(
    "promotes a full %s match on Open Frontier with stable spawn ownership",
    async (teamConfiguration, playerCount) => {
      for (let index = 0; index < playerCount; index += 1) {
        await service.requestGameSearchForMatchMaking(
          {
            mapPoolIds: [ProbableWaffleMapEnum.OpenFrontier],
            factionType: null,
            teamConfiguration,
            playerCount
          },
          { id: "player-" + index } as User
        );
      }

      expect(published).toHaveBeenCalledTimes(1);
      expect(found).toHaveBeenCalledTimes(1);
      const game = published.mock.calls[0]?.[0];
      const slots = game?.players.map(({ playerController }) => playerController.data.playerDefinition?.player);
      expect(slots).toHaveLength(playerCount);
      expect(new Set(slots?.map((slot) => slot?.playerPosition)).size).toBe(playerCount);
      for (const player of game?.players ?? []) {
        const definition = player.playerController.data.playerDefinition;
        expect(definition?.player.playerNumber).toBe((definition?.player.playerPosition ?? -1) + 1);
        if (teamConfiguration === MatchmakingTeamConfiguration.FreeForAll) {
          expect(definition?.team).toBe(definition?.player.playerNumber);
        } else {
          expect(definition?.team).toBe(((definition?.player.playerPosition ?? -1) % 2) + 1);
        }
      }
    }
  );
});
