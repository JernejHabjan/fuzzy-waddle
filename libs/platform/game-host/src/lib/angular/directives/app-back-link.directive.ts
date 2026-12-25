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
  protected readonly location = inject(Location);
  private readonly navigation = inject(AppBackService);

  protected onClick(event: MouseEvent): void {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    this.navigation.back(this.fallback());
  }
}
