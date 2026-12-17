import type Phaser from "phaser";
import type { PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import type { TrapState } from "@fuzzy-waddle/probable-waffle-protocol";
import { getActorComponent } from "../../../data/actor-component";
import { arePlayersAllied } from "../../../data/player-relation";
import { OwnerComponent } from "../owner-component";
import { TunnelTransitGroupComponent } from "./tunnel-transit-group-component";

/** Scene event emitted whenever a trap's visibility or concealment state changes. */
export const TRAP_VISIBILITY_CHANGED_EVENT = "trap-visibility-changed";

/**
 * Lightweight component contract registered by trap components so visibility,
 * selection, combat, and placement systems can query trap concealment without
 * introducing circular module dependencies.
 */
export interface ConcealableTrapComponent {
  isConstructed(): boolean;
  isConcealedFromEnemies(): boolean;
  getState(): TrapState;
}

function getConcealableTrapComponentTypes(): Set<new (...args: any[]) => ConcealableTrapComponent> {
  const holder = getConcealableTrapComponentTypes as typeof getConcealableTrapComponentTypes & {
    types?: Set<new (...args: any[]) => ConcealableTrapComponent>;
  };
  return (holder.types ??= new Set());
}

/**
 * Registers a trap component constructor for cross-system concealment queries.
 */
export function registerConcealableTrapComponent(ctor: new (...args: any[]) => ConcealableTrapComponent): void {
  getConcealableTrapComponentTypes().add(ctor);
}

/**
 * Returns the registered trap component attached to an actor, if any.
 */
export function getConcealableTrapComponent(
  actor: Phaser.GameObjects.GameObject
): ConcealableTrapComponent | undefined {
  for (const ctor of getConcealableTrapComponentTypes()) {
    const component = getActorComponent(actor, ctor);
    if (component) return component;
  }
  return undefined;
}

/**
 * Returns true if the actor is a ground trap (under construction, armed, or triggered).
 */
export function isActorTrap(actor: Phaser.GameObjects.GameObject): boolean {
  return getConcealableTrapComponent(actor) !== undefined;
}

/**
 * Returns true when the actor is a constructed, still-armed ground trap.
 * Used to render armed traps slightly beneath ground units walking on the same tile.
 */
export function isActorArmedGroundTrap(actor: Phaser.GameObjects.GameObject): boolean {
  return getConcealableTrapComponent(actor)?.isConcealedFromEnemies() ?? false;
}

/**
 * Returns true when an actor is currently concealed from `viewerPlayerNumber`.
 *
 * A trap is concealed from enemies once constructed and still `"armed"`. It remains
 * visible to its owner, allied players, and neutral/spectator callers (`undefined`),
 * and becomes visible to everyone while under construction or once `"triggered"`.
 */
export function isActorConcealedFromPlayer(
  actor: Phaser.GameObjects.GameObject,
  viewerPlayerNumber: PlayerNumber | undefined
): boolean {
  if (actor.getData?.("tunnelDigging") === true) {
    return true;
  }
  if (viewerPlayerNumber === undefined) return false;
  if (getActorComponent(actor, TunnelTransitGroupComponent)) {
    const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
    return owner !== undefined && !arePlayersAllied(actor.scene, viewerPlayerNumber, owner);
  }
  const trap = getConcealableTrapComponent(actor);
  if (!trap || !trap.isConcealedFromEnemies()) return false;
  const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
  if (owner === undefined) return false;
  return !arePlayersAllied(actor.scene, viewerPlayerNumber, owner);
}

/**
 * Returns true when enemy combat targeting/auto-acquisition should ignore this actor.
 *
 * Traps under construction remain attackable by enemies; once finished (both armed
 * and already-sprung), enemies ignore them as combat targets and melee cleave victims.
 */
export function isActorUntargetableByEnemy(
  actor: Phaser.GameObjects.GameObject,
  viewerPlayerNumber: PlayerNumber | undefined
): boolean {
  if (actor.getData?.("tunnelDigging") === true) {
    return true;
  }
  if (viewerPlayerNumber === undefined) return false;
  if (getActorComponent(actor, TunnelTransitGroupComponent)) {
    const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
    return owner !== undefined && !arePlayersAllied(actor.scene, viewerPlayerNumber, owner);
  }
  const trap = getConcealableTrapComponent(actor);
  if (!trap || !trap.isConstructed()) return false;
  const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
  if (owner === undefined) return false;
  return !arePlayersAllied(actor.scene, viewerPlayerNumber, owner);
}
