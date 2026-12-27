import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ActivatedRoute } from "@angular/router";
import { AngularHost } from "../../consts";
import { AppBackService } from "../../services/app-back.service";

@Component({
  selector: "fuzzy-waddle-privacy-policy",
  templateUrl: "./privacy-policy.component.html",
  styleUrl: "./privacy-policy.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: AngularHost.contentFlexFullHeight
})
export class PrivacyPolicyComponent {
  private readonly appBackService = inject(AppBackService);
  private readonly route = inject(ActivatedRoute, { optional: true });

  protected goBack(): void {
    const fallback = (this.route?.snapshot.data?.["backFallback"] as string | undefined) ?? "/";
    this.appBackService.back(fallback);
  }
}
