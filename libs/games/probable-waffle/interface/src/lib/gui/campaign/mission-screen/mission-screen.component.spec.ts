import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap, provideRouter } from "@angular/router";
import { MissionScreenComponent } from "./mission-screen.component";
import { CampaignLaunchService } from "../campaign-launch.service";
import { CampaignLaunchServiceStub } from "../campaign-launch.service.stub";
import { CampaignProfileService } from "../campaign-profile.service";
import { CampaignProfileServiceStub } from "../campaign-profile.service.stub";
import { GameSaveService } from "../../../services/game-save/game-save.service";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { of } from "rxjs";

describe("MissionScreenComponent", () => {
  let fixture: ComponentFixture<MissionScreenComponent>;
  let hasContinueSave = false;
  const gameSaveService = {
    continueCampaignMission: async () => (hasContinueSave ? {} : undefined)
  };

  beforeEach(async () => {
    hasContinueSave = false;
    await TestBed.configureTestingModule({
      imports: [MissionScreenComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ chapterId: "prologue", missionId: "dreams" }) },
            paramMap: of(convertToParamMap({ chapterId: "prologue", missionId: "dreams" }))
          }
        },
        { provide: CampaignLaunchService, useValue: new CampaignLaunchServiceStub() },
        { provide: CampaignProfileService, useValue: new CampaignProfileServiceStub() },
        { provide: GameSaveService, useValue: gameSaveService },
        { provide: GameInstanceClientService, useValue: { loadSavedGameData: async () => undefined } },
        { provide: AuthService, useValue: { isAuthenticated: false } },
        { provide: ServerHealthService, useValue: { serverAvailable: false } }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(MissionScreenComponent);
    fixture.detectChanges();
  });

  it("shows the selected mission briefing and an available start action", async () => {
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Dreams");
    expect(fixture.nativeElement.textContent).toContain("Start Mission");
  });

  it("keeps the fresh-start action available when a mission save exists", async () => {
    hasContinueSave = true;
    await fixture.componentInstance.ngOnInit();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain("Continue");
    expect(fixture.nativeElement.textContent).toContain("Load Game");
    expect(fixture.nativeElement.textContent).toContain("Start Fresh");
  });

  it("shows difficulty, owned progression, loadout, and discovery states before launch", async () => {
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain("Run Setup");
    expect(fixture.nativeElement.textContent).toContain("campaign-crystal");
    expect(fixture.nativeElement.textContent).toContain("Create Primary Loadout");
    expect(fixture.nativeElement.textContent).toContain("No prior discoveries");
  });
});
