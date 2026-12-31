import { TestBed } from "@angular/core/testing";
import type { ObserverPlayerOverview } from "@fuzzy-waddle/probable-waffle-protocol";
import { AtlasService } from "../../services/atlas/atlas.service";
import { atlasServiceStub } from "../../services/atlas/atlas.service.stub";
import { ObserverOverviewComponent } from "./observer-overview.component";

it("keeps every economy row visible while switching the companion between production and army", async () => {
  await TestBed.configureTestingModule({
    imports: [ObserverOverviewComponent],
    providers: [{ provide: AtlasService, useValue: atlasServiceStub }]
  }).compileComponents();
  const fixture = TestBed.createComponent(ObserverOverviewComponent);
  const players: ObserverPlayerOverview[] = [
    {
      playerNumber: 1,
      name: "First player",
      color: 0x2563eb,
      resources: { food: 55, wood: 44, stone: 33, minerals: 22 },
      supply: { used: 5, capacity: 100 },
      production: [
        {
          id: "worker",
          kind: "unit",
          name: "Worker",
          progress: [60, 25],
          queued: 2,
          icon: { key: "gui", frame: "worker.png" }
        },
        { id: "spell", kind: "spell research", name: "Firestorm", progress: [] }
      ],
      army: [{ id: "worker", name: "Worker", count: 5 }]
    },
    {
      playerNumber: 2,
      name: "Second player",
      color: 0x4dbd33,
      resources: { food: 65, wood: 54, stone: 43, minerals: 32 },
      supply: { used: 6, capacity: 12 },
      production: [],
      army: []
    }
  ];
  fixture.componentRef.setInput("players", players);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const economy = host.querySelector(".economy")!;
  expect(economy.textContent).toContain("5/100");
  expect(economy.textContent).toContain("6/12");
  const details = host.querySelector(".details")!;
  expect(details.textContent).toContain("60%");
  expect(details.textContent).toContain("25%");
  expect(details.textContent).toContain("2 queued");
  expect(details.textContent).toContain("spell research");
  expect(details.textContent).not.toContain("1 queued");
  expect(details.querySelector("fuzzy-waddle-atlas-sprite")).not.toBeNull();

  const productionTab = host.querySelector<HTMLButtonElement>("#observer-tab-production")!;
  productionTab.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  fixture.detectChanges();

  expect(host.querySelector(".economy")).toBe(economy);
  expect(host.querySelector("#observer-tab-army")?.getAttribute("aria-selected")).toBe("true");
  expect(details.textContent).toContain("Worker");
  expect(details.textContent).toContain("5");
  expect(details.textContent).not.toContain("Firestorm");
});
