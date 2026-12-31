import { inject, Injectable } from "@angular/core";
import { ActivatedRouteSnapshot, type CanActivate, Router, RouterStateSnapshot } from "@angular/router";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";

@Injectable({
  providedIn: "root"
})
export class GameInstanceGuard implements CanActivate {
  private readonly router = inject(Router);
  private readonly gameInstanceClientService = inject(GameInstanceClientService);

  async canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Promise<boolean> {
    const gameInstance = this.gameInstanceClientService.gameInstance;
    if (gameInstance) {
      // Game Instance exists, allow navigation
      return true;
    }

    console.error("Game Instance doesn't exist in GameInstanceGuard");
    await this.router.navigate(["/aota"]);
    return false;
  }
}
