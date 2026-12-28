import { ChangeDetectionStrategy, Component, computed, inject, type OnInit, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import {
  type Attribution,
  type AttributionFilterScope,
  filterAttributionsByGame,
  GAME_CREDIT_SCOPES,
  groupAttributionsByType
} from "@fuzzy-waddle/platform-game-host/angular/components/credits/attribution";

@Component({
  selector: "fuzzy-waddle-attribution",
  imports: [HomeNavComponent],
  templateUrl: "./attribution.component.html",
  styleUrl: "./attribution.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: AngularHost.contentFlexFullHeight
})
export class AttributionComponent implements OnInit {
  private readonly httpClient = inject(HttpClient);

  protected readonly scopes = GAME_CREDIT_SCOPES;
  protected readonly allAttributions = signal<Attribution[]>([]);
  protected readonly selectedScope = signal<AttributionFilterScope>("all");

  protected readonly filteredAttributions = computed(() =>
    filterAttributionsByGame(this.allAttributions(), this.selectedScope(), false)
  );

  protected readonly groupedAttributions = computed(() => groupAttributionsByType(this.filteredAttributions()));

  ngOnInit(): void {
    this.httpClient.get<Attribution[]>("assets/general/attributions.json").subscribe((attributions) => {
      this.allAttributions.set(attributions);
    });
  }

  protected selectScope(scope: AttributionFilterScope): void {
    this.selectedScope.set(scope);
  }

  protected countForScope(scope: AttributionFilterScope): number {
    return filterAttributionsByGame(this.allAttributions(), scope, false).length;
  }
}
