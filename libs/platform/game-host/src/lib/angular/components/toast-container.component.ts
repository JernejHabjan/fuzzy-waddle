import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { AsyncPipe, NgClass } from "@angular/common";
import { ToastService } from "../services/toast.service";

@Component({
  selector: "app-toast-container",
  imports: [AsyncPipe, NgClass],
  template: `
    <div class="toast-container position-fixed top-0 end-0 p-3">
      @for (toast of toasts$ | async; track toast.id) {
        <div
          class="toast show"
          [ngClass]="'bg-' + toast.type + ' text-light'"
          role="alert"
          aria-live="assertive"
          aria-atomic="true"
        >
          <div class="toast-header">
            <strong class="me-auto">{{ toast.header }}</strong>
            <button type="button" class="btn-close" aria-label="Close" (click)="removeToast(toast.id)"></button>
          </div>
          <div class="toast-body">{{ toast.body }}</div>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      .toast-container {
        z-index: 1200;
      }
    `
  ]
})
export class ToastContainerComponent {
  private readonly toastService = inject(ToastService);
  protected readonly toasts$ = this.toastService.getToasts();

  removeToast(id: number): void {
    this.toastService.remove(id);
  }
}
