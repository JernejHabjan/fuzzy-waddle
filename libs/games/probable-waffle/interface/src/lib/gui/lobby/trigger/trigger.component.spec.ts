import { ComponentFixture, TestBed } from "@angular/core/testing";
import { TriggerComponent } from "./trigger.component";
import { Component } from "@angular/core";
import { gameInstanceClientServiceStub } from "../../../communicators/game-instance-client.service.stub";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { provideRouter } from "@angular/router";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";

@Component({ selector: "probable-waffle-trigger", template: "", standalone: true, imports: [] })
export class TriggerTestingComponent {}

describe("TriggerComponent", () => {
  let component: TriggerComponent;
  let fixture: ComponentFixture<TriggerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TriggerComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceStub },
        { provide: GameInstanceClientService, useValue: gameInstanceClientServiceStub }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(TriggerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("ignores a second start while the first is in progress", async () => {
    Object.defineProperties(component, {
      isHost: { value: true },
      mapSelected: { value: true },
      atLeastTwoPlayersAndDifferentTeamsSelected: { value: true },
      isSelfHosted: { value: false }
    });
    let finish!: () => void;
    const start = jest.spyOn(component as any, "start").mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
    );
    const first = component["handleStartGame"]();
    await component["handleStartGame"]();
    expect(start).toHaveBeenCalledTimes(1);
    finish();
    await first;
    start.mockRestore();
  });

  it("requires two joined slots on different effective teams", () => {
    const makePlayer = (team: number | undefined, joined = true) => ({
      playerController: { data: { playerDefinition: { team, player: { joined } } } }
    });
    const original = gameInstanceClientServiceStub.gameInstance;
    try {
      gameInstanceClientServiceStub.gameInstance = { players: [makePlayer(1), makePlayer(1)] } as never;
      expect(component["atLeastTwoPlayersAndDifferentTeamsSelected"]).toBe(false);
      gameInstanceClientServiceStub.gameInstance = { players: [makePlayer(1), makePlayer(undefined)] } as never;
      expect(component["atLeastTwoPlayersAndDifferentTeamsSelected"]).toBe(true);
      gameInstanceClientServiceStub.gameInstance = { players: [makePlayer(1), makePlayer(2, false)] } as never;
      expect(component["atLeastTwoPlayersAndDifferentTeamsSelected"]).toBe(false);
    } finally { gameInstanceClientServiceStub.gameInstance = original; }
  });
});
