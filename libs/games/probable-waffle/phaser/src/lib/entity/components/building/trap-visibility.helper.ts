import type Phaser from "phaser";
import type { PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import type { TrapState } from "@fuzzy-waddle/probable-waffle-protocol";
import { getActorComponent } from "../../../data/actor-component";
import { arePlayersAllied } from "../../../data/player-relation";
import { OwnerComponent } from "../owner-component";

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
  isRevealedToPlayer(playerNumber: PlayerNumber): boolean;
  getState(): TrapState;
}

const concealableTrapComponentTypes = new Set<new (...args: any[]) => ConcealableTrapComponent>();
const enemyConcealedComponentTypes = new Set<new (...args: any[]) => unknown>();

/**
 * Registers a trap component constructor for cross-system concealment queries.
 */
export function registerConcealableTrapComponent(ctor: new (...args: any[]) => ConcealableTrapComponent): void {
  concealableTrapComponentTypes.add(ctor);
}

/**
 * Registers a non-trap component constructor whose actors are concealed and
 * untargetable to non-allied players (e.g. underground tunnel transit groups)
 * without introducing circular module dependencies.
 */
export function registerEnemyConcealedComponent(ctor: new (...args: any[]) => unknown): void {
  enemyConcealedComponentTypes.add(ctor);
}

function hasEnemyConcealedComponent(actor: Phaser.GameObjects.GameObject): boolean {
  for (const ctor of enemyConcealedComponentTypes) {
    if (getActorComponent(actor, ctor)) return true;
  }
  return false;
}

/**
 * Returns the registered trap component attached to an actor, if any.
 */
export function getConcealableTrapComponent(
  actor: Phaser.GameObjects.GameObject
): ConcealableTrapComponent | undefined {
  for (const ctor of concealableTrapComponentTypes) {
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
 * Detection temporarily removes concealment for the casting team.
 */
export function isActorConcealedFromPlayer(
  actor: Phaser.GameObjects.GameObject,
  viewerPlayerNumber: PlayerNumber | undefined
): boolean {
  if (actor.getData?.("tunnelDigging") === true) {
    return true;
  }
  if (viewerPlayerNumber === undefined) return false;
  if (hasEnemyConcealedComponent(actor)) {
    const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
    return owner !== undefined && !arePlayersAllied(actor.scene, viewerPlayerNumber, owner);
  }
  const trap = getConcealableTrapComponent(actor);
  if (!trap || !trap.isConcealedFromEnemies() || trap.isRevealedToPlayer(viewerPlayerNumber)) return false;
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
  if (hasEnemyConcealedComponent(actor)) {
    const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
    return owner !== undefined && !arePlayersAllied(actor.scene, viewerPlayerNumber, owner);
  }
  const trap = getConcealableTrapComponent(actor);
  if (!trap || !trap.isConstructed()) return false;
  const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
  if (owner === undefined) return false;
  return !arePlayersAllied(actor.scene, viewerPlayerNumber, owner);
}
