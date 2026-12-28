import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideZonelessChangeDetection } from "@angular/core";
import { FactionType } from "@fuzzy-waddle/probable-waffle-protocol";
import { AtlasService } from "../../../services/atlas/atlas.service";
import { atlasServiceStub } from "../../../services/atlas/atlas.service.stub";
import { FactionSelectorComponent } from "./faction-selector.component";

describe("FactionSelectorComponent", () => {
  let fixture: ComponentFixture<FactionSelectorComponent>;
  let component: FactionSelectorComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FactionSelectorComponent],
      providers: [provideZonelessChangeDetection(), { provide: AtlasService, useValue: atlasServiceStub }]
    }).compileComponents();

    fixture = TestBed.createComponent(FactionSelectorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("renders Random, Tivara, and Skaduwee cards and emits when a faction is selected", async () => {
    const emitted: (FactionType | null)[] = [];
    component.factionChange.subscribe((value) => emitted.push(value));

    const root: HTMLElement = fixture.nativeElement;
    const cards = [...root.querySelectorAll<HTMLLabelElement>(".faction-card")];
    expect(cards.map((card) => card.getAttribute("data-faction-theme"))).toEqual(["random", "tivara", "skaduwee"]);

    const tivaraRadio = cards[1]?.querySelector<HTMLInputElement>('input[type="radio"]');
    tivaraRadio?.click();
    await fixture.whenStable();

    expect(emitted).toEqual([FactionType.Tivara]);
  });

  it("shows the spotlight with signature units in showcase variant and hides it in compact variant", async () => {
    fixture.componentRef.setInput("selectedFaction", FactionType.Skaduwee);
    fixture.componentRef.setInput("variant", "showcase");
    await fixture.whenStable();

    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector(".faction-selector")?.getAttribute("data-selected-theme")).toBe("skaduwee");
    expect(root.querySelector(".faction-spotlight")?.textContent).toContain("Shadow Frost & Swift Dominion");
    expect(root.querySelectorAll(".faction-spotlight__unit").length).toBe(3);

    fixture.componentRef.setInput("variant", "compact");
    await fixture.whenStable();
    expect(root.querySelector(".faction-spotlight")).toBeNull();
  });

  it("prevents faction changes when disabled", async () => {
    const emitted: (FactionType | null)[] = [];
    component.factionChange.subscribe((value) => emitted.push(value));

    fixture.componentRef.setInput("disabled", true);
    await fixture.whenStable();

    const root: HTMLElement = fixture.nativeElement;
    const skaduweeRadio = root.querySelector<HTMLInputElement>(
      '.faction-card[data-faction-theme="skaduwee"] input[type="radio"]'
    );
    expect(skaduweeRadio?.disabled).toBe(true);
    skaduweeRadio?.click();
    await fixture.whenStable();

    expect(emitted).toEqual([]);
  });
});
