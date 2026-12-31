import { Component, computed, input, signal, ChangeDetectionStrategy } from "@angular/core";

import { RouterLink } from "@angular/router";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { faChevronLeft } from "@fortawesome/free-solid-svg-icons";
import { NgbCollapse } from "@ng-bootstrap/ng-bootstrap";
import { AppBackLinkDirective } from "@fuzzy-waddle/platform-game-host/angular/directives/app-back-link.directive";

@Component({
  selector: "fuzzy-waddle-home-nav",
  templateUrl: "./home-nav.component.html",
  styleUrls: ["./home-nav.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [RouterLink, FaIconComponent, NgbCollapse, AppBackLinkDirective]
})
export class HomeNavComponent {
  readonly homeLink = input<string>("/");
  readonly title = input<string>("Fuzzy Waddle");
  readonly imgSrc = input<string>("assets/icons/fuzzy-waddle.svg");
  readonly showBack = input(false);
  readonly preferHistory = input(true);
  readonly hasActions = input(false);
  protected readonly faChevronLeft = faChevronLeft;
  protected readonly actionsCollapsed = signal(true);
  protected readonly isRootLink = computed(() => {
    const link = this.homeLink().trim();
    return link === "" || link === "/";
  });

  protected toggleActions(): void {
    this.actionsCollapsed.update((collapsed) => !collapsed);
  }
}
