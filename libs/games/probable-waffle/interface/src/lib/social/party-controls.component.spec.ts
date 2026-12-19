import { TestBed } from "@angular/core/testing";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { GameInstanceClientService } from "../communicators/game-instance-client.service";
import { PartyClientService } from "./party-client.service";
import { partyClientServiceStub } from "./party-client.service.stub";
import { PartyControlsComponent } from "./party-controls.component";

describe("PartyControlsComponent", () => {
  it("lets a signed-in player create a party", async () => {
    const command = jest.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [PartyControlsComponent],
      providers: [
        { provide: AuthService, useValue: { userId: "viewer" } },
        { provide: GameInstanceClientService, useValue: { currentGameInstanceId: null } },
        { provide: PartyClientService, useValue: { ...partyClientServiceStub, command } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(PartyControlsComponent);
    fixture.detectChanges();
    fixture.nativeElement.querySelector("button").click();
    expect(command).toHaveBeenCalledWith({ action: "create" });
  });
});
