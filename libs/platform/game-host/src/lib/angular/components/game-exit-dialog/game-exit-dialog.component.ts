import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { NgbActiveModal } from "@ng-bootstrap/ng-bootstrap";

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="modal-header">
      <h2 class="modal-title fs-5" id="game-exit-title">Leave the game?</h2>
    </header>
    <div class="modal-body">Unsaved progress may be lost.</div>
    <footer class="modal-footer">
      <button type="button" class="btn btn-secondary" ngbAutofocus (click)="modal.dismiss()">Stay</button>
      <button type="button" class="btn btn-danger" (click)="modal.close(true)">Leave</button>
    </footer>
  `
})
export class GameExitDialogComponent {
  protected readonly modal = inject(NgbActiveModal);
}
