import {
  Component,
  type ElementRef,
  isDevMode,
  type OnDestroy,
  type OnInit,
  ViewChild,
  input,
  ChangeDetectionStrategy
} from "@angular/core";
import { BaseGame } from "../phaser/game/base-game";
import type { Types } from "phaser";
import { type BaseGameData } from "../phaser/game/base-game-data";
import { GameContainerElement } from "./game-container";
import { confirmGameUnload } from "../../angular/handlers/confirm-game-unload";

@Component({
  selector: "fuzzy-waddle-game-container",
  templateUrl: "./game-container.component.html",
  styleUrls: ["./game-container.component.scss"],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: "d-flex flex-column h-100", "(window:beforeunload)": "onBeforeUnload($event)" }
})
export class GameContainerComponent implements OnInit, OnDestroy {
  protected readonly GameContainerElement = GameContainerElement;

  readonly gameConfig = input.required<Types.Core.GameConfig>();
  readonly gameData = input.required<BaseGameData<any, any, any> | undefined>();
  readonly fullscreenOnInit = input(true);
  readonly fillParent = input(false);

  private gameRef?: BaseGame;
  private ownsFullscreen = false;
  private destroyed = false;
  private readonly onFullscreenChange = () => {
    if (document.fullscreenElement !== document.documentElement) this.ownsFullscreen = false;
  };

  private _gameContainerElement!: HTMLDivElement;

  async ngOnInit(): Promise<void> {
    const root = document.documentElement;
    if (isDevMode() || !this.fullscreenOnInit() || document.fullscreenElement || !root.requestFullscreen) return;

    try {
      await root.requestFullscreen();
    } catch {
      // Browsers can deny fullscreen without a user gesture. The hosted game remains usable.
      return;
    }

    this.ownsFullscreen = document.fullscreenElement === root;
    if (this.destroyed) {
      // The route may have changed while the browser was processing the request.
      this.restoreFullscreen();
    } else if (this.ownsFullscreen) {
      document.addEventListener("fullscreenchange", this.onFullscreenChange);
    }
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    confirmGameUnload(event);
  }

  @ViewChild("gameContainerElement")
  get gameContainerElement(): HTMLDivElement {
    return this._gameContainerElement;
  }

  // noinspection JSUnusedGlobalSymbols
  set gameContainerElement(value: ElementRef<HTMLDivElement>) {
    this._gameContainerElement = value.nativeElement;
    this.gameRef = new BaseGame(this.gameConfig(), this.gameData());
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    document.removeEventListener("fullscreenchange", this.onFullscreenChange);
    this.restoreFullscreen();
    this.gameRef?.destroy(true);
    this.gameRef = undefined;
  }

  private restoreFullscreen(): void {
    if (!this.ownsFullscreen) return;
    this.ownsFullscreen = false;
    if (document.fullscreenElement === document.documentElement) {
      void document.exitFullscreen?.().catch(() => {
        // Fullscreen may have ended while the browser was processing the exit.
      });
    }
  }
}
