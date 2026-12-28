import { ChangeDetectionStrategy, Component, computed, inject, input, type OnInit, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { ActivatedRoute } from "@angular/router";
import { AngularHost } from "../../consts";
import { AppBackService } from "../../services/app-back.service";
import {
  type Attribution,
  type AttributionFilterScope,
  filterAttributionsByGame,
  GAME_CREDIT_SCOPES,
  groupAttributionsByType
} from "./attribution";

@Component({
  selector: "fuzzy-waddle-credits",
  templateUrl: "./credits.component.html",
  styleUrl: "./credits.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: AngularHost.contentFlexFullHeight
})
export class CreditsComponent implements OnInit {
  private readonly httpClient = inject(HttpClient);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly appBackService = inject(AppBackService);

  readonly gameScope = input<AttributionFilterScope | null>(null);
  readonly includeShared = input<boolean>(true);
  readonly heading = input<string | null>(null);

  protected readonly scopes = GAME_CREDIT_SCOPES;
  protected readonly allAttributions = signal<Attribution[]>([]);
  protected readonly selectedScope = signal<AttributionFilterScope>("all");

  protected readonly lockedScope = computed<AttributionFilterScope | null>(() => {
    const fromInput = this.gameScope();
    if (fromInput && fromInput !== "all") return fromInput;
    const fromRoute = this.route?.snapshot.data?.["gameScope"] as AttributionFilterScope | undefined;
    if (fromRoute && fromRoute !== "all") return fromRoute;
    return null;
  });

  protected readonly effectiveTitle = computed(() => {
    const fromInput = this.heading();
    if (fromInput) return fromInput;
    const fromRoute = this.route?.snapshot.data?.["title"] as string | undefined;
    if (fromRoute) return fromRoute;
    const locked = this.lockedScope();
    if (!locked) return "Attributions & Credits";
    const found = GAME_CREDIT_SCOPES.find((s) => s.id === locked);
    return found ? `${found.label} — Credits` : "Credits";
  });

  protected readonly filteredAttributions = computed(() => {
    const locked = this.lockedScope();
    if (locked) {
      const includeSharedRoute = this.route?.snapshot.data?.["includeShared"] as boolean | undefined;
      return filterAttributionsByGame(this.allAttributions(), locked, includeSharedRoute ?? this.includeShared());
    }
    return filterAttributionsByGame(this.allAttributions(), this.selectedScope(), false);
  });

  protected readonly groupedAttributions = computed(() => groupAttributionsByType(this.filteredAttributions()));

  ngOnInit(): void {
    this.httpClient.get<Attribution[]>("assets/general/attributions.json").subscribe((entries) => {
      this.allAttributions.set(entries);
    });
  }

  protected selectScope(scope: AttributionFilterScope): void {
    this.selectedScope.set(scope);
  }

  protected countForScope(scope: AttributionFilterScope): number {
    return filterAttributionsByGame(this.allAttributions(), scope, false).length;
  }

  protected goBack(): void {
    const fallback = (this.route?.snapshot.data?.["backFallback"] as string | undefined) ?? "/";
    this.appBackService.back(fallback);
  }
}
