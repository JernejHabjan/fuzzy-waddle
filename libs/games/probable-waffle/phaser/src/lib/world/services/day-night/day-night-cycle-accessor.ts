import type Phaser from "phaser";
import type { ProbableWaffleDayNightPhase } from "@fuzzy-waddle/probable-waffle-protocol";

/**
 * Lightweight scene-scoped runtime hook table registered by DayNightCycleService.
 * Using a WeakMap avoids circular static imports between low-level entity components
 * (HealthComponent, VisionComponent, RandomMovementComponent) and scene services.
 */
export type DayNightRuntimeHooks = {
  isEnabled(): boolean;
  getPhase(): ProbableWaffleDayNightPhase;
  getNormalizedTime(): number;
  getEffectiveVisionRange(actor: Phaser.GameObjects.GameObject, baseRange: number): number;
  getAttackDamageMultiplier(attacker: Phaser.GameObjects.GameObject | undefined): number;
  isActorSleeping(actor: Phaser.GameObjects.GameObject): boolean;
  wakeActor(actor: Phaser.GameObjects.GameObject): void;
};

const sceneHooks = new WeakMap<Phaser.Scene, DayNightRuntimeHooks>();

export function registerDayNightRuntimeHooks(scene: Phaser.Scene, hooks: DayNightRuntimeHooks): void {
  sceneHooks.set(scene, hooks);
}

export function unregisterDayNightRuntimeHooks(scene: Phaser.Scene): void {
  sceneHooks.delete(scene);
}

export function getDayNightRuntimeHooks(scene: Phaser.Scene | undefined | null): DayNightRuntimeHooks | undefined {
  return scene ? sceneHooks.get(scene) : undefined;
}
