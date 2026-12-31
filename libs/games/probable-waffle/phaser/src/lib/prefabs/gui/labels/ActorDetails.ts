import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import ActorInfoLabel from "./ActorInfoLabel";
/* START-USER-IMPORTS */
import ActorDefinitionTooltip from "./ActorDefinitionTooltip";
import { getActorComponent } from "../../../data/actor-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { Subscription } from "rxjs";
import GameObject = Phaser.GameObjects.GameObject;
import type { PrefabDefinition } from "../../definitions/prefab-definition";
import { ResourceSourceComponent } from "../../../entity/components/resource/resource-source-component";
import { DamageType } from "@fuzzy-waddle/probable-waffle-protocol";
import { TendableComponent } from "../../../entity/components/tendable/tendable-component";
import { ContainerComponent } from "../../../entity/components/building/container-component";
/* END-USER-IMPORTS */

export default class ActorDetails extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 0, y ?? 0);

    // actorInfoLabel_1
    const actorInfoLabel_1 = new ActorInfoLabel(scene, 8, 5);
    actorInfoLabel_1.scaleX = 0.5;
    actorInfoLabel_1.scaleY = 0.5;
    this.add(actorInfoLabel_1);
    actorInfoLabel_1.text.setStyle({ fontSize: "20px" });

    // actorInfoLabel_2
    const actorInfoLabel_2 = new ActorInfoLabel(scene, 8, 23);
    actorInfoLabel_2.scaleX = 0.5;
    actorInfoLabel_2.scaleY = 0.5;
    this.add(actorInfoLabel_2);
    actorInfoLabel_2.text.setStyle({ fontSize: "20px" });

    // actorInfoLabel_3
    const actorInfoLabel_3 = new ActorInfoLabel(scene, 66, 5);
    actorInfoLabel_3.scaleX = 0.5;
    actorInfoLabel_3.scaleY = 0.5;
    this.add(actorInfoLabel_3);
    actorInfoLabel_3.text.setStyle({ fontSize: "20px" });

    // actorInfoLabel_4
    const actorInfoLabel_4 = new ActorInfoLabel(scene, 127, 5);
    actorInfoLabel_4.scaleX = 0.5;
    actorInfoLabel_4.scaleY = 0.5;
    this.add(actorInfoLabel_4);
    actorInfoLabel_4.text.setStyle({ fontSize: "20px" });

    // actorInfoLabel_5
    const actorInfoLabel_5 = new ActorInfoLabel(scene, 66, 23);
    actorInfoLabel_5.scaleX = 0.5;
    actorInfoLabel_5.scaleY = 0.5;
    this.add(actorInfoLabel_5);
    actorInfoLabel_5.text.setStyle({ fontSize: "20px" });

    // actorInfoLabel_6
    const actorInfoLabel_6 = new ActorInfoLabel(scene, 127, 23);
    actorInfoLabel_6.scaleX = 0.5;
    actorInfoLabel_6.scaleY = 0.5;
    this.add(actorInfoLabel_6);
    actorInfoLabel_6.text.setStyle({ fontSize: "20px" });

    // lists
    const attributes = [
      actorInfoLabel_1,
      actorInfoLabel_2,
      actorInfoLabel_3,
      actorInfoLabel_5,
      actorInfoLabel_4,
      actorInfoLabel_6
    ];

    this.attributes = attributes;

    /* START-USER-CTR-CODE */
    this.neutralPositions = attributes.map(({ x, y }) => ({ x, y }));
    for (const label of attributes) {
      label.icon.setInteractive();
      label.icon.on("pointerover", () => this.scheduleAttributeTooltip(label));
      label.icon.on("pointerout", this.clearAttributeTooltip, this);
    }
    /* END-USER-CTR-CODE */
  }

  private attributes: ActorInfoLabel[];

  /* START-USER-CODE */
  private readonly neutralPositions: readonly { x: number; y: number }[];
  private healthSubscription?: Subscription;
  private armourSubscription?: Subscription;
  private resourcesChangedSubscription?: Subscription;
  private assignedGatherersChangedSubscription?: Subscription;
  private tendableProgressSubscription?: Subscription;
  private tooltipDelay?: Phaser.Time.TimerEvent;
  private tooltip?: ActorDefinitionTooltip;

  private scheduleAttributeTooltip(label: ActorInfoLabel): void {
    this.clearAttributeTooltip();
    this.tooltipDelay = this.scene.time.delayedCall(500, () => {
      this.tooltipDelay = undefined;
      if (!this.visible || !label.visible) return;
      const frame = label.icon.frame.name;
      const words = actorDetailDescriptions[frame];
      if (!words) return;

      const bounds = label.icon.getBounds();
      const tooltip = new ActorDefinitionTooltip(this.scene, 0, 0);
      tooltip.setup({
        title: words[0], description: words[1], iconFrame: frame,
        iconKey: label.icon.texture.key, iconOrigin: { x: 0.5, y: 0.5 }
      });
      this.scene.add.existing(tooltip);
      const frameBounds = tooltip.getBackgroundBounds();
      if (frameBounds) {
        const x = Phaser.Math.Clamp(bounds.centerX - frameBounds.centerX, 4 - frameBounds.left, this.scene.scale.width - 4 - frameBounds.right);
        tooltip.setPosition(x, bounds.top - frameBounds.bottom - 4);
      }
      this.tooltip = tooltip;
    });
  }

  private clearAttributeTooltip(): void {
    this.tooltipDelay?.remove(false);
    this.tooltipDelay = undefined;
    this.tooltip?.destroy();
    this.tooltip = undefined;
  }

  /** Uses light text on faction backplates and restores the authored label color for the neutral panel. */
  setFactionTextColor(color: string | undefined): void {
    this.attributes.forEach((attribute) => attribute.text.setColor(color ?? "#000000ff"));
  }

  /** Fill the full first row before placing stats on the second row in faction panels. */
  setFactionLayout(applied: boolean): void {
    for (const [index, label] of this.attributes.entries()) {
      const { x, y } = this.neutralPositions[index]!;
      label.setPosition(applied ? 8 + (index % 3) * 63 : x, applied ? 5 + Math.floor(index / 3) * 20 : y);
    }
  }

  static getActorAttributeIconsAndTexts(
    definition: PrefabDefinition,
    actor?: GameObject
  ): {
    icon: {
      key: string;
      frame: string;
    };
    text: string;
  }[] {
    const iconsAndTexts: {
      icon: {
        key: string;
        frame: string;
      };
      text: string;
    }[] = [];

    const maxHealth = definition.components?.health?.maxHealth;
    if (maxHealth) {
      iconsAndTexts.push({ icon: { key: "gui", frame: "actor_info_icons/heart.png" }, text: maxHealth.toString() });
    }

    const maxArmour = definition.components?.health?.maxArmour;
    if (maxArmour) {
      iconsAndTexts.push({ icon: { key: "gui", frame: "actor_info_icons/shield.png" }, text: maxArmour.toString() });
    }

    // Check if this is a tendable resource (e.g. Field) — shown instead of raw resource count
    const tendableComponent = actor ? getActorComponent(actor, TendableComponent) : undefined;
    if (tendableComponent) {
      iconsAndTexts.push({
        icon: { key: "gui", frame: "actor_info_icons/growth.png" },
        text: `${Math.round(tendableComponent.growthPercent)}%`
      });
      return iconsAndTexts;
    }

    // Check if this is a resource source
    const resourceSourceComponent = actor ? getActorComponent(actor, ResourceSourceComponent) : undefined;
    if (resourceSourceComponent) {
      // Show remaining resources
      const currentResources = resourceSourceComponent.getCurrentResources();
      const maxResources = resourceSourceComponent.getMaximumResources();
      const resourcesText = `${currentResources}/${maxResources}`;
      iconsAndTexts.push({
        icon: { key: "gui", frame: "actor_info_icons/resources.png" },
        text: resourcesText
      });

      // Show assigned gatherers count
      const assignedCount = resourceSourceComponent.getAssignedGatherersCount();
      const gatherersText = assignedCount === 1 ? "1 gatherer" : `${assignedCount} gatherers`;
      iconsAndTexts.push({
        icon: { key: "gui", frame: "actor_info_icons/gatherers.png" },
        text: gatherersText
      });

      return iconsAndTexts;
    }

    const tileStepDuration = definition.components?.translatable?.tileMoveDuration;
    if (tileStepDuration) {
      const movementSpeed = (1000 / tileStepDuration).toFixed(1) + " t/s";
      iconsAndTexts.push({
        icon: { key: "gui", frame: "actor_info_icons/boot.png" },
        text: movementSpeed
      });
    }

    // Container capacity (transport vessels, buildings that hold units)
    const containerComponent = actor ? getActorComponent(actor, ContainerComponent) : undefined;
    if (containerComponent) {
      const count = containerComponent.getContainedGameObjects().length;
      const cap = containerComponent.containerDefinition.capacity;
      iconsAndTexts.push({
        icon: { key: "gui", frame: "actor_info_icons/cargo.png" },
        text: `${count}/${cap}`
      });
    }

    const primaryAttack = definition.components?.attack?.attacks[0];
    if (primaryAttack) {
      const primaryAttackCooldown = primaryAttack?.cooldown;
      const attackSpeed = (primaryAttackCooldown ? (1000 / primaryAttackCooldown).toFixed(1) : "N/A") + " atk/s";
      iconsAndTexts.push({ icon: { key: "gui", frame: "actor_info_icons/speed_attack.png" }, text: attackSpeed });

      const primaryDamageType = primaryAttack?.damageType;
      const primaryAttackDamage = primaryAttack?.damage;
      if (
        primaryDamageType === DamageType.Fire ||
        primaryDamageType === DamageType.Frost ||
        primaryDamageType === DamageType.Poison
      ) {
        iconsAndTexts.push({
          icon: { key: "gui", frame: "actor_info_icons/element.png" },
          text: primaryAttackDamage?.toString()
        });
      } else {
        iconsAndTexts.push({
          icon: { key: "gui", frame: "actor_info_icons/sword.png" },
          text: primaryAttackDamage?.toString()
        });
      }
      iconsAndTexts.push({
        icon: { key: "gui", frame: "actor_info_icons/bow.png" },
        text: primaryAttack?.range.toString()
      });
      const highGroundBonus = primaryAttack?.highGroundRangeBonus;
      if (highGroundBonus && highGroundBonus > 0) {
        iconsAndTexts.push({
          icon: { key: "gui", frame: "actor_info_icons/high-ground.png" },
          text: highGroundBonus.toString()
        });
      }
    }

    // Training time
    const productionTime = definition.components?.productionCost?.productionTime;
    if (productionTime && productionTime > 0) {
      const timeInSeconds = (productionTime / 1000).toFixed(1);
      iconsAndTexts.push({
        icon: { key: "gui", frame: "actor_info_icons/training_time.png" },
        text: `${timeInSeconds}s`
      });
    }

    return iconsAndTexts;
  }

  showActorAttributes(actor: GameObject, definition: PrefabDefinition) {
    this.clearAttributeTooltip();
    const iconsAndTexts = ActorDetails.getActorAttributeIconsAndTexts(definition, actor);

    // Check if this is a tendable actor (e.g. Field) — subscribe to live growth updates
    this.tendableProgressSubscription?.unsubscribe();
    const tendableComponent = getActorComponent(actor, TendableComponent);
    if (tendableComponent) {
      // attributes[0] = health (if any), attributes[1] = growth %
      const growthIndex = definition.components?.health?.maxHealth ? 1 : 0;
      this.tendableProgressSubscription = tendableComponent.growthProgressChanged.subscribe((percent) => {
        const attribute = this.attributes[growthIndex];
        if (!attribute) return;
        attribute.setText(`${Math.round(percent)}%`);
      });
    }

    // Check if this is a resource source
    const resourceSourceComponent = getActorComponent(actor, ResourceSourceComponent);
    if (resourceSourceComponent) {
      const maxResources = resourceSourceComponent.getMaximumResources();
      // Subscribe to resource changes
      this.resourcesChangedSubscription?.unsubscribe();
      this.resourcesChangedSubscription = resourceSourceComponent.onResourcesChanged.subscribe(() => {
        const attribute = this.attributes[0];
        if (!attribute) return;
        const updatedResources = resourceSourceComponent.getCurrentResources();
        attribute.setText(`${updatedResources}/${maxResources}`);
      });

      // Subscribe to gatherer count changes
      this.assignedGatherersChangedSubscription?.unsubscribe();
      this.assignedGatherersChangedSubscription = resourceSourceComponent.onAssignedGatherersChanged.subscribe(
        (count) => {
          const attribute = this.attributes[1];
          if (!attribute) return;
          attribute.setText(count === 1 ? "1 gatherer" : `${count} gatherers`);
        }
      );
    }

    const healthComponent = getActorComponent(actor, HealthComponent);
    const maxHealth = definition.components?.health?.maxHealth;
    this.healthSubscription?.unsubscribe();
    if (maxHealth) {
      const currentHealth = Math.round(healthComponent!.healthComponentData!.health);
      const health = `${currentHealth}/${maxHealth}`;
      const healthInfo = iconsAndTexts.find((i) => i.icon.frame === "actor_info_icons/heart.png");
      if (healthInfo) {
        healthInfo.text = health;
      }

      this.healthSubscription = healthComponent!.healthChanged.subscribe((newHealth) => {
        const attribute = this.attributes.find(
          (a) => a.icon.frame.texture.key === "gui" && a.icon.frame.name === "actor_info_icons/heart.png"
        );
        if (!attribute) return;
        attribute.setText(`${Math.round(newHealth)}/${maxHealth}`);
      });
    }

    const maxArmour = definition.components?.health?.maxArmour;
    this.armourSubscription?.unsubscribe();
    if (maxArmour) {
      const currentArmour = Math.round(healthComponent!.healthComponentData.armour);
      const armour = `${currentArmour}/${maxArmour}`;
      const armourInfo = iconsAndTexts.find((i) => i.icon.frame === "actor_info_icons/shield.png");
      if (armourInfo) {
        armourInfo.text = armour;
      }

      this.armourSubscription = healthComponent!.armorChanged.subscribe((newArmour) => {
        const icon = this.attributes.find(
          (a) => a.icon.frame.texture.key === "gui" && a.icon.frame.name === "actor_info_icons/shield.png"
        );
        if (!icon) return;
        icon.setText(`${Math.round(newArmour)}/${maxArmour}`);
      });
    }

    this.attributes.forEach((a) => (a.visible = false));
    iconsAndTexts.forEach((info, index) => {
      const label = this.attributes[index];
      if (!label) return;
      label.setIcon(info.icon.key, info.icon.frame, 24);
      label.setText(info.text);
      label.visible = true;
    });
  }
  hideAll() {
    this.clearAttributeTooltip();
    this.attributes.forEach((a) => (a.visible = false));
    this.resourcesChangedSubscription?.unsubscribe();
    this.assignedGatherersChangedSubscription?.unsubscribe();
    this.tendableProgressSubscription?.unsubscribe();
  }

  override destroy(fromScene?: boolean) {
    this.clearAttributeTooltip();
    this.healthSubscription?.unsubscribe();
    this.armourSubscription?.unsubscribe();
    this.resourcesChangedSubscription?.unsubscribe();
    this.assignedGatherersChangedSubscription?.unsubscribe();
    this.tendableProgressSubscription?.unsubscribe();
    super.destroy(fromScene);
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

const actorDetailDescriptions: Record<string, readonly [string, string]> = {
  "actor_info_icons/heart.png": ["Health", "Current and maximum hit points."],
  "actor_info_icons/shield.png": ["Armour", "Current and maximum armour."],
  "actor_info_icons/growth.png": ["Growth", "Progress toward the next harvest."],
  "actor_info_icons/resources.png": ["Resources", "Remaining and maximum resources."],
  "actor_info_icons/gatherers.png": ["Gatherers", "Workers assigned to this resource."],
  "actor_info_icons/boot.png": ["Move speed", "Tiles travelled per second."],
  "actor_info_icons/cargo.png": ["Container", "Occupied and maximum cargo slots."],
  "actor_info_icons/speed_attack.png": ["Attack speed", "Attacks per second."],
  "actor_info_icons/element.png": ["Elemental damage", "Elemental damage per attack."],
  "actor_info_icons/sword.png": ["Attack damage", "Damage per attack."],
  "actor_info_icons/bow.png": ["Attack range", "Maximum distance to an attack target."],
  "actor_info_icons/high-ground.png": ["High ground", "Extra attack range from high ground."],
  "actor_info_icons/training_time.png": ["Training time", "Seconds needed to train this unit."]
};
