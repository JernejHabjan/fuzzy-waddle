import { ComponentFixture, TestBed } from "@angular/core/testing";
import { LobbiesComponent } from "./lobbies.component";
import { Component } from "@angular/core";
import { roomsServiceStub } from "../../../communicators/rooms/rooms.service.stub";
import { ToastService } from "@fuzzy-waddle/platform-game-host/angular/services/toast.service";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { serverHealthServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service.stub";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { gameInstanceClientServiceStub } from "../../../communicators/game-instance-client.service.stub";
import { RoomsService } from "../../../communicators/rooms/rooms.service";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import {
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  ProbableWafflePlayerType,
  type ProbableWaffleRoom
} from "@fuzzy-waddle/probable-waffle-protocol";

@Component({ selector: "probable-waffle-lobbies", template: "", standalone: true, imports: [] })
export class LobbiesTestingComponent {}

describe("LobbiesComponent", () => {
  let component: LobbiesComponent;
  let fixture: ComponentFixture<LobbiesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        {
          provide: RoomsService,
          useValue: roomsServiceStub
        },
        {
          provide: ServerHealthService,
          useValue: serverHealthServiceStub
        },
        {
          provide: GameInstanceClientService,
          useValue: gameInstanceClientServiceStub
        }
      ],
      imports: [LobbiesComponent, FontAwesomeTestingModule]
    }).compileComponents();

    fixture = TestBed.createComponent(LobbiesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("keeps full public self-hosted lobbies visible so they can still be spectated", () => {
    const fullLobby = {
      gameInstanceMetadataData: {
        gameInstanceId: "game-1",
        sessionState: GameSessionState.NotStarted,
        visibility: ProbableWaffleGameInstanceVisibility.Public,
        type: ProbableWaffleGameInstanceType.SelfHosted,
        name: "Full lobby"
      },
      players: [
        {
          controllerData: {
            playerDefinition: {
              playerType: ProbableWafflePlayerType.Human
            }
          }
        }
      ],
      spectators: []
    } as unknown as ProbableWaffleRoom;

    roomsServiceStub.rooms.set([fullLobby]);

    expect((component as any).getRoomsToJoin).toEqual([fullLobby]);
    expect((component as any).canAddSelfAsPlayer()).toBe(false);
  });

  it("keeps the room list open when the server does not confirm a player slot", async () => {
    component["select"]({
      gameInstanceMetadataData: { gameInstanceId: "game-1", sessionState: GameSessionState.NotStarted },
      players: [{ controllerData: { playerDefinition: { playerType: ProbableWafflePlayerType.NetworkOpen } } }]
    } as ProbableWaffleRoom);
    const join = jest
      .spyOn(gameInstanceClientServiceStub, "joinGameInstanceAsPlayer")
      .mockRejectedValueOnce(new Error("The server did not confirm your player slot."));
    const navigate = jest.spyOn(gameInstanceClientServiceStub, "navigateToLobbyOrDirectlyToGame");
    const warn = jest.spyOn(TestBed.inject(ToastService), "showWarning").mockImplementation(() => {});
    try {
      await component["addSelfAsPlayer"]();
      expect(warn).toHaveBeenCalledWith("Cannot join as player", "The server did not confirm your player slot.");
      expect(navigate).not.toHaveBeenCalled();
    } finally {
      join.mockRestore();
      navigate.mockRestore();
      warn.mockRestore();
    }
  });

  it("keeps in-progress public self-hosted lobbies visible for spectating only", () => {
    const inProgressLobby = {
      gameInstanceMetadataData: {
        gameInstanceId: "game-2",
        sessionState: GameSessionState.InProgress,
        visibility: ProbableWaffleGameInstanceVisibility.Public,
        type: ProbableWaffleGameInstanceType.SelfHosted,
        name: "Live lobby"
      },
      players: [
        {
          controllerData: {
            playerDefinition: {
              playerType: ProbableWafflePlayerType.Human
            }
          }
        }
      ],
      spectators: []
    } as unknown as ProbableWaffleRoom;

    roomsServiceStub.rooms.set([inProgressLobby]);
    (component as any).select(inProgressLobby);

    expect((component as any).getRoomsToJoin).toEqual([inProgressLobby]);
    expect((component as any).canAddSelfAsPlayer()).toBe(false);
    expect((component as any).canAddSelfAsSpectator()).toBe(true);
  });

  it("disables spectating in a lobby with observers disabled and keeps player slots available", async () => {
    const room = {
      gameInstanceMetadataData: {
        gameInstanceId: "game-1",
        allowObservers: false,
        sessionState: GameSessionState.NotStarted
      },
      players: [{ controllerData: { playerDefinition: { playerType: ProbableWafflePlayerType.NetworkOpen } } }],
      spectators: []
    } as unknown as ProbableWaffleRoom;
    component["select"](room);
    const join = jest.spyOn(gameInstanceClientServiceStub, "joinGameInstanceAsSpectator");
    try {
      expect(component["canAddSelfAsPlayer"]()).toBe(true);
      expect(component["canAddSelfAsSpectator"]()).toBe(false);
      await component["addSelfAsSpectator"]();
      expect(join).not.toHaveBeenCalled();

      room.gameInstanceMetadataData.sessionState = GameSessionState.InProgress;
      expect(component["joinActionMessage"]).toBe("This game has already started.");
      expect(component["canAddSelfAsSpectator"]()).toBe(false);
    } finally {
      join.mockRestore();
    }
  });

  it("reports a rejected spectator join without navigating", async () => {
    component["select"]({ gameInstanceMetadataData: { gameInstanceId: "game-1" } } as ProbableWaffleRoom);
    const join = jest
      .spyOn(gameInstanceClientServiceStub, "joinGameInstanceAsSpectator")
      .mockRejectedValueOnce(new Error("Join denied"));
    const navigate = jest.spyOn(gameInstanceClientServiceStub, "navigateToLobbyOrDirectlyToGame");
    const warn = jest.spyOn(TestBed.inject(ToastService), "showWarning").mockImplementation(() => {});
    try {
      await component["addSelfAsSpectator"]();
      expect(warn).toHaveBeenCalledWith("Cannot watch game", "Join denied");
      expect(navigate).not.toHaveBeenCalled();
    } finally {
      join.mockRestore();
      navigate.mockRestore();
      warn.mockRestore();
    }
  });
});
