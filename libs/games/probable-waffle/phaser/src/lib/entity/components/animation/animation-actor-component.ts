import Phaser from "phaser";
import { onObjectReady } from "../../../data/game-object-helper";
import { OrderType } from "../../../ai/order-type";
import { ActorTranslateComponent } from "../movement/actor-translate-component";
import { getActorComponent } from "../../../data/actor-component";
import { Subscription } from "rxjs";
import { HealthComponent } from "../combat/components/health-component";
import { AttackComponent } from "../combat/components/attack-component";
import { GathererComponent } from "../resource/gatherer-component";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import { AnimationVariant } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-variant";
import type { IsoDirection } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/iso-directions";
import { oneTimeAnimations } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/one-time-animations";
import type { ActorAnimationsDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/actor-animations-definition";
import type { AnimationOptions } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-options";
import { environment } from "@fuzzy-waddle/environments/environment";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AnimationDefinitionMap } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-definition-map";
import { OwnerComponent } from "../owner-component";
import { getOrCreateTeamColorAnimationKey } from "../../../world/services/team-color-texture.service";

export class AnimationActorComponent {
  private sprite?: Phaser.GameObjects.Sprite;
  private currentAnimation: string | null = null;
  private currentDirection: IsoDirection;
  private isAnimating: boolean = false;
  private currentAnimationReturnToIdle: boolean = false;
  private activeCompleteHandler?: () => void;
  private directionChangedSubscription?: Subscription;

  constructor(
    public readonly gameObject: Phaser.GameObjects.GameObject,
    public animationsDefinition: ActorAnimationsDefinition | null = null
  ) {
    this.currentDirection = animationsDefinition?.defaultDirection || "south";
    onObjectReady(gameObject, this.init, this);
    gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
  }

  playOrderAnimation(orderType: OrderType, animationOptions?: AnimationOptions) {
    const animationType = this.mapOrderTypeToAnimationType(orderType);

    // If this is a walk animation and the actor is carrying resources, use the appropriate variant
    if (animationType === AnimationType.Walk && !animationOptions?.variant) {
      const variant = this.getWalkVariantForCarriedResources();
      if (variant) {
        animationOptions = { ...animationOptions, variant };
      }
    }

    this.playAnimation(animationType, animationOptions);
  }

  hasAnimation(key: AnimationType | string): boolean {
    return !!this.animationsDefinition?.animations[key];
  }

  /** Resolves the sprite clip for the current facing, with fallbacks for four-direction animation sets. */
  getDirectionalAnimation(type: AnimationType | string) {
    const animationsByType = this.animationsDefinition?.animations[type];
    if (!animationsByType) return undefined;
    let animationDef = animationsByType[this.currentDirection];
    if (!animationDef) {
      // try to get animation by non-iso directions (in case only orthogonal directions are defined):
      let nonIsoDirection: IsoDirection | null = null;
      if (this.currentDirection === "northeast" || this.currentDirection === "southeast") {
        nonIsoDirection = "east";
      } else if (this.currentDirection === "northwest" || this.currentDirection === "southwest") {
        nonIsoDirection = "west";
      }
      if (nonIsoDirection) {
        animationDef = animationsByType[nonIsoDirection];
      }
    }
    if (!animationDef) {
      // try to get animation by iso directions (in case only iso directions are defined):
      let isoDirection: IsoDirection | null = null;
      switch (this.currentDirection) {
        case "east":
          isoDirection = "northeast";
          break;
        case "west":
          isoDirection = "northwest";
          break;
        case "south":
          isoDirection = "southwest";
          break;
        case "north":
          isoDirection = "northeast";
          break;
      }
      if (isoDirection) {
        animationDef = animationsByType[isoDirection];
      }
    }

    return animationDef;
  }

  playCustomAnimation(key: AnimationType | string, animationOptions?: AnimationOptions) {
    this.playAnimation(key, animationOptions);
  }

  /** Plays the actor's Dig animation if defined, otherwise falls back to its primary attack animation. */
  playDigOrAttackAnimation(animationOptions?: AnimationOptions): void {
    const type = this.getDigOrAttackAnimationType();
    if (!type) return;
    this.playAnimation(type, animationOptions);
  }

  swapAnimationSet(newAnimations: AnimationDefinitionMap, defaultDirection?: IsoDirection) {
    this.animationsDefinition = {
      animations: newAnimations,
      defaultDirection: defaultDirection || this.animationsDefinition?.defaultDirection || "south"
    };

    // Restart current animation with new definition if one was playing
    if (this.currentAnimation && this.isAnimating) {
      const current = this.getDirectionalAnimation(this.currentAnimation);
      this.playAnimation(current ? this.currentAnimation : AnimationType.Idle, {
        forceRestart: true,
        returnToIdle: !!current && this.currentAnimationReturnToIdle
      });
    }
  }

  private init() {
    this.setSprite();
    this.listenToDirectionChange();
    if (!this.currentAnimation) {
      // play animation, so it plays with correct "level" if the animation gets swapped on startup
      this.playAnimation(AnimationType.Idle);
    }
  }

  private setSprite() {
    if (this.gameObject instanceof Phaser.GameObjects.Sprite) {
      this.sprite = this.gameObject;
    } else if (this.gameObject instanceof Phaser.GameObjects.Container) {
      // Try to find a sprite in the container
      const sprite = this.gameObject.getAll().find((child) => child instanceof Phaser.GameObjects.Sprite);
      if (sprite instanceof Phaser.GameObjects.Sprite) {
        this.sprite = sprite;
        // console.warn("chosen random sprite", sprite); // todo
      }
    }

    if (!this.sprite) {
      console.warn("AnimationActorComponent: No sprite found for animations");
    }
  }

  private listenToDirectionChange() {
    const actorTranslateComponent = getActorComponent(this.gameObject, ActorTranslateComponent);
    if (!actorTranslateComponent) return;
    this.directionChangedSubscription = actorTranslateComponent.onDirectionChanged.subscribe((newDirection) => {
      this.setDirection(newDirection);
    });
  }

  setDirection(direction: IsoDirection, restartCurrentAnimation = true) {
    if (this.currentDirection === direction) return;
    this.currentDirection = direction;
    // If there's a current animation playing, update it with the new direction
    if (restartCurrentAnimation && this.currentAnimation && this.sprite) {
      this.playAnimation(this.currentAnimation, {
        forceRestart: true,
        returnToIdle: this.currentAnimationReturnToIdle
      });
    }
  }

  private playAnimation(type: AnimationType | string | null, animationOptions?: AnimationOptions) {
    if (!this.sprite || !this.animationsDefinition || !type) return;

    if (!environment.production) {
      const healthComponent = getActorComponent(this.gameObject, HealthComponent);
      if (healthComponent?.killed === true && type !== AnimationType.Death) {
        console.error(`AnimationActorComponent: Tried to play order animation ${type} for dead actor`, this.gameObject);
        return; // Don't play animations for dead actors
      }
    }

    const animationsByType = this.animationsDefinition.animations[type];
    if (!animationsByType) {
      console.warn(
        `AnimationActorComponent: No animation found for type ${type} in animations definition for actor ${this.gameObject.name}`
      );
      return;
    }

    const animationDef = this.getDirectionalAnimation(type);

    if (!animationDef) {
      console.warn(
        `AnimationActorComponent: No animation found for type ${type} and direction ${this.currentDirection}`
      );
      return;
    }

    const requestedOptions: AnimationOptions = animationOptions ?? {
      forceRestart: false
    };

    // Check if a variant is requested and exists
    let effectiveDef = animationDef;
    const variantDef = requestedOptions.variant && animationDef.variants?.[requestedOptions.variant];
    if (variantDef) {
      // If variant is a string, create a temporary definition with that key
      if (typeof variantDef === "string") {
        effectiveDef = { key: variantDef };
      } else {
        // If variant is an object, use it as the definition
        effectiveDef = variantDef;
      }
    }

    // Don't restart the animation if it's already playing unless forced
    if (!requestedOptions.forceRestart && this.currentAnimation === type && this.sprite.anims.isPlaying) {
      return;
    }

    const shouldReturnToIdle = requestedOptions.returnToIdle ?? oneTimeAnimations.includes(type as AnimationType);
    this.currentAnimation = type;
    this.currentAnimationReturnToIdle = shouldReturnToIdle;

    const ownerColorHex = getActorComponent(this.gameObject, OwnerComponent)?.getVisualColorHex();
    const resolvedAnimKey =
      ownerColorHex !== undefined
        ? getOrCreateTeamColorAnimationKey(this.sprite.scene, effectiveDef.key, ownerColorHex)
        : effectiveDef.key;

    const config: Phaser.Types.Animations.PlayAnimationConfig = {
      key: resolvedAnimKey
    };

    if (effectiveDef.frameRate !== undefined) {
      config.frameRate = effectiveDef.frameRate;
    }

    if (effectiveDef.repeat !== undefined) {
      config.repeat = effectiveDef.repeat;
    }

    if (requestedOptions.repeat !== undefined) {
      // Override the repeat value if provided in animationOptions
      config.repeat = requestedOptions.repeat;
    } else if (shouldReturnToIdle && config.repeat === undefined) {
      // Exported sprite animations often specify repeat: -1; force one cycle so animationcomplete fires.
      config.repeat = 0;
    }

    if (this.activeCompleteHandler) {
      this.sprite.off("animationcomplete", this.activeCompleteHandler);
      this.activeCompleteHandler = undefined;
    }

    // Mirroring is owned by the animation definition so changing to a non-mirrored anim always clears it.
    this.sprite.setFlipX(effectiveDef.mirrorX === true);
    this.isAnimating = true;
    this.sprite.play(config);

    // Handle animation completion
    const onCompleteCallback = requestedOptions.onComplete;
    const completeHandler = () => {
      if (this.activeCompleteHandler === completeHandler) {
        this.activeCompleteHandler = undefined;
      }
      this.isAnimating = false;

      onCompleteCallback?.();

      // Return one-time / returnToIdle clips to Idle without forwarding their repeat or onComplete options.
      if (shouldReturnToIdle) {
        const healthComponent = getActorComponent(this.gameObject, HealthComponent);
        if (this.gameObject && this.gameObject.scene && (!healthComponent || !healthComponent.killed)) {
          this.playAnimation(AnimationType.Idle);
        }
      }
    };
    this.activeCompleteHandler = completeHandler;
    this.sprite.once("animationcomplete", completeHandler);
  }

  private mapOrderTypeToAnimationType(orderType: OrderType): AnimationType | string | null {
    switch (orderType) {
      case OrderType.Attack:
        return this.getAttackAnimationType();
      case OrderType.Build:
        return AnimationType.Build;
      case OrderType.Gather:
        return this.getGatherAnimationType();
      case OrderType.Move:
        return AnimationType.Walk;
      case OrderType.ReturnResources:
        return AnimationType.Walk;
      case OrderType.Stop:
        return AnimationType.Idle;
      case OrderType.Repair:
        return AnimationType.Repair;
      case OrderType.Heal:
        return AnimationType.Heal;
      case OrderType.EnterContainer:
        return AnimationType.Walk;
      case OrderType.RefillMoat:
        return this.getDigOrAttackAnimationType();
      default:
        return AnimationType.Idle;
    }
  }

  private getDigOrAttackAnimationType(): AnimationType | string | null {
    if (this.hasAnimation(AnimationType.Dig)) {
      return AnimationType.Dig;
    }
    const currentAttackAnim = this.getAttackAnimationType();
    if (currentAttackAnim && this.hasAnimation(currentAttackAnim)) {
      return currentAttackAnim;
    }
    const attackComponent = getActorComponent(this.gameObject, AttackComponent);
    const configuredAttackAnim = attackComponent
      ?.getAttacks?.()
      .find((attack) => !!attack.animationType)?.animationType;
    if (configuredAttackAnim && this.hasAnimation(configuredAttackAnim)) {
      return configuredAttackAnim;
    }
    for (const fallback of [
      AnimationType.Slash,
      AnimationType.Smash,
      AnimationType.Thrust,
      AnimationType.Shoot,
      AnimationType.Build,
      AnimationType.Cast
    ]) {
      if (this.hasAnimation(fallback)) {
        return fallback;
      }
    }
    return null;
  }

  private getAttackAnimationType(): AnimationType | string | null {
    const attackComponent = getActorComponent(this.gameObject, AttackComponent);
    if (!attackComponent) return null;
    const currentAttack = attackComponent.currentAttack;
    if (!currentAttack) return null;
    const attackAnimation = currentAttack.animationType;
    return attackAnimation || null;
  }

  private getGatherAnimationType(): AnimationType | null {
    const gathererComponent = getActorComponent(this.gameObject, GathererComponent);
    if (!gathererComponent) return null;
    return gathererComponent.getGatherAnimation();
  }

  private getWalkVariantForCarriedResources(): AnimationVariant | null {
    const gathererComponent = getActorComponent(this.gameObject, GathererComponent);
    if (!gathererComponent || !gathererComponent.isCarryingResources()) return null;

    const resourceType = gathererComponent.carriedResourceType;
    if (!resourceType) return null;

    switch (resourceType) {
      case ResourceType.Wood:
        return AnimationVariant.CarryingLogs;
      case ResourceType.Stone:
      case ResourceType.Minerals:
        return AnimationVariant.CarryingOre;
      case ResourceType.Food:
        return AnimationVariant.CarryingBasket;
      default:
        return null;
    }
  }

  private destroy() {
    this.directionChangedSubscription?.unsubscribe();
    if (this.activeCompleteHandler && this.sprite) {
      this.sprite.off("animationcomplete", this.activeCompleteHandler);
      this.activeCompleteHandler = undefined;
    }
  }
}
