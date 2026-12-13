import { EventEmitter } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import {
  type AllScenesEventData,
  type DebugToolsState,
  ObjectNames,
  ProbableWafflePlayerType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleCommunicatorService } from "../../communicators/probable-waffle-communicator.service";
import { DebugToolsPanelComponent } from "./debug-tools-panel.component";

function createState(overrides: Partial<DebugToolsState> = {}): DebugToolsState {
  return {
    ready: true,
    cheatsAllowed: true,
    cheatsDisabledReason: null,
    isCampaign: false,
    players: [
      {
        playerNumber: 1,
        label: "P1 · Hero (Human)",
        playerType: ProbableWafflePlayerType.Human,
        colorHex: "#3b82f6",
        defeated: false
      },
      {
        playerNumber: 2,
        label: "P2 · Bot (AI)",
        playerType: ProbableWafflePlayerType.AI,
        colorHex: "#ef4444",
        defeated: false
      }
    ],
    targetPlayerNumber: 1,
    selectedActorCount: 2,
    mapVisionEnabled: false,
    fastProductionEnabled: false,
    noCooldownsEnabled: false,
    actorBoundsEnabled: false,
    navigationDebugEnabled: false,
    campaignPanelVisible: false,
    weatherPreview: "scheduled",
    cursorMode: { kind: "none" },
    spawnOptions: [{ actorName: ObjectNames.GeneralWarrior, displayName: "General Warrior" }],
    ai: {
      enabled: false,
      selectedPlayerNumber: 2,
      category: "overview",
      historyOffset: 0,
      historyLength: 3,
      headline: "Expand economy",
      lines: ["line-1", "line-2"]
    },
    ...overrides
  };
}

describe("DebugToolsPanelComponent", () => {
  let allScenes: EventEmitter<AllScenesEventData>;
  let emitted: AllScenesEventData[];

  beforeEach(async () => {
    allScenes = new EventEmitter<AllScenesEventData>();
    emitted = [];
    allScenes.subscribe((event) => emitted.push(event));

    await TestBed.configureTestingModule({
      imports: [DebugToolsPanelComponent],
      providers: [
        {
          provide: ProbableWaffleCommunicatorService,
          useValue: { allScenes }
        }
      ]
    }).compileComponents();
  });

  it("requests initial state on init and toggles open with F8", () => {
    const fixture = TestBed.createComponent(DebugToolsPanelComponent);
    fixture.detectChanges();

    expect(emitted.some((event) => event.name === "debug-tools.request-state")).toBe(true);
    expect(fixture.nativeElement.querySelector(".debug-tools-drawer")).toBeNull();

    window.dispatchEvent(new KeyboardEvent("keydown", { code: "F8" }));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector(".debug-tools-drawer")).not.toBeNull();
  });

  it("emits typed debug commands for economy cheats and overlay checkboxes", () => {
    const fixture = TestBed.createComponent(DebugToolsPanelComponent);
    fixture.detectChanges();
    allScenes.emit({ name: "debug-tools.state", data: createState() });

    const toggleButton: HTMLButtonElement = fixture.nativeElement.querySelector(".debug-tools-toggle");
    toggleButton.click();
    fixture.detectChanges();

    const buttons = [...fixture.nativeElement.querySelectorAll(".debug-tools-btn")] as HTMLButtonElement[];
    const mapVisionButton = buttons.find((button) => button.textContent?.includes("Map Vision"));
    mapVisionButton?.click();

    expect(emitted).toContainEqual({
      name: "debug-tools.command",
      data: { type: "toggle-map-vision", enabled: true }
    });

    const checkboxes = [...fixture.nativeElement.querySelectorAll("input[type='checkbox']")] as HTMLInputElement[];
    checkboxes[0].checked = true;
    checkboxes[0].dispatchEvent(new Event("change"));

    expect(emitted).toContainEqual({
      name: "debug-tools.command",
      data: { type: "toggle-actor-bounds", enabled: true }
    });
  });

  it("suppresses Phaser hotkeys while focusing the spawn search input and restores on blur", () => {
    const fixture = TestBed.createComponent(DebugToolsPanelComponent);
    fixture.detectChanges();
    allScenes.emit({ name: "debug-tools.state", data: createState() });

    (fixture.nativeElement.querySelector(".debug-tools-toggle") as HTMLButtonElement).click();
    fixture.detectChanges();

    const tabs = [...fixture.nativeElement.querySelectorAll(".debug-tools-tab")] as HTMLButtonElement[];
    tabs[1].click();
    fixture.detectChanges();

    const searchInput: HTMLInputElement = fixture.nativeElement.querySelector(".debug-tools-input");
    searchInput.dispatchEvent(new Event("focus"));
    expect(emitted).toContainEqual({ name: "external-modal-opened" });

    searchInput.dispatchEvent(new Event("blur"));
    expect(emitted).toContainEqual({ name: "external-modal-closed" });
  });
});
