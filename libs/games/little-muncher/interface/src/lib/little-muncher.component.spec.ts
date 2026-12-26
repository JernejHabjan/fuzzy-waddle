import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute } from "@angular/router";

import { LittleMuncherComponent } from "./little-muncher.component";
import { SpectateService } from "./home/spectate/spectate.service";
import { spectateServiceStub } from "./home/spectate/spectate.service.stub";
import { FontAwesomeTestingModule } from "@fortawesome/angular-fontawesome/testing";
import { GameInstanceClientService } from "./main/communicators/game-instance-client.service";
import { gameInstanceClientServiceStub } from "./main/communicators/game-instance-client.service.stub";
import { MainComponent } from "./main/main.component";
import { HomeComponent } from "./home/home.component";
import { MainTestingComponent } from "./main/main.component.spec";
import { HomeTestingComponent } from "./home/home.component.spec";
import { UserInstanceService } from "@fuzzy-waddle/platform-identity/client/profile/user-instance.service";
import { userInstanceServiceStub } from "@fuzzy-waddle/platform-identity/client/profile/user-instance.service.stub";

jest.mock("@fuzzy-waddle/little-muncher-gameplay/const/game-config", () => ({
  littleMuncherGameConfig: {}
}));

function setViewportSize(width: number, height: number): void {
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
  window.dispatchEvent(new Event("resize"));
}

describe("LittleMuncherComponent", () => {
  let component: LittleMuncherComponent;
  let fixture: ComponentFixture<LittleMuncherComponent>;

  beforeEach(async () => {
    setViewportSize(1024, 768);
    await TestBed.configureTestingModule({
      imports: [LittleMuncherComponent, FontAwesomeTestingModule],
      providers: [
        { provide: UserInstanceService, useValue: userInstanceServiceStub },
        { provide: GameInstanceClientService, useValue: gameInstanceClientServiceStub },
        { provide: SpectateService, useValue: spectateServiceStub },
        { provide: ActivatedRoute, useValue: {} }
      ]
    })
      .overrideComponent(LittleMuncherComponent, {
        remove: {
          imports: [MainComponent, HomeComponent]
        },
        add: {
          imports: [MainTestingComponent, HomeTestingComponent]
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(LittleMuncherComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    setViewportSize(1024, 768);
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("prompts mobile landscape users to rotate to portrait and hides once rotated or dismissed", () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".lm-rotate-prompt")).toBeNull();

    setViewportSize(844, 390);
    fixture.detectChanges();
    expect(root.querySelector(".lm-rotate-prompt")?.textContent).toContain("Rotate to portrait");

    root.querySelector<HTMLButtonElement>(".lm-rotate-dismiss")?.click();
    fixture.detectChanges();
    expect(root.querySelector(".lm-rotate-prompt")).toBeNull();

    setViewportSize(390, 844);
    fixture.detectChanges();
    setViewportSize(844, 390);
    fixture.detectChanges();
    expect(root.querySelector(".lm-rotate-prompt")).not.toBeNull();

    setViewportSize(390, 844);
    fixture.detectChanges();
    expect(root.querySelector(".lm-rotate-prompt")).toBeNull();
  });
});
