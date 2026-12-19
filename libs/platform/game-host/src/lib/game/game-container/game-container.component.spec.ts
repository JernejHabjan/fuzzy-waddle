import Phaser from "phaser";
import { ComponentFixture, TestBed } from "@angular/core/testing";

import { GameContainerComponent } from "./game-container.component";
import { Component, input } from "@angular/core";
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
});
