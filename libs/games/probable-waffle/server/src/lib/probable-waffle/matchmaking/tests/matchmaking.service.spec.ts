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
import { asSocialUserId, type PartySnapshot, type SocialUserId } from "@fuzzy-waddle/platform-identity";
import { Subject } from "rxjs";

describe("MatchmakingService", () => {
  let service: MatchmakingService;
  const published = jest.fn((_game: ProbableWaffleGameInstance) => undefined);
  const found = jest.fn();
  const snapshots = new Map<string, PartySnapshot>();
  const partyChanges = new Subject<readonly SocialUserId[]>();

  beforeEach(async () => {
    published.mockClear();
    found.mockClear();
    snapshots.clear();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MatchmakingService,
        {
          provide: PartyService,
          useValue: {
            ...partyServiceStub,
            changes: partyChanges,
            snapshot: ({ id }: User) => Promise.resolve(snapshots.get(id) ?? { party: null, invitations: [] })
          }
        },
        { provide: PresenceService, useValue: { ...presenceServiceStub, getState: () => "online" } },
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

  it("releases a solo ticket when the player joins a party", async () => {
    const id = asSocialUserId("leader");
    const user = { id } as User;
    const options = { mapPoolIds: [ProbableWaffleMapEnum.OpenFrontier], factionType: null };
    service.onModuleInit();
    try {
      await service.requestGameSearchForMatchMaking(options, user);
      snapshots.set(id, {
        party: {
          id: "party",
          leaderId: id,
          revision: 1,
          members: [{ id, username: id, displayName: id, avatarUrl: null }]
        },
        invitations: []
      });
      partyChanges.next([id]);
      await expect(service.requestGameSearchForMatchMaking(options, user)).resolves.toBeUndefined();
    } finally {
      service.onModuleDestroy();
    }
  });

  it("retries the same map after removing a stale ticket from the winning placement", async () => {
    const options = { mapPoolIds: [ProbableWaffleMapEnum.OpenFrontier], factionType: null };
    const queueParty = async (id: string, count: number) => {
      const users = [id, ...Array.from({ length: count - 1 }, (_, index) => id + "-" + index)];
      const members = users.map((userId) => ({
        id: asSocialUserId(userId),
        username: userId,
        displayName: userId,
        avatarUrl: null
      }));
      snapshots.set(id, { party: { id, leaderId: asSocialUserId(id), revision: 1, members }, invitations: [] });
      await service.requestGameSearchForMatchMaking(options, { id } as User);
      for (const memberId of users.slice(1)) {
        await service.confirmPartyQueue({ id: memberId } as User);
      }
    };
    await queueParty("stale", 2);
    await queueParty("first", 2);
    await queueParty("second", 3);
    snapshots.delete("stale");
    await queueParty("last", 3);
    expect(found).toHaveBeenCalledWith(
      expect.objectContaining({
        userIds: ["first", "first-0", "second", "second-0", "second-1", "last", "last-0", "last-1"]
      })
    );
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

  it("requires party members to approve before entering the matchmaking queue", async () => {
    const alice = asSocialUserId("alice");
    const bob = asSocialUserId("bob");
    const members = [
      { id: alice, username: "alice", displayName: "Alice", avatarUrl: null },
      { id: bob, username: "bob", displayName: "Bob", avatarUrl: null }
    ];
    const snapshot: PartySnapshot = {
      party: { id: "party-1", leaderId: alice, revision: 1, members },
      invitations: []
    };
    snapshots.set(alice, snapshot);
    snapshots.set(bob, snapshot);

    const options = {
      mapPoolIds: [ProbableWaffleMapEnum.OpenFrontier],
      factionType: null,
      teamConfiguration: MatchmakingTeamConfiguration.TwoVsTwo,
      playerCount: 4
    };

    await service.requestGameSearchForMatchMaking(options, { id: alice } as User);
    expect(service.status({ id: alice } as User)).toEqual(
      expect.objectContaining({ state: "confirming", approvedCount: 1, totalCount: 2, viewerApproved: true })
    );
    expect(service.status({ id: bob } as User)).toEqual(
      expect.objectContaining({ state: "confirming", approvedCount: 1, totalCount: 2, viewerApproved: false })
    );

    await service.declinePartyQueue({ id: bob } as User);
    expect(service.status({ id: alice } as User)).toEqual({ state: "idle" });
    expect(service.status({ id: bob } as User)).toEqual({ state: "idle" });

    await service.requestGameSearchForMatchMaking(options, { id: alice } as User);
    await service.confirmPartyQueue({ id: bob } as User);
    expect(service.status({ id: alice } as User)).toEqual({ state: "queued" });
    expect(service.status({ id: bob } as User)).toEqual({ state: "queued" });
  });

  it("allows a non-leader party member to queue solo without leaving the party", async () => {
    const alice = asSocialUserId("alice");
    const bob = asSocialUserId("bob");
    const members = [
      { id: alice, username: "alice", displayName: "Alice", avatarUrl: null },
      { id: bob, username: "bob", displayName: "Bob", avatarUrl: null }
    ];
    const snapshot: PartySnapshot = {
      party: { id: "party-1", leaderId: alice, revision: 1, members },
      invitations: []
    };
    snapshots.set(alice, snapshot);
    snapshots.set(bob, snapshot);

    await service.requestGameSearchForMatchMaking(
      {
        mapPoolIds: [ProbableWaffleMapEnum.OpenFrontier],
        factionType: null,
        teamConfiguration: MatchmakingTeamConfiguration.FreeForAll,
        playerCount: 8,
        solo: true
      },
      { id: bob } as User
    );
    expect(service.status({ id: bob } as User)).toEqual({ state: "queued" });
    expect(service.status({ id: alice } as User)).toEqual({ state: "idle" });
  });
});
