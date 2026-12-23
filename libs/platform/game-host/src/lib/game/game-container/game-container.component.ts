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

  private _gameContainerElement!: HTMLDivElement;

  async ngOnInit(): Promise<void> {
    if (!isDevMode() && this.fullscreenOnInit()) {
      try {
        await document.documentElement.requestFullscreen?.();
      } catch {
        // Browsers can deny fullscreen without a user gesture. The hosted game remains usable.
      }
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
    this.gameRef?.destroy(true);
    this.gameRef = undefined;
  }
}
