import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { ResourceType, type ObserverPlayerOverview } from "@fuzzy-waddle/probable-waffle-protocol";
import { AtlasSpriteComponent } from "../../components/atlas-sprite/atlas-sprite.component";

const views = [
  { id: "production", label: "Production" },
  { id: "army", label: "Army" }
] as const;

@Component({
  selector: "probable-waffle-observer-overview",
  imports: [AtlasSpriteComponent, NgTemplateOutlet],
  templateUrl: "./observer-overview.component.html",
  styleUrl: "./observer-overview.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[class.replay]": "replay()" }
})
export class ObserverOverviewComponent {
  readonly players = input.required<readonly ObserverPlayerOverview[]>();
  readonly replay = input(false);

  protected readonly views = views;
  protected readonly selected = signal<(typeof views)[number]["id"]>("production");
  protected readonly resources = [
    { type: ResourceType.Food, label: "Food" },
    { type: ResourceType.Wood, label: "Wood" },
    { type: ResourceType.Stone, label: "Stone" },
    { type: ResourceType.Minerals, label: "Minerals" }
  ];

  protected cssColor(color: number): string {
    return `#${color.toString(16).padStart(6, "0")}`;
  }

  protected handleTabKey(event: KeyboardEvent): void {
    const index = this.views.findIndex((view) => view.id === this.selected());
    const last = this.views.length - 1;
    const destinations: Partial<Record<string, number>> = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last
    };
    const next = destinations[event.key];
    if (typeof next !== "number") return;
    const target = this.views[next]!;
    event.preventDefault();
    this.selected.set(target.id);
    (event.currentTarget as HTMLElement).querySelector<HTMLElement>(`[id="observer-tab-${target.id}"]`)?.focus();
  }
}
