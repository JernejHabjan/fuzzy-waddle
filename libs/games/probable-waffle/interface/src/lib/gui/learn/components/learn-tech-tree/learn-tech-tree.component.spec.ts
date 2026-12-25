import { ComponentFixture, TestBed } from "@angular/core/testing";
import { FactionType, ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { AtlasService } from "../../../../services/atlas/atlas.service";
import { atlasServiceStub } from "../../../../services/atlas/atlas.service.stub";
import { LearnCatalogService } from "../../services/learn-catalog.service";
import { LearnTechTreeComponent } from "./learn-tech-tree.component";

describe("LearnTechTreeComponent", () => {
  let fixture: ComponentFixture<LearnTechTreeComponent>;
  let component: LearnTechTreeComponent;
  let catalogService: LearnCatalogService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LearnTechTreeComponent],
      providers: [{ provide: AtlasService, useValue: atlasServiceStub }]
    }).compileComponents();

    catalogService = TestBed.inject(LearnCatalogService);
    fixture = TestBed.createComponent(LearnTechTreeComponent);
    component = fixture.componentInstance;

    const catalog = catalogService.getCatalog();
    const tivara = catalogService.getFaction(FactionType.Tivara)!;
    fixture.componentRef.setInput("faction", tivara);
    fixture.componentRef.setInput("catalog", catalog);
    fixture.componentRef.setInput("selectedActorId", ObjectNames.AnkGuard);
    fixture.detectChanges();
  });

  it("renders tech tree tiers and highlights unlocked downstream buildings", () => {
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain("Sandhold");
    expect(host.textContent).toContain("Ank Guard");
    expect(host.textContent).toContain("Hall of Echoing Rites");

    expect(host.querySelector(".tech-node.is-selected")?.textContent).toContain("Ank Guard");
    const unlockedNodes = Array.from(host.querySelectorAll(".tech-node.is-unlock")).map((el) => el.textContent ?? "");
    expect(unlockedNodes.some((text) => text.includes("Hall of Echoing Rites"))).toBe(true);
    expect(host.querySelectorAll(".tree-branch.edge-unlock").length).toBeGreaterThanOrEqual(2);
  });

  it("filters nodes by branch and emits selectActor when clicking a unit chip", () => {
    const host: HTMLElement = fixture.nativeElement;
    const defenseButton = Array.from(host.querySelectorAll<HTMLButtonElement>(".branch-btn")).find((btn) =>
      btn.textContent?.includes("Defense")
    );
    defenseButton?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain("Watch Tower");
    expect(host.textContent).toContain("Wooden Defenses");
    expect(host.textContent).toContain("Stone Defenses");
    expect(host.textContent).not.toContain("Upgrades to Stone Fortifications");
    expect(host.textContent).not.toContain("Sandhold");

    const allButton = Array.from(host.querySelectorAll<HTMLButtonElement>(".branch-btn")).find((btn) =>
      btn.textContent?.includes("All Branches")
    );
    allButton?.click();
    fixture.detectChanges();

    const emitted: ObjectNames[] = [];
    component.selectActor.subscribe((id) => emitted.push(id));

    const unitChip = host.querySelector<HTMLButtonElement>(".node-unit-chip");
    unitChip?.click();

    expect(emitted.length).toBe(1);
  });

  it("supports zooming via toolbar buttons/wheel and panning via pointer drag", () => {
    const host: HTMLElement = fixture.nativeElement;
    const resetBtn = host.querySelector<HTMLButtonElement>(".zoom-reset-btn");
    const zoomInBtn = host.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]');
    const viewport = host.querySelector<HTMLElement>(".tree-canvas-viewport");
    const stage = host.querySelector<HTMLElement>(".tree-canvas-stage");

    expect(resetBtn?.textContent?.trim()).toBe("85%");

    zoomInBtn?.click();
    fixture.detectChanges();
    expect(resetBtn?.textContent?.trim()).toBe("100%");

    viewport?.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, cancelable: true }));
    fixture.detectChanges();
    expect(resetBtn?.textContent?.trim()).toBe("90%");

    viewport?.dispatchEvent(new MouseEvent("pointerdown", { button: 0, clientX: 100, clientY: 100 }));
    viewport?.dispatchEvent(new MouseEvent("pointermove", { clientX: 140, clientY: 125 }));
    viewport?.dispatchEvent(new MouseEvent("pointerup", { clientX: 140, clientY: 125 }));
    fixture.detectChanges();
    expect(stage?.style.transform).toContain("translate(40px, 25px)");

    resetBtn?.click();
    fixture.detectChanges();
    expect(resetBtn?.textContent?.trim()).toBe("85%");
    expect(stage?.style.transform).toContain("translate(0px, 0px)");

    // Horizontal wheel (deltaY === 0) must not change zoom
    viewport?.dispatchEvent(new WheelEvent("wheel", { deltaY: 0, deltaX: 50, cancelable: true }));
    fixture.detectChanges();
    expect(resetBtn?.textContent?.trim()).toBe("85%");

    // Switching branch resets pan and zoom via linkedSignal
    zoomInBtn?.click();
    fixture.detectChanges();
    expect(resetBtn?.textContent?.trim()).toBe("100%");
    const militaryButton = Array.from(host.querySelectorAll<HTMLButtonElement>(".branch-btn")).find((btn) =>
      btn.textContent?.includes("Military")
    );
    militaryButton?.click();
    fixture.detectChanges();
    expect(host.querySelector<HTMLButtonElement>(".zoom-reset-btn")?.textContent?.trim()).toBe("85%");
  });

  it("clears stale mouse drag state when the primary button is released outside the viewport", () => {
    const host: HTMLElement = fixture.nativeElement;
    const viewport = host.querySelector<HTMLElement>(".tree-canvas-viewport");
    const emitted: ObjectNames[] = [];
    component.selectActor.subscribe((id) => emitted.push(id));

    const pointerDown = new MouseEvent("pointerdown", { button: 0, buttons: 1, clientX: 100, clientY: 100 });
    Object.defineProperty(pointerDown, "pointerId", { value: 1 });
    Object.defineProperty(pointerDown, "pointerType", { value: "mouse" });
    viewport?.dispatchEvent(pointerDown);

    // Simulate mouse moving back over the canvas after releasing the button outside the viewport
    const hoverMove = new MouseEvent("pointermove", { buttons: 0, clientX: 160, clientY: 160 });
    Object.defineProperty(hoverMove, "pointerId", { value: 1 });
    Object.defineProperty(hoverMove, "pointerType", { value: "mouse" });
    viewport?.dispatchEvent(hoverMove);
    fixture.detectChanges();

    const trigger = host.querySelector<HTMLButtonElement>(".tech-node-trigger");
    trigger?.click();
    expect(emitted.length).toBe(1);
  });

  it("pans smoothly when dragging starts on a card button and suppresses the trailing click", () => {
    const host: HTMLElement = fixture.nativeElement;
    const stage = host.querySelector<HTMLElement>(".tree-canvas-stage");
    const sandholdButton = Array.from(host.querySelectorAll<HTMLButtonElement>(".tech-node-trigger")).find((btn) =>
      btn.textContent?.includes("Sandhold")
    );
    expect(sandholdButton).toBeTruthy();

    const emitted: ObjectNames[] = [];
    component.selectActor.subscribe((id) => emitted.push(id));

    const pointerDown = new MouseEvent("pointerdown", { button: 0, buttons: 1, clientX: 120, clientY: 120, bubbles: true });
    Object.defineProperty(pointerDown, "pointerId", { value: 2 });
    Object.defineProperty(pointerDown, "pointerType", { value: "mouse" });
    sandholdButton!.dispatchEvent(pointerDown);

    // Simulate pointer capture dropping mid-drag while the user continues moving across the window
    const lostCapture = new MouseEvent("lostpointercapture", { bubbles: false });
    Object.defineProperty(lostCapture, "pointerId", { value: 2 });
    host.querySelector<HTMLElement>(".tree-canvas-viewport")!.dispatchEvent(lostCapture);

    const pointerMove = new MouseEvent("pointermove", { buttons: 1, clientX: 180, clientY: 155, cancelable: true });
    Object.defineProperty(pointerMove, "pointerId", { value: 2 });
    Object.defineProperty(pointerMove, "pointerType", { value: "mouse" });
    window.dispatchEvent(pointerMove);
    fixture.detectChanges();

    expect(stage?.style.transform).toContain("translate(60px, 35px)");

    const pointerUp = new MouseEvent("pointerup", { button: 0, buttons: 0, clientX: 180, clientY: 155 });
    Object.defineProperty(pointerUp, "pointerId", { value: 2 });
    Object.defineProperty(pointerUp, "pointerType", { value: "mouse" });
    window.dispatchEvent(pointerUp);

    sandholdButton!.click();
    expect(emitted).toHaveLength(0);
  });
});
