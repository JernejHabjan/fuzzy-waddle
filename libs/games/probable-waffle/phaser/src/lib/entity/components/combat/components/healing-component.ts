import Phaser from "phaser";
import { getActorComponent } from "../../../../data/actor-component";
import type { Subscription } from "rxjs";
import { HealthComponent } from "./health-component";
import { getGameObjectCurrentTile, onObjectReady } from "../../../../data/game-object-helper";
import { getSceneComponent, getSceneService } from "../../../../world/services/scene-component-helpers";
import { AudioService } from "../../../../world/services/audio.service";
import { SimulationTickService } from "../../../../world/services/simulation-tick.service";
import { SharedActorActionsSfxHealSounds } from "../../../../sfx/shared-actor-actions-sfx";
import { type HealingComponentData } from "@fuzzy-waddle/probable-waffle-protocol";
import type { HealingDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/healing-definition";
import { getPlayerRelation } from "../../../../data/player-relation";
import { DistanceHelper } from "../../../../library/distance-helper";
import { ActorIndexSystem } from "../../../../world/services/ActorIndexSystem";
import { OwnerComponent } from "../../owner-component";
import { FogOfWarComponent } from "../../../../world/tilemap/fog-of-war.component";

export class HealingComponent {
  // onCooldownReady: EventEmitter<GameObject> = new EventEmitter<GameObject>();
  remainingCooldown = 0;
  private cooldownTickSub?: Subscription;
  private simulationTickService?: SimulationTickService;
  private cooldownStartedTick: number | null = null;
  private audioService?: AudioService;
  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    public readonly healingDefinition: HealingDefinition
  ) {
    gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
    // A summon created during a committed tick must subscribe before the next tick.
    onObjectReady(gameObject, this.init, this, healingDefinition.healsNearbyAllies ? null : 0);
  }

  private init() {
    this.audioService = getSceneService(this.gameObject.scene, AudioService);
    this.simulationTickService = getSceneService(this.gameObject.scene, SimulationTickService);
    this.cooldownTickSub = this.simulationTickService?.tick$.subscribe(() => {
      this.onSimulationTick();
    });
  }

  private onSimulationTick(): void {
    if (this.remainingCooldown <= 0 && !this.healingDefinition.healsNearbyAllies) return;
    const currentTick = this.simulationTickService?.currentTick;
    // Guard against subscription-order drift: if cooldown was started this same tick,
    // do not decrement it until the next simulation tick.
    if (currentTick !== undefined && this.cooldownStartedTick === currentTick) {
      return;
    }
    this.remainingCooldown = Math.max(this.remainingCooldown - SimulationTickService.TICK_INTERVAL_MS, 0);
    if (this.remainingCooldown <= 0) {
      this.cooldownStartedTick = null;
      if (this.healingDefinition.healsNearbyAllies) this.pulseHealing();
    }
    // if (this.remainingCooldown <= 0) {
    //   this.onCooldownReady.emit(this.gameObject);
    // }
  }

  heal(target: Phaser.GameObjects.GameObject) {
    if (this.remainingCooldown > 0) return;
    const targetHealthComponent = getActorComponent(target, HealthComponent);
    if (!targetHealthComponent) return;
    targetHealthComponent.heal(this.healingDefinition.healPerCooldown, this.gameObject);
    this.startCooldown();
    this.playHealSound();
  }

  /** The existing saved cooldown also owns the pulse cadence across reloads. */
  private pulseHealing(): void {
    const scene = this.gameObject.scene;
    const owner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
    const index = getSceneService(scene, ActorIndexSystem);
    if (owner === undefined || !index) return;

    this.startCooldown();
    let healed = false;
    for (const actor of index.getAllIdActors()) {
      if (actor === this.gameObject || !actor.active || actor.scene !== scene) continue;
      const health = getActorComponent(actor, HealthComponent);
      if (!health?.alive || !health.isDamaged) continue;
      const relation = getPlayerRelation(scene, owner, getActorComponent(actor, OwnerComponent)?.getOwner());
      if (relation !== "self" && relation !== "ally") continue;
      const distance = DistanceHelper.getTileDistanceBetweenGameObjects(this.gameObject, actor);
      if (distance === null || distance > this.healingDefinition.range) continue;
      health.heal(this.healingDefinition.healPerCooldown, this.gameObject);
      healed = true;
    }
    if (!healed || !this.audioService) return;
    const tile = getGameObjectCurrentTile(this.gameObject);
    const fog = getSceneComponent(scene, FogOfWarComponent);
    if (tile && fog?.getTileVisibility(tile.x, tile.y) === "visible") {
      const sound = SharedActorActionsSfxHealSounds[0];
      if (sound) this.audioService.playSpatialAudioSprite(this.gameObject, sound.key, sound.spriteName);
    }
  }

  private startCooldown(): void {
    this.remainingCooldown = this.healingDefinition.cooldown;
    this.cooldownStartedTick = this.simulationTickService?.currentTick ?? null;
  }

  private playHealSound() {
    const soundDefinitions = SharedActorActionsSfxHealSounds;
    // can be random as it doesn't need to be deterministic
    const soundDefinition = soundDefinitions[Math.floor(Math.random() * soundDefinitions.length)]!;
    this.audioService?.playSpatialAudioSprite(this.gameObject, soundDefinition.key, soundDefinition.spriteName);
  }

  getHealRange() {
    return this.healingDefinition.range;
  }

  private destroy() {
    this.cooldownTickSub?.unsubscribe();
  }

  setData(data: Partial<HealingComponentData>) {
    if (data.remainingCooldown !== undefined) {
      this.remainingCooldown = data.remainingCooldown;
      // Fixes same-tick cooldown drift after snapshot apply.
      this.cooldownStartedTick = this.remainingCooldown > 0 ? (this.simulationTickService?.currentTick ?? null) : null;
    }
  }

  getData(): HealingComponentData {
    return {
      remainingCooldown: this.remainingCooldown
    } satisfies HealingComponentData;
  }
}
