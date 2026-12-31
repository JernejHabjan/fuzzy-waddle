import { Location } from "@angular/common";
import { Directive, inject, input } from "@angular/core";
import { AppBackService } from "../services/app-back.service";

@Directive({
  selector: "a[appBackLink]",
  host: {
    "[attr.href]": "location.prepareExternalUrl(fallback())",
    "(click)": "onClick($event)"
  }
})
export class AppBackLinkDirective {
  readonly fallback = input.required<string>({ alias: "appBackLink" });
  readonly preferHistory = input(true, { alias: "appBackLinkPreferHistory" });
  protected readonly location = inject(Location);
  private readonly navigation = inject(AppBackService);

  protected onClick(event: MouseEvent): void {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (this.preferHistory()) this.navigation.back(this.fallback());
    else this.navigation.back(this.fallback(), false);
  }
}
