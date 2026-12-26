import { ComponentFixture, TestBed } from "@angular/core/testing";
import { PlayerDefinitionComponent } from "./player-definition.component";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { FormsModule } from "@angular/forms";
import { Component } from "@angular/core";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { gameInstanceClientServiceStub } from "../../../communicators/game-instance-client.service.stub";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { AvatarProviderService } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service";
import { provideRouter } from "@angular/router";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import { currentUserProfileServiceStub } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service.stub";
import { UserInstanceService } from "@fuzzy-waddle/platform-identity/client/profile/user-instance.service";
import { userInstanceServiceStub } from "@fuzzy-waddle/platform-identity/client/profile/user-instance.service.stub";
import { AtlasService } from "../../../services/atlas/atlas.service";
import { atlasServiceStub } from "../../../services/atlas/atlas.service.stub";
import {
  FactionType,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  ProbableWaffleMapEnum,
  ProbableWafflePlayerType
} from "@fuzzy-waddle/probable-waffle-protocol";

@Component({ selector: "probable-waffle-player-definition", template: "", standalone: true, imports: [] })
export class PlayerDefinitionTestingComponent {}

describe("PlayerDefinitionComponent", () => {
  let component: PlayerDefinitionComponent;
  let fixture: ComponentFixture<PlayerDefinitionComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlayerDefinitionComponent, FontAwesomeTestingModule, FormsModule],
      providers: [
        provideRouter([]),
        { provide: GameInstanceClientService, useValue: gameInstanceClientServiceStub },
        { provide: AuthService, useValue: authServiceStub },
        { provide: CurrentUserProfileService, useValue: currentUserProfileServiceStub },
        { provide: UserInstanceService, useValue: userInstanceServiceStub },
        { provide: AtlasService, useValue: atlasServiceStub },
        {
          provide: AvatarProviderService,
          useValue: {
            getAvatar: () => "https://example.com/avatar.png"
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PlayerDefinitionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("updates player card theme and sends faction change when a faction card is clicked", async () => {
    const client = TestBed.inject(GameInstanceClientService);
    const instance = await client.createGameInstance(
      "Skirmish",
      ProbableWaffleGameInstanceVisibility.Private,
      ProbableWaffleGameInstanceType.Skirmish
    );
    instance.gameMode!.data.map = ProbableWaffleMapEnum.RiverCrossing;
    instance.addPlayer({
      playerNumber: 1,
      playerController: {
        data: {
          userId: authServiceStub.userId,
          playerDefinition: {
            playerType: ProbableWafflePlayerType.Human,
            factionType: undefined,
            player: { playerName: "Host", ready: true }
          }
        }
      }
    } as never);
    client.gameInstance = instance;
    client.currentPlayerNumber = 1;
    const playerChangedSpy = jest.fn().mockResolvedValue(undefined);
    const mutableClient = client as unknown as { playerChanged?: jest.Mock };
    const previousPlayerChanged = mutableClient.playerChanged;
    mutableClient.playerChanged = playerChangedSpy;

    try {
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();

      const root: HTMLElement = fixture.nativeElement;
      expect(root.querySelector(".player-card")?.getAttribute("data-faction-theme")).toBe("random");

      const tivaraInput = root.querySelector<HTMLInputElement>(
        '.faction-card[data-faction-theme="tivara"] input[type="radio"]'
      );
      tivaraInput?.click();
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(root.querySelector(".player-card")?.getAttribute("data-faction-theme")).toBe("tivara");
      expect(playerChangedSpy).toHaveBeenCalledWith(
        "playerController.data.playerDefinition.factionType",
        expect.objectContaining({
          playerNumber: 1,
          playerControllerData: { playerDefinition: { factionType: FactionType.Tivara } }
        })
      );
    } finally {
      mutableClient.playerChanged = previousPlayerChanged;
      client.gameInstance = undefined;
      client.currentPlayerNumber = undefined;
    }
  });
});
