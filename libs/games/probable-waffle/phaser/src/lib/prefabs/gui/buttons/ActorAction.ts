import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import OnPointerDownScript from "@fuzzy-waddle/platform-game-host/phaser/script-nodes-basic/OnPointerDownScript";
import PushActionScript from "@fuzzy-waddle/platform-game-host/phaser/script-nodes/PushActionScript";
import OnPointerUpScript from "@fuzzy-waddle/platform-game-host/phaser/script-nodes-basic/OnPointerUpScript";
import EmitEventActionScript from "@fuzzy-waddle/platform-game-host/phaser/script-nodes-basic/EmitEventActionScript";
/* START-USER-IMPORTS */
import ActorDefinitionTooltip from "../labels/ActorDefinitionTooltip";
import { getGameObjectBounds } from "../../../data/game-object-helper";
import { IconHelper } from "../labels/IconHelper";
import type { ActorActionSetup } from "./actor-action-setup";
import type { TooltipInfo } from "../labels/tooltip-info";
import type { SpellActionAvailability } from "./spell-action-availability";
import type HudProbableWaffle from "../../../world/scenes/hud-scenes/HudProbableWaffle";
/* END-USER-IMPORTS */

export default class ActorAction extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 21, y ?? 16);

    this.setInteractive(
      new Phaser.Geom.Rectangle(-17, -13, 34.60550202698232, 25.429332302435576),
      Phaser.Geom.Rectangle.Contains
    );

    // game_action_bg
    const game_action_bg = scene.add.nineslice(
      0,
      0,
      "gui",
      "cryos_mini_gui/buttons/button_small.png",
      20,
      20,
      3,
      3,
      3,
      3
    );
    game_action_bg.scaleX = 2.0762647352357817;
    game_action_bg.scaleY = 1.5492262688240692;
    this.add(game_action_bg);

    // game_action_icon
    const game_action_icon = scene.add.image(0, 0, "factions", "character_icons/general/warrior.png");
    game_action_icon.scaleX = 0.31509307156922584;
    game_action_icon.scaleY = 0.31509307156922584;
    game_action_icon.setOrigin(0.5, 0.7);
    this.add(game_action_icon);

    // onPointerDownScript
    const onPointerDownScript = new OnPointerDownScript(this);

    // actor_action_click
    const actor_action_click = new PushActionScript(onPointerDownScript);

    // onPointerUpScript_menu_9
    const onPointerUpScript_menu_9 = new OnPointerUpScript(this);

    // emitActorAction
    const emitActorAction = new EmitEventActionScript(onPointerUpScript_menu_9);

    // emitActorAction (prefab fields)
    emitActorAction.eventName = "actor-action";

    this.game_action_bg = game_action_bg;
    this.game_action_icon = game_action_icon;
    this.actor_action_click = actor_action_click;

    /* START-USER-CTR-CODE */
    this.once(Phaser.Input.Events.DESTROY, this.destroyCore);
    this.on(Phaser.Input.Events.POINTER_OVER, this.onPointerOver);
    this.on(Phaser.Input.Events.POINTER_OUT, this.onPointerOut);
    this.on("actor-action", this.triggerAction);
    this.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown);
    /* END-USER-CTR-CODE */
  }

  private game_action_bg: Phaser.GameObjects.NineSlice;
  private game_action_icon: Phaser.GameObjects.Image;
  private actor_action_click: PushActionScript;

  /* START-USER-CODE */
  private disabled: boolean = false;
  private pointerIn: boolean = false;
  private tooltip?: ActorDefinitionTooltip;
  private tooltipInfo?: TooltipInfo;
  private action: (() => void) | undefined;
  private onRightClickAction: (() => void) | undefined;
  private tooltipTimeoutId?: number;

  // Small shortcut label rendered on top of the button
  private shortcutText?: Phaser.GameObjects.Text;

  // Cooldown overlay mask and countdown text
  private cooldownMask?: Phaser.GameObjects.Graphics;
  private cooldownText?: Phaser.GameObjects.Text;

  // Autocast indicator
  private autocastIndicator?: Phaser.GameObjects.Image;

  /** Overlay owned by this prefab while a research-gated spell is unavailable. */
  private lockIndicator?: Phaser.GameObjects.Image;
  /** Overlay owned by this prefab for unit rank upgrade research buttons. */
  private upgradeIndicator?: Phaser.GameObjects.Graphics;
  private availability: SpellActionAvailability = "ready";

  /**
   * Applies the current action state without recreating this HUD control, so
   * research and cooldown updates can preserve the prefab's input lifecycle.
   */
  setup(setup: ActorActionSetup) {
    if (setup.icon) {
      this.setIcon(setup.icon.key, setup.icon.frame, setup.icon.origin);
    }
    this.setDisabled(setup.disabled ?? false);
    this.setVisible(setup.visible);
    this.tooltipInfo = setup.tooltipInfo;
    this.action = setup.action;
    this.onRightClickAction = setup.onRightClick;
    this.setShortcutLabel(setup.shortcut);
    this.setAvailability(setup.availability ?? "ready");
    this.setCooldownProgress(setup.cooldownProgress, setup.cooldownRemaining);
    this.setAutocastIndicator(setup.autocastEnabled ?? false);
    this.setUpgradeBadge(setup.showUpgradeBadge ?? false);
  }

  private ensureShortcutText() {
    if (!this.shortcutText) {
      // Bottom-left corner
      const txt = this.scene.add.text(-16, 0, "", {
        fontSize: "12px",
        fontFamily: "disposabledroid",
        color: "#222222",
        resolution: 10
      });
      txt.setOrigin(0, 1);
      txt.setDepth(10);
      // subtle shadow for readability
      txt.setShadow(1, 1, "#ffffff", 0, true, true);
      this.add(txt);
      this.shortcutText = txt;
    }
  }

  private setShortcutLabel(shortcut?: string) {
    this.ensureShortcutText();
    if (!this.shortcutText) return;
    if (shortcut && shortcut.trim().length > 0) {
      this.shortcutText.setText(shortcut.toUpperCase());
      this.shortcutText.setVisible(true);
    } else {
      this.shortcutText.setVisible(false);
      this.shortcutText.setText("");
    }
    // reflect disabled state visually
    this.shortcutText.setAlpha(this.disabled ? 0.5 : 1);
  }

  private setIcon(key: string, frame: string, origin?: { x: number; y: number }) {
    const size = 24;
    IconHelper.setIcon(this.game_action_icon, key, frame, origin ?? { x: 0.5, y: 0.5 }, {
      maxWidth: size,
      maxHeight: size
    });
  }

  private setDisabled(disabled: boolean) {
    this.disabled = disabled;
    // do not actually disable the button, as we want to react to it on click
    // this.actor_action_click.setDisabled(disabled);
    this.recolorDisabled();
  }

  private recolorDisabled() {
    this.game_action_bg.setTint(this.disabled ? 0x666666 : 0xffffff);
    this.game_action_icon.setTint(this.disabled ? 0x666666 : 0xffffff);
    // adjust shortcut alpha too
    this.shortcutText?.setAlpha(this.disabled ? 0.5 : 1);
    this.upgradeIndicator?.setAlpha(this.disabled ? 0.5 : 1);
  }

  /**
   * Keeps unavailable research discoverable without conflating it with a cast
   * cooldown. The icon overlay is code-owned so the paired editor scene
   * remains structurally unchanged.
   */
  private setAvailability(availability: SpellActionAvailability) {
    this.availability = availability;

    if (availability !== "locked") {
      this.lockIndicator?.setVisible(false);
      return;
    }

    if (!this.lockIndicator) {
      this.lockIndicator = this.scene.add.image(0, 1, "gui", "action_icons/lock.png");
      this.lockIndicator.setOrigin(0.5);
      this.lockIndicator.setDisplaySize(16, 16);
      this.lockIndicator.setDepth(10);
      this.add(this.lockIndicator);
    }

    this.lockIndicator.setVisible(true);
  }

  private setCooldownProgress(progress?: number, remainingMs?: number) {
    if (this.availability === "locked") {
      this.cooldownMask?.setVisible(false);
      this.cooldownText?.setVisible(false);
      return;
    }

    if (progress === undefined || progress >= 100) {
      // No cooldown, hide overlay
      this.cooldownMask?.setVisible(false);
      this.cooldownText?.setVisible(false);
      return;
    }

    // Ensure cooldown mask exists
    if (!this.cooldownMask) {
      this.cooldownMask = this.scene.add.graphics();
      this.cooldownMask.setDepth(5);
      this.add(this.cooldownMask);
    }

    // Ensure cooldown text exists
    if (!this.cooldownText) {
      this.cooldownText = this.scene.add.text(10, 5, "", {
        fontSize: "10px",
        fontFamily: "disposabledroid",
        color: "#ffffff",
        resolution: 10
      });
      this.cooldownText.setOrigin(1, 1);
      this.cooldownText.setDepth(10);
      this.cooldownText.setShadow(1, 1, "#000000", 2, true, true);
      this.add(this.cooldownText);
    }

    // Draw mask that decreases from top to bottom as cooldown progresses
    // progress: 0% = just cast (full mask), 100% = ready (no mask)
    this.cooldownMask.clear();
    const maskHeight = ((100 - progress) / 100) * 26; // 26 is roughly the button height
    this.cooldownMask.fillStyle(0x000000, 0.6);
    this.cooldownMask.fillRect(-17, -13, 34, maskHeight);
    this.cooldownMask.setVisible(true);

    // Update countdown text
    if (remainingMs !== undefined) {
      const seconds = Math.ceil(remainingMs / 1000);
      this.cooldownText.setText(`${seconds}s`);
      this.cooldownText.setVisible(true);
    } else {
      this.cooldownText.setVisible(false);
    }
  }

  setAutocastIndicator(enabled: boolean) {
    if (!enabled) {
      this.autocastIndicator?.setVisible(false);
      return;
    }

    // Ensure autocast indicator exists
    if (!this.autocastIndicator) {
      this.autocastIndicator = this.scene.add.image(10, -7, "gui", "action_icons/autocast.png");
      this.autocastIndicator.setOrigin(0.5, 0.5);
      this.autocastIndicator.setDisplaySize(12, 12);
      this.autocastIndicator.setDepth(10);
      this.autocastIndicator.setTint(0xffaa00); // Golden/orange tint
      this.add(this.autocastIndicator);
    }

    this.autocastIndicator.setVisible(true);
  }

  private setUpgradeBadge(enabled: boolean) {
    if (!enabled) {
      this.upgradeIndicator?.setVisible(false);
      return;
    }

    if (!this.upgradeIndicator) {
      const badge = this.scene.add.graphics();
      badge.fillStyle(0x11151a, 0.9);
      badge.lineStyle(1, 0xf0c46b, 0.95);
      badge.fillRoundedRect(4, -13, 12, 12, 3);
      badge.strokeRoundedRect(4, -13, 12, 12, 3);
      badge.fillStyle(0xf0c46b, 1);
      // Upward arrow glyph centered inside (4,-13)-(16,-1)
      badge.fillTriangle(10, -11, 6.5, -6.5, 13.5, -6.5);
      badge.fillRect(9, -6.5, 2, 3.5);
      badge.setDepth(10);
      this.add(badge);
      this.upgradeIndicator = badge;
    }

    this.upgradeIndicator.setAlpha(this.disabled ? 0.5 : 1);
    this.upgradeIndicator.setVisible(true);
  }

  private onPointerOver = () => {
    this.pointerIn = true;
    this.setupTooltip();
  };

  private onPointerOut = () => {
    this.pointerIn = false;
    this.destroyTooltip();
  };

  private setupTooltip = () => {
    // display tooltip after 500ms
    this.tooltipTimeoutId = window.setTimeout(() => {
      if (!this.pointerIn) return;
      if (!this.tooltipInfo) return;

      this.tooltip = new ActorDefinitionTooltip(this.scene, 0, 0);
      this.tooltip.setup(this.tooltipInfo);
      this.scene.add.existing(this.tooltip);

      const buttonBounds = getGameObjectBounds(this);
      const tooltipBackgroundBounds = this.tooltip.getBackgroundBounds();
      if (buttonBounds && tooltipBackgroundBounds) {
        const tooltipMargin = 4;
        const minimumX = tooltipMargin - tooltipBackgroundBounds.left;
        const maximumX = this.scene.scale.width - tooltipMargin - tooltipBackgroundBounds.right;
        const centeredX = buttonBounds.centerX - tooltipBackgroundBounds.centerX;

        // The tooltip container origin is unrelated to its frame; position the rendered frame instead.
        this.tooltip.setPosition(
          Phaser.Math.Clamp(centeredX, minimumX, maximumX),
          buttonBounds.top - tooltipBackgroundBounds.bottom
        );
      }
    }, 500);
  };

  private clearTooltipTimeout() {
    if (this.tooltipTimeoutId !== undefined) {
      clearTimeout(this.tooltipTimeoutId); // Clear the timeout
      this.tooltipTimeoutId = undefined;
    }
  }

  private destroyTooltip() {
    this.clearTooltipTimeout();
    this.tooltip?.destroy();
  }

  triggerAction = () => {
    // do not actually disable the button, as we want to react to it on click
    // if (this.disabled) return;
    if (this.isSpectator()) return;
    this.action?.();
  };

  private onPointerDown = (pointer: Phaser.Input.Pointer) => {
    // Right-click (button 2) triggers the right-click action
    if (this.availability !== "locked" && !this.isSpectator() && pointer.rightButtonDown() && this.onRightClickAction) {
      this.onRightClickAction();
      // Prevent default action
      pointer.event?.preventDefault();
    }
  };

  private isSpectator(): boolean {
    return (this.scene as HudProbableWaffle).probableWaffleScene?.isSpectator === true;
  }

  private destroyCore = () => {
    this.off("actor-action", this.triggerAction);
    this.off(Phaser.Input.Events.POINTER_OVER, this.onPointerOver);
    this.off(Phaser.Input.Events.POINTER_OUT, this.onPointerOut);
    this.off(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown);
    this.destroyTooltip();
  };

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
