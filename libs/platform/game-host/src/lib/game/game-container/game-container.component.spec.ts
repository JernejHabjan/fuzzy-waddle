import Phaser from "phaser";
import { ComponentFixture, TestBed } from "@angular/core/testing";

import { GameContainerComponent } from "./game-container.component";
import { Component, enableProdMode, input } from "@angular/core";
import { type BaseGameData } from "../phaser/game/base-game-data";

@Component({ selector: "fuzzy-waddle-game-container", template: "", standalone: true, imports: [] })
export class GameContainerTestingComponent {
  readonly gameConfig = input<Phaser.Types.Core.GameConfig>();
  readonly gameData = input<BaseGameData>();
}

describe("GameContainerComponent", () => {
  let component: GameContainerComponent;
  let fixture: ComponentFixture<GameContainerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GameContainerComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(GameContainerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput("gameConfig", {});
    fixture.componentRef.setInput("gameData", {});
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("only fills the canvas parent when a game requests it", () => {
    expect(component.gameContainerElement.classList.contains("fill-parent")).toBe(false);
    fixture.componentRef.setInput("fillParent", true);
    fixture.detectChanges();
    expect(component.gameContainerElement.classList.contains("fill-parent")).toBe(true);
  });

  it("destroys the Phaser game when the host is removed", () => {
    const destroy = jest.spyOn(Phaser.Game.prototype, "destroy");
    try {
      fixture.destroy();
      expect(destroy).toHaveBeenCalledWith(true);
    } finally {
      destroy.mockRestore();
    }
  });

  describe("automatic fullscreen", () => {
    let fullscreenElement: Element | null;
    const root = document.documentElement;
    const request = jest.fn<Promise<void>, []>();
    const exit = jest.fn<Promise<void>, []>();
    const fullscreenProperties = [
      [document, "fullscreenElement"],
      [document, "exitFullscreen"],
      [root, "requestFullscreen"]
    ] as const;
    const originalDescriptors = fullscreenProperties.map(([target, key]) =>
      Object.getOwnPropertyDescriptor(target, key)
    );

    function initializeInProduction(): Promise<void> {
      const previousDevMode = Object.getOwnPropertyDescriptor(globalThis, "ngDevMode");
      try {
        enableProdMode();
        return component.ngOnInit();
      } finally {
        if (previousDevMode) Object.defineProperty(globalThis, "ngDevMode", previousDevMode);
        else Reflect.deleteProperty(globalThis, "ngDevMode");
      }
    }

    beforeEach(() => {
      fullscreenElement = null;
      request.mockReset().mockImplementation(async () => {
        fullscreenElement = root;
      });
      exit.mockReset().mockImplementation(async () => {
        fullscreenElement = null;
      });
      Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fullscreenElement });
      Object.defineProperty(document, "exitFullscreen", { configurable: true, value: exit });
      Object.defineProperty(root, "requestFullscreen", { configurable: true, value: request });
    });

    afterEach(() => {
      fullscreenProperties.forEach(([target, key], index) => {
        const descriptor = originalDescriptors[index];
        if (descriptor) Object.defineProperty(target, key, descriptor);
        else Reflect.deleteProperty(target, key);
      });
    });

    it("exits fullscreen when the game requested it", async () => {
      await initializeInProduction();
      fixture.destroy();

      expect(request).toHaveBeenCalledTimes(1);
      expect(exit).toHaveBeenCalledTimes(1);
      expect(fullscreenElement).toBeNull();
    });

    it("keeps fullscreen that preceded the game", async () => {
      fullscreenElement = root;
      await initializeInProduction();
      fixture.destroy();

      expect(request).not.toHaveBeenCalled();
      expect(exit).not.toHaveBeenCalled();
    });

    it("leaves manually reentered fullscreen alone", async () => {
      await initializeInProduction();
      fullscreenElement = null;
      document.dispatchEvent(new Event("fullscreenchange"));
      fullscreenElement = root;
      fixture.destroy();

      expect(exit).not.toHaveBeenCalled();
    });

    it("leaves fullscreen disabled when the browser denies the request", async () => {
      request.mockRejectedValueOnce(new Error("Fullscreen denied"));
      await initializeInProduction();
      fixture.destroy();

      expect(exit).not.toHaveBeenCalled();
    });

    it("exits fullscreen if the request completes after the game is removed", async () => {
      let finishRequest!: () => void;
      request.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finishRequest = resolve;
          })
      );
      const initialization = initializeInProduction();
      fixture.destroy();
      fullscreenElement = root;
      finishRequest();
      await initialization;

      expect(exit).toHaveBeenCalledTimes(1);
    });
  });
});
