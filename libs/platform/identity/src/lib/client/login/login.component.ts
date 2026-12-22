import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { RouterLink } from "@angular/router";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { faGoogle } from "@fortawesome/free-brands-svg-icons";
import { AuthService } from "../auth/auth.service";
import { HomeNavComponent } from "../home-nav/home-nav.component";

@Component({
  imports: [FaIconComponent, HomeNavComponent, RouterLink],
  templateUrl: "./login.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "app-page-surface d-flex flex-column flex-grow-1" }
})
export class LoginComponent {
  protected readonly auth = inject(AuthService);
  protected readonly faGoogle = faGoogle;
}
