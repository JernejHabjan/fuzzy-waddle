import { inject, Injectable } from "@angular/core";
import { NgbModal } from "@ng-bootstrap/ng-bootstrap";
import { GameExitDialogComponent } from "../components/game-exit-dialog/game-exit-dialog.component";
import type { GameExitConfirmation } from "./game-exit-confirmation";

@Injectable({ providedIn: "root" })
export class GameExitConfirmationService implements GameExitConfirmation {
  private readonly modal = inject(NgbModal);
  private pending?: Promise<boolean>;

  /** Reuses the open prompt if another Back action arrives while a decision is pending. */
  confirm(): Promise<boolean> {
    this.pending ??= this.modal
      .open(GameExitDialogComponent, { ariaLabelledBy: "game-exit-title", centered: true })
      .result.then(
        (result: unknown) => result === true,
        () => false
      )
      .finally(() => (this.pending = undefined));
    return this.pending;
  }
}
