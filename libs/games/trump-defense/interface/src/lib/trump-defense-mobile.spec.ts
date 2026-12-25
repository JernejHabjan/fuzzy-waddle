import { TestBed, type ComponentFixture } from "@angular/core/testing";
import { AppBackService } from "@fuzzy-waddle/platform-game-host/angular/services/app-back.service";
import { appBackServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/app-back.service.stub";
import { GameExitConfirmationService } from "@fuzzy-waddle/platform-game-host/angular/services/game-exit-confirmation.service";
import { gameExitConfirmationStub } from "@fuzzy-waddle/platform-game-host/angular/services/game-exit-confirmation.service.stub";
import type { LevelDefinition } from "@fuzzy-waddle/trump-defense-gameplay";
import level1 from "../assets/trump-defense/levels/level-1.json";
import { loadLevel } from "./asset-paths";
import { ThreeScene } from "./three-scene";
import { TrumpDefenseComponent } from "./trump-defense.component";

jest.mock("./asset-paths", () => ({ loadLevel: jest.fn(), assetUrl: (path: string) => path }));
jest.mock("./game-audio", () => ({
  GameAudio: jest.fn().mockImplementation(() => ({
    startMusic: jest.fn(),
    play: jest.fn(),
    setMuted: jest.fn(),
    pause: jest.fn(),
    resume: jest.fn(),
    stop: jest.fn(),
    updateCameraArea: jest.fn(),
    dispose: jest.fn()
  }))
}));
jest.mock("./three-scene", () => ({
  ThreeScene: jest.fn().mockImplementation(() => ({
    load: jest.fn().mockResolvedValue(undefined),
    sync: jest.fn(),
    render: jest.fn(),
    setShowcase: jest.fn(),
    rotateShowcase: jest.fn(),
    pick: jest.fn().mockReturnValue([8, 8]),
    pan: jest.fn(),
    panByScreenDelta: jest.fn(),
    zoom: jest.fn(),
    dispose: jest.fn()
  }))
}));

function setViewportSize(width: number, height: number): void {
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
  window.dispatchEvent(new Event("resize"));
}

function dispatchPointer(
  target: HTMLElement,
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  init: { pointerId?: number; clientX?: number; clientY?: number }
): void {
  const event = new Event(type, { bubbles: true }) as PointerEvent;
  Object.assign(event, { pointerId: 1, pointerType: "touch", button: 0, clientX: 0, clientY: 0, ...init });
  target.dispatchEvent(event);
}

describe("TrumpDefenseComponent mobile support", () => {
  let fixture: ComponentFixture<TrumpDefenseComponent>;

  beforeEach(async () => {
    setViewportSize(844, 390);
    jest.mocked(loadLevel).mockResolvedValue(level1 as unknown as LevelDefinition);
    await TestBed.configureTestingModule({
      imports: [TrumpDefenseComponent],
      providers: [
        { provide: AppBackService, useValue: appBackServiceStub },
        { provide: GameExitConfirmationService, useValue: gameExitConfirmationStub }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(TrumpDefenseComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    setViewportSize(1024, 768);
  });

  async function enterPlaying(): Promise<void> {
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(".td-level-choice")?.click();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await fixture.whenStable();
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(".td-tutorial-skip")?.click();
    fixture.detectChanges();
  }

  it("prompts mobile portrait users to rotate to landscape and hides once rotated or dismissed", () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".td-rotate-prompt")).toBeNull();

    setViewportSize(390, 844);
    fixture.detectChanges();
    expect(root.querySelector(".td-rotate-prompt")?.textContent).toContain("ROTATE TO LANDSCAPE");

    root.querySelector<HTMLButtonElement>(".td-rotate-dismiss")?.click();
    fixture.detectChanges();
    expect(root.querySelector(".td-rotate-prompt")).toBeNull();

    setViewportSize(844, 390);
    fixture.detectChanges();
    setViewportSize(390, 844);
    fixture.detectChanges();
    expect(root.querySelector(".td-rotate-prompt")).not.toBeNull();

    setViewportSize(844, 390);
    fixture.detectChanges();
    expect(root.querySelector(".td-rotate-prompt")).toBeNull();
  });

  it("supports drag-to-pan and pinch-to-zoom without triggering accidental tile selection", async () => {
    await enterPlaying();
    const scene = jest.mocked(ThreeScene).mock.results.at(-1)?.value as jest.Mocked<ThreeScene>;
    const viewport = (fixture.nativeElement as HTMLElement).querySelector(".td-viewport") as HTMLElement;

    dispatchPointer(viewport, "pointerdown", { pointerId: 1, clientX: 100, clientY: 100 });
    dispatchPointer(viewport, "pointermove", { pointerId: 1, clientX: 140, clientY: 120 });
    dispatchPointer(viewport, "pointerup", { pointerId: 1, clientX: 140, clientY: 120 });

    expect(scene.panByScreenDelta).toHaveBeenCalledWith(40, 20);
    expect(scene.pick).not.toHaveBeenCalled();

    dispatchPointer(viewport, "pointerdown", { pointerId: 1, clientX: 100, clientY: 100 });
    dispatchPointer(viewport, "pointerdown", { pointerId: 2, clientX: 200, clientY: 100 });
    dispatchPointer(viewport, "pointermove", { pointerId: 2, clientX: 260, clientY: 100 });
    dispatchPointer(viewport, "pointerup", { pointerId: 2, clientX: 260, clientY: 100 });
    dispatchPointer(viewport, "pointerup", { pointerId: 1, clientX: 100, clientY: 100 });

    expect(scene.zoom).toHaveBeenCalled();
    expect(scene.pick).not.toHaveBeenCalled();
  });

  it("shows clear HUD selection feedback and tucks the title bar while in stage phases", async () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".td-game")?.classList.contains("td-in-stage")).toBe(false);

    await enterPlaying();
    expect(root.querySelector(".td-game")?.classList.contains("td-in-stage")).toBe(true);
    expect(root.querySelector(".td-selection-status")).toBeNull();

    const viewport = root.querySelector(".td-viewport") as HTMLElement;
    dispatchPointer(viewport, "pointerdown", { clientX: 100, clientY: 100 });
    dispatchPointer(viewport, "pointerup", { clientX: 100, clientY: 100 });
    fixture.detectChanges();

    expect(root.querySelector(".td-selection-status")?.textContent).toContain("Build site selected");
    const cannon = Array.from(root.querySelectorAll<HTMLButtonElement>(".td-controls button")).find((button) =>
      button.textContent?.includes("Cannon")
    );
    expect(cannon?.classList.contains("td-action-ready")).toBe(true);

    cannon?.click();
    fixture.detectChanges();
    expect(root.querySelector(".td-selection-status")?.textContent).toContain("Cannon Lv.1");
  });
});
