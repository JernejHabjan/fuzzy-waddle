import { ChangeDetectionStrategy, Component } from "@angular/core";
import { AotaLogoComponent } from "../aota-logo/aota-logo.component";

/** Displays the condensed AOTA pixel-art emblem above the home page title and tagline. */
@Component({
  selector: "probable-waffle-title",
  imports: [AotaLogoComponent],
  templateUrl: "./title.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: "./title.component.scss"
})
export class TitleComponent {}
