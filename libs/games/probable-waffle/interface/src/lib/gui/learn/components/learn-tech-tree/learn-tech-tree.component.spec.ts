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
});
