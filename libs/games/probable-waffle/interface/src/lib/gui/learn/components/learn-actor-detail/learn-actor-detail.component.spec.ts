import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { AtlasService } from "../../../../services/atlas/atlas.service";
import { atlasServiceStub } from "../../../../services/atlas/atlas.service.stub";
import { LearnCatalogService } from "../../services/learn-catalog.service";
import { LearnActorDetailComponent } from "./learn-actor-detail.component";

describe("LearnActorDetailComponent", () => {
  let fixture: ComponentFixture<LearnActorDetailComponent>;
  let component: LearnActorDetailComponent;
  let catalogService: LearnCatalogService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LearnActorDetailComponent],
      providers: [{ provide: AtlasService, useValue: atlasServiceStub }]
    }).compileComponents();

    catalogService = TestBed.inject(LearnCatalogService);
    fixture = TestBed.createComponent(LearnActorDetailComponent);
    component = fixture.componentInstance;
  });

  it("displays unit stats, updates stats when switching rank levels, and emits selectActor on link click", () => {
    const catalog = catalogService.getCatalog();
    const mauler = catalog.actorsById[ObjectNames.TivaraMacemanMale]!;

    fixture.componentRef.setInput("actor", mauler);
    fixture.componentRef.setInput("catalog", catalog);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain("Anubian Mauler");
    expect(host.textContent).toContain("150");
    expect(host.textContent).toContain("Strong Against");
    expect(host.textContent).toContain("Weak Against");

    const level3Button = Array.from(host.querySelectorAll<HTMLButtonElement>(".level-btn")).find((btn) =>
      btn.textContent?.includes("Lv 3")
    );
    expect(level3Button).toBeTruthy();
    level3Button?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain("280");
    expect(host.textContent).toContain("11");

    const emitted: ObjectNames[] = [];
    component.selectActor.subscribe((id) => emitted.push(id));

    const firstActorChip = host.querySelector<HTMLButtonElement>(".actor-chip");
    expect(firstActorChip).toBeTruthy();
    firstActorChip?.click();

    expect(emitted.length).toBe(1);
  });

  it("displays building production units and research upgrades", () => {
    const catalog = catalogService.getCatalog();
    const ankGuard = catalog.actorsById[ObjectNames.AnkGuard]!;

    fixture.componentRef.setInput("actor", ankGuard);
    fixture.componentRef.setInput("catalog", catalog);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain("Ank Guard");
    expect(host.textContent).toContain("Trains Units");
    expect(host.textContent).toContain("Anubian Mauler");
    expect(host.textContent).toContain("Researches Upgrades & Abilities");
    expect(host.textContent).toContain("Firestorm");
  });
});
