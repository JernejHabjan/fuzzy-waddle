import { inject, Injectable } from "@angular/core";
import { type CanActivate, Router, type UrlTree } from "@angular/router";
import { AuthService } from "./auth.service";
import { LOGIN_URL } from "../login/login.route";

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  async canActivate(): Promise<boolean | UrlTree> {
    await this.authService.ensureAuthReady();
    return this.authService.isAuthenticated || this.router.parseUrl(LOGIN_URL);
  }
}
