import { ComponentFixture, TestBed } from "@angular/core/testing";

import { HostComponent } from "./host.component";
import { LobbyTestingComponent } from "../../lobby/lobby.component.spec";
import { Component } from "@angular/core";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { gameInstanceClientServiceStub } from "../../../communicators/game-instance-client.service.stub";
import { FormsModule } from "@angular/forms";

import { LobbyComponent } from "../../lobby/lobby.component";
import {
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility
} from "@fuzzy-waddle/probable-waffle-protocol";

@Component({ selector: "probable-waffle-host", template: "", standalone: true, imports: [] })
export class HostTestingComponent {}

describe("HostComponent", () => {
  let component: HostComponent;
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [{ provide: GameInstanceClientService, useValue: gameInstanceClientServiceStub }],
      imports: [HostComponent, FormsModule]
    })
      .overrideComponent(HostComponent, {
        remove: {
          imports: [LobbyComponent]
        },
        add: {
          imports: [LobbyTestingComponent]
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(HostComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("allows observers by default and passes the host's unchecked choice when creating the lobby", async () => {
    const create = jest.spyOn(gameInstanceClientServiceStub, "createGameInstance");
    try {
      await fixture.whenStable();
      const form: HTMLElement = fixture.nativeElement;
      const checkbox = form.querySelector<HTMLInputElement>("#allowObservers")!;
      expect(checkbox.checked).toBe(true);

      checkbox.click();
      component["gameModeLobby"].lobbyName = "Test lobby";
      fixture.detectChanges();
      form.querySelector<HTMLButtonElement>("button")!.click();
      await fixture.whenStable();

      expect(create).toHaveBeenCalledWith(
        "Test lobby",
        ProbableWaffleGameInstanceVisibility.Public,
        ProbableWaffleGameInstanceType.SelfHosted,
        { allowObservers: false }
      );
    } finally {
      create.mockRestore();
    }
  });
});
