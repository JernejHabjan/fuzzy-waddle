import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import { FactionType, getDefaultTeamColorForFaction } from "@fuzzy-waddle/probable-waffle-protocol";
import { AtlasSpriteComponent } from "../../../components/atlas-sprite/atlas-sprite.component";
import { FACTION_PRESENTATIONS, getFactionPresentation } from "./faction-presentation";

let nextFactionGroupId = 0;

@Component({
  selector: "probable-waffle-faction-selector",
  templateUrl: "./faction-selector.component.html",
  styleUrl: "./faction-selector.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AtlasSpriteComponent]
})
export class FactionSelectorComponent {
  readonly selectedFaction = input<FactionType | null | undefined>(null);
  readonly variant = input<"showcase" | "compact">("showcase");
  readonly disabled = input<boolean>(false);
  readonly ariaLabel = input<string>("Faction");

  readonly factionChange = output<FactionType | null>();

  protected readonly options = FACTION_PRESENTATIONS;
  protected readonly groupName = `pw-faction-selector-${++nextFactionGroupId}`;

  protected readonly normalizedSelection = computed<FactionType | null>(() => this.selectedFaction() ?? null);
  protected readonly selectedPresentation = computed(() => getFactionPresentation(this.normalizedSelection()));

  protected readonly tivaraTeamColor = getDefaultTeamColorForFaction(FactionType.Tivara);
  protected readonly skaduweeTeamColor = getDefaultTeamColorForFaction(FactionType.Skaduwee);

  protected getFactionTeamColor(value: FactionType | null): number {
    return getDefaultTeamColorForFaction(value);
  }

  protected isSelected(value: FactionType | null): boolean {
    return this.normalizedSelection() === value;
  }

  protected selectFaction(value: FactionType | null): void {
    if (this.disabled() || this.isSelected(value)) {
      return;
    }
    this.factionChange.emit(value);
  }
}
