import { provideHttpClient } from "@angular/common/http";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { GameInstanceClientService } from "@fuzzy-waddle/probable-waffle-interface/communicators/game-instance-client.service";
import type { ProbableWaffleCommunicators } from "@fuzzy-waddle/probable-waffle-interface/communicators/probable-waffle.communicators";
import { SceneCommunicatorClientService } from "@fuzzy-waddle/probable-waffle-interface/communicators/scene-communicator-client.service";
import { GameModeDefinitionComponent } from "@fuzzy-waddle/probable-waffle-interface/gui/lobby/game-mode-definition/game-mode-definition.component";
import { LobbyComponent } from "@fuzzy-waddle/probable-waffle-interface/gui/lobby/lobby.component";
import {
  type ProbableWaffleGameInstanceMetadataChangeEvent,
  type ProbableWaffleGameModeDataChangeEvent,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  ProbableWaffleMapEnum
} from "@fuzzy-waddle/probable-waffle-protocol";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { NEVER, Subject } from "rxjs";

it("renders host changes received by a zoneless multiplayer lobby without a local UI event", async () => {
  const gameModeEvents = new Subject<ProbableWaffleGameModeDataChangeEvent>();
  const metadataEvents = new Subject<ProbableWaffleGameInstanceMetadataChangeEvent>();
  const events = {
    gameInstanceObservable: metadataEvents,
    gameModeObservable: gameModeEvents,
    playerObservable: NEVER,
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
    set: { imports: [GameModeDefinitionComponent], template: "<probable-waffle-game-mode-definition />" }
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
  const unitCap = host.querySelector<HTMLInputElement>("#unitCap");
  expect(unitCap?.value).toBe("100");
  expect(unitCap?.disabled).toBe(true);

  gameModeEvents.next({ ...event, property: "mapTuning.unitCap", data: { mapTuning: { unitCap: 150 } } });
  await fixture.whenStable();

  expect(instance.gameMode?.data.mapTuning.unitCap).toBe(150);
  expect(unitCap?.value).toBe("150");

  metadataEvents.next({ ...event, property: "currentHostUserId", data: { currentHostUserId: "local-player" } });
  await fixture.whenStable();

  expect(unitCap?.disabled).toBe(false);
});
