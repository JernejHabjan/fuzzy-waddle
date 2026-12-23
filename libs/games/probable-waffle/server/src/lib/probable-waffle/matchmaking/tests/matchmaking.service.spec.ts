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
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  ProbableWaffleMapEnum
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import { asSocialUserId } from "@fuzzy-waddle/platform-identity/social/social-identifiers";
import { PresenceService } from "@fuzzy-waddle/platform-identity/server/social/presence.service";
import { GameInstanceHolderService } from "../../game-instance/game-instance-holder.service";
import { BadRequestException } from "@nestjs/common";
import type { User } from "@supabase/supabase-js";

describe("MatchmakingService", () => {
  let service: MatchmakingService;
  let holder: GameInstanceHolderService;
  let presence: PresenceService;

  beforeEach(async () => {
    holder = new GameInstanceHolderService();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MatchmakingService,
        PresenceService,
        { provide: GameInstanceHolderService, useValue: holder },
        {
          provide: GameInstanceService,
          useValue: { ...GameInstanceServiceStub, addGameInstance: holder.addGameInstance.bind(holder) }
        },
        {
          provide: GameInstanceGateway,
          useValue: GameInstanceGatewayStub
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
    presence = module.get(PresenceService);
  });

  it("counts unique online players through queue, cancellation, launch, and the score screen", async () => {
    const first = { id: "first" } as User;
    const second = { id: "second" } as User;
    const third = { id: "third" } as User;
    const mapPool = { mapPoolIds: [ProbableWaffleMapEnum.EmberEnclave], factionType: null };
    for (const { id } of [first, second, third, { id: "observer" }]) {
      presence.registerConnection(id, asSocialUserId(id));
    }
    presence.registerConnection("second-tab", asSocialUserId(first.id));

    await service.requestGameSearchForMatchMaking(mapPool, first);
    await service.requestGameSearchForMatchMaking(mapPool, second);
    expect(holder.openGameInstances).toHaveLength(1);
    expect(service.getActivity()).toEqual({ online: 4, searching: 2, inGame: 0 });

    await service.stopRequestGameSearchForMatchmaking(second);
    expect(service.getActivity()).toEqual({ online: 4, searching: 1, inGame: 0 });
    await service.requestGameSearchForMatchMaking(mapPool, second);
    await service.requestGameSearchForMatchMaking(mapPool, third);
    expect(service.getActivity()).toEqual({ online: 4, searching: 0, inGame: 3 });

    const [game] = holder.openGameInstances;
    if (!game) throw new Error("Expected the matched game to be open");
    const metadata = game.gameInstanceMetadata.data;
    metadata.type = ProbableWaffleGameInstanceType.SelfHosted;
    metadata.visibility = ProbableWaffleGameInstanceVisibility.Private;
    metadata.sessionState = GameSessionState.InProgress;
    expect(service.getActivity()).toEqual({ online: 4, searching: 0, inGame: 3 });

    metadata.sessionState = GameSessionState.ToScoreScreen;
    expect(service.getActivity()).toEqual({ online: 4, searching: 0, inGame: 0 });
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
});
