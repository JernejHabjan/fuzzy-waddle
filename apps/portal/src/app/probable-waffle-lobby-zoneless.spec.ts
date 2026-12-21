import { provideHttpClient } from "@angular/common/http";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { GameInstanceClientService } from "@fuzzy-waddle/probable-waffle-interface/communicators/game-instance-client.service";
import type { ProbableWaffleCommunicators } from "@fuzzy-waddle/probable-waffle-interface/communicators/probable-waffle.communicators";
import { SceneCommunicatorClientService } from "@fuzzy-waddle/probable-waffle-interface/communicators/scene-communicator-client.service";
import { GameModeDefinitionComponent } from "@fuzzy-waddle/probable-waffle-interface/gui/lobby/game-mode-definition/game-mode-definition.component";
import { TriggerComponent } from "@fuzzy-waddle/probable-waffle-interface/gui/lobby/trigger/trigger.component";
import { LobbyComponent } from "@fuzzy-waddle/probable-waffle-interface/gui/lobby/lobby.component";
import {
  type ProbableWaffleGameInstanceMetadataChangeEvent,
  type ProbableWaffleGameModeDataChangeEvent,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  ProbableWaffleMapEnum,
  ProbableWafflePlayerType,
  type ProbableWafflePlayerDataChangeEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { NEVER, Subject } from "rxjs";

it("renders host changes received by a zoneless multiplayer lobby without a local UI event", async () => {
  const gameModeEvents = new Subject<ProbableWaffleGameModeDataChangeEvent>();
  const metadataEvents = new Subject<ProbableWaffleGameInstanceMetadataChangeEvent>();
  const playerEvents = new Subject<ProbableWafflePlayerDataChangeEvent>();
  const events = {
    gameInstanceObservable: metadataEvents,
    gameModeObservable: gameModeEvents,
    playerObservable: playerEvents,
    spectatorObservable: NEVER,
    gameStateObservable: NEVER
  } satisfies NonNullable<ProbableWaffleCommunicators>;

  TestBed.configureTestingModule({
    imports: [LobbyComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: AuthService, useValue: { ...authServiceStub, userId: "local-player" } },
      {
        provide: SceneCommunicatorClientService,
        useValue: { createCommunicators: async () => events }
      }
    ]
  }).overrideComponent(LobbyComponent, {
    set: {
      imports: [GameModeDefinitionComponent, TriggerComponent],
      template: "<probable-waffle-game-mode-definition /><probable-waffle-trigger />"
    }
  });

  const client = TestBed.inject(GameInstanceClientService);
  const instance = await client.createGameInstance(
    "Remote updates",
    ProbableWaffleGameInstanceVisibility.Private,
    ProbableWaffleGameInstanceType.SelfHosted
  );
  const gameInstanceId = instance.gameInstanceMetadata.data.gameInstanceId;
  if (!gameInstanceId) throw new Error("Expected a lobby instance ID");
  const event = { gameInstanceId, emitterUserId: "remote-host" };
  gameModeEvents.next({ ...event, property: "map", data: { map: ProbableWaffleMapEnum.RiverCrossing } });
  metadataEvents.next({ ...event, property: "currentHostUserId", data: { currentHostUserId: "remote-host" } });

  const fixture = TestBed.createComponent(LobbyComponent);
  const host: HTMLElement = fixture.nativeElement;
  await new Promise<void>((resolve) => setTimeout(resolve));
  await fixture.whenStable();
  const unitCap = host.querySelector<HTMLSelectElement>("#unitCap");
  expect(unitCap?.selectedOptions[0]?.textContent?.trim()).toBe("100");
  expect(unitCap?.disabled).toBe(true);

  gameModeEvents.next({ ...event, property: "mapTuning.unitCap", data: { mapTuning: { unitCap: 150 } } });
  await fixture.whenStable();

  expect(instance.gameMode?.data.mapTuning.unitCap).toBe(150);
  expect(unitCap?.selectedOptions[0]?.textContent?.trim()).toBe("150");

  playerEvents.next({
    ...event,
    property: "joined",
    data: {
      playerControllerData: {
        userId: null,
        playerDefinition: {
          player: { playerNumber: 2, joined: false },
          playerType: ProbableWafflePlayerType.NetworkOpen
        }
      }
    }
  });
  const guestEvent = { gameInstanceId, emitterUserId: "local-player" };
  playerEvents.next({
    ...guestEvent,
    property: "joinedFromNetwork",
    data: { playerControllerData: { userId: "local-player" }, playerName: "Guest" }
  });
  await fixture.whenStable();

  const ready = host.querySelector<HTMLButtonElement>(".start-game");
  if (!ready) throw new Error("Expected a Ready button");
  expect(ready.textContent).toContain("Mark as Ready");
  const send = jest.spyOn(client, "playerChanged").mockImplementation(async (property, data) => {
    playerEvents.next({ ...guestEvent, property, data });
  });
  try {
    ready.click();
    await fixture.whenStable();
    expect(send).toHaveBeenCalledWith(
      "playerController.data.playerDefinition.player.ready",
      expect.objectContaining({
        playerNumber: 2
      })
    );
    expect(ready.textContent).toContain("Ready");
    expect(ready.textContent).not.toContain("Mark as Ready");
  } finally {
    send.mockRestore();
  }

  metadataEvents.next({ ...event, property: "currentHostUserId", data: { currentHostUserId: "local-player" } });
  await fixture.whenStable();

  expect(unitCap?.disabled).toBe(false);
});
