import { ChangeDetectorRef, Component, inject, ChangeDetectionStrategy } from "@angular/core";
import type { OnDestroy, OnInit } from "@angular/core";
import type { Subscription } from "rxjs";
import { SpectateService } from "./spectate.service";
import { type LittleMuncherRoom } from "@fuzzy-waddle/little-muncher-protocol";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";

@Component({
  selector: "little-muncher-spectate",
  templateUrl: "./spectate.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ["./spectate.component.scss"]
})
export class SpectateComponent implements OnInit, OnDestroy {
  protected readonly spectateService = inject(SpectateService);
  protected readonly serverHealthService = inject(ServerHealthService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private roomsChangedSubscription?: Subscription;

  async ngOnInit(): Promise<void> {
    this.roomsChangedSubscription = this.spectateService.roomsChanged?.subscribe(() => {
      this.changeDetectorRef.markForCheck();
    });
    await this.spectateService.initiallyPullRooms();
    this.changeDetectorRef.markForCheck();
  }

  async spectate(room: LittleMuncherRoom) {
    await this.spectateService.joinRoom(room.gameInstanceMetadataData.gameInstanceId!);
    this.changeDetectorRef.markForCheck();
  }

  ngOnDestroy(): void {
    this.roomsChangedSubscription?.unsubscribe();
  }
}
