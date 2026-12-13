import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, inject, type OnInit } from "@angular/core";

import { FormsModule } from "@angular/forms";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { environment } from "@fuzzy-waddle/environments/environment";
import { RouterLink } from "@angular/router";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { NgbModalRef } from "@ng-bootstrap/ng-bootstrap";
import { OptionsService } from "./options.service";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { CenterWrapperComponent } from "@fuzzy-waddle/platform-game-host/angular/components/center-wrapper/center-wrapper.component";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { faInfoCircle } from "@fortawesome/free-solid-svg-icons";
import { isTauri, TauriService } from "@fuzzy-waddle/platform-game-host/angular/services/tauri.service";

@Component({
  templateUrl: "./options.component.html",
  styleUrls: ["./options.component.scss"],
  imports: [FormsModule, RouterLink, HomeNavComponent, CenterWrapperComponent, FaIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: AngularHost.contentFlexFullHeight
})
export class OptionsComponent implements OnInit {
  protected readonly showWeatherPreview = !environment.production;
  protected readonly faInfoCircle = faInfoCircle;
  fromGame: boolean = false;
  dialogRef?: NgbModalRef;
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly optionsService = inject(OptionsService);
  protected readonly tauriService = inject(TauriService);
  protected readonly isTauri = isTauri();
  protected readonly isFullscreen = this.tauriService.windowIsFullscreen;

  async ngOnInit() {
    this.optionsService.settingsChanged
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.cdr.markForCheck());
    await this.optionsService.init();
    this.cdr.markForCheck();
  }

  protected saveChanges(type: "volume" | "game") {
    this.optionsService.saveChanges(type);
    this.cdr.detectChanges();
  }

  protected async toggleFullscreen(): Promise<void> {
    await this.tauriService.toggleFullscreen();
    this.cdr.detectChanges();
  }

  backToGame() {
    this.dialogRef?.close();
  }
}
