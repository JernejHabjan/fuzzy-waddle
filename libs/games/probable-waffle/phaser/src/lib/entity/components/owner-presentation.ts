import Phaser from "phaser";
type GameObject = Phaser.GameObjects.GameObject;
import { Plugins } from "../../world/const/Plugins";
import {
  DEFAULT_FACTION_TEAM_COLOR_HEX,
  FactionType,
  GameSetupHelpers,
  getDefaultTeamColorForFaction,
  getMapMaxPlayers
} from "@fuzzy-waddle/probable-waffle-protocol";
import { Guid, type PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import GameProbableWaffleScene from "../../world/scenes/GameProbableWaffleScene";
import { getPlayer } from "../../data/scene-data";
import { HealthComponent } from "./combat/components/health-component";
import { onObjectReady } from "../../data/game-object-helper";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import type { OwnerDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/owner-definition";
import { applyTeamColorToGameObject } from "../../world/services/team-color-texture.service";

/** Owns owner visuals via baked team-color textures; ownership is always read from the component facade. */
export class OwnerPresentation {
  private _ownerColor?: Phaser.Display.Color;
  private readonly colorReplacePipelinePlugin?: any;
  private colorPipelineInstances: any[] = [];
  private ready = false;

  constructor(
    private readonly gameObject: GameObject,
    private readonly ownerDefinition: OwnerDefinition,
    private readonly readOwner: () => PlayerNumber | undefined,
    private readonly options: { useColorReplace: boolean; zIndex: number; colorAppliedEvent: string }
  ) {
    if (options.useColorReplace) {
      this.colorReplacePipelinePlugin = gameObject.scene.plugins.get(Plugins.RexColorReplacePipeline) as any;
    }
  }

  get ownerColor(): Phaser.Display.Color | undefined {
    return this._ownerColor;
  }

  set ownerColor(value: Phaser.Display.Color | undefined) {
    const previous = this._ownerColor;
    const sameColor =
      previous === value ||
      (previous !== undefined && value !== undefined && previous.color !== undefined && previous.color === value.color);
    this._ownerColor = value;
    if (!sameColor && this.gameObject.scene) {
      getSceneService(this.gameObject.scene, ActorIndexSystem)?.notifyActorAppearanceChanged(this.gameObject);
    }
  }

  /** Attach after the facade stores this helper: onObjectReady may invoke init synchronously. */
  attach() {
    onObjectReady(this.gameObject, this.init, this);
    this.gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
    this.gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
  }

  private init() {
    this.ready = true;
    this.tryToSetComponents();
  }

  tryToSetComponents() {
    if (!this.ready) return;
    this.assignOwnerColor();
    this.setOwnerColorToActor();
  }

  /** Visual color hex used for sprite baking: player color when owned, or original/neutral default when unowned. */
  getVisualColorHex(): number {
    if (this.ownerColor !== undefined) {
      return this.ownerColor.color;
    }
    return this.resolveUnownedColorHex();
  }

  private resolveUnownedColorHex(): number {
    const definedOriginal = this.ownerDefinition.color.find((entry) => entry.originalColor > 0)?.originalColor;
    if (definedOriginal !== undefined) {
      return definedOriginal;
    }
    const name = `${this.gameObject.name ?? ""} ${this.gameObject.constructor?.name ?? ""}`.toLowerCase();
    if (name.includes("tivara") || name.includes("olival") || name.includes("sandhold") || name.includes("ankguard")) {
      return DEFAULT_FACTION_TEAM_COLOR_HEX[FactionType.Tivara];
    }
    if (name.includes("skaduwee") || name.includes("frost") || name.includes("emberstone") || name.includes("owl")) {
      return DEFAULT_FACTION_TEAM_COLOR_HEX[FactionType.Skaduwee];
    }
    return 0x94a3b8;
  }

  playBlinkEffect() {
    // Get the sprite to apply tint effect
    const sprite = this.gameObject as Phaser.GameObjects.Sprite;
    if (!sprite || !sprite.scene || typeof sprite.setTint !== "function") return;

    const ownerColorValue = this.ownerColor?.color ?? 0xffffff;

    // Create a chain of tweens for the blink effect
    sprite.scene.tweens.chain({
      targets: sprite,
      tweens: [
        {
          tint: 0xffffff,
          duration: 150,
          onStart: () => sprite.setTint(0xffffff)
        },
        {
          tint: ownerColorValue,
          duration: 150,
          onStart: () => sprite.setTint(ownerColorValue)
        },
        {
          tint: 0xffffff,
          duration: 150,
          onStart: () => sprite.setTint(0xffffff)
        },
        {
          tint: ownerColorValue,
          duration: 150,
          onStart: () => sprite.setTint(ownerColorValue),
          onComplete: () => sprite.clearTint()
        }
      ]
    });
  }

  assignOwnerColor(): void {
    if (!(this.gameObject.scene instanceof GameProbableWaffleScene)) return;
    const owner = this.readOwner();
    if (!owner) {
      this.ownerColor = undefined;
      return;
    }
    const gameScene = this.gameObject.scene as GameProbableWaffleScene;
    const isCampaign = Boolean(gameScene.baseGameData?.gameInstance?.gameInstanceMetadata?.data?.campaignContext);
    if (isCampaign) {
      const factionType = getPlayer(gameScene, owner)?.factionType;
      if (factionType === FactionType.Tivara || factionType === FactionType.Skaduwee) {
        this.ownerColor = Phaser.Display.Color.IntegerToColor(getDefaultTeamColorForFaction(factionType));
        return;
      }
    }
    const maxPlayers = getMapMaxPlayers(gameScene.mapInfo.mapInfo);
    const gameInstanceId = gameScene.gameInstanceId;
    const hex = GameSetupHelpers.getHexColorForPlayer(owner, maxPlayers, gameInstanceId);
    this.ownerColor = Phaser.Display.Color.IntegerToColor(hex);
  }

  setOwnerColorToActor() {
    this.replaceColorUsingPipeline();
    if (!this.colorReplacePipelinePlugin) {
      applyTeamColorToGameObject(this.gameObject, this.getVisualColorHex());
    }
    if (this.ownerColor) {
      setTimeout(() => {
        this.gameObject.emit(this.options.colorAppliedEvent, this.ownerColor);
      });
    }
  }

  private replaceColorUsingPipeline() {
    this.removeAllColorPipelines();
    this.ownerDefinition.color.forEach((color) => {
      if (!this.colorReplacePipelinePlugin) return;
      if (!this.ownerColor) return;
      const instance = this.colorReplacePipelinePlugin.add(this.gameObject, {
        originalColor: color.originalColor,
        epsilon: color.epsilon,
        newColor: this.ownerColor.color,
        name: new Guid().value
      });
      this.colorPipelineInstances.push(instance);
    });
  }

  private removeAllColorPipelines() {
    this.colorPipelineInstances.forEach((instance) => {
      this.colorReplacePipelinePlugin?.remove(this.gameObject, (instance as any).name);
    });
    this.colorPipelineInstances = [];
  }

  private destroy() {
    this.removeAllColorPipelines();
  }
}
