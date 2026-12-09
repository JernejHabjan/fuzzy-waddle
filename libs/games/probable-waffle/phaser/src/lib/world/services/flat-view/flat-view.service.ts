import Phaser from "phaser";
import { BehaviorSubject, Subscription } from "rxjs";
import type { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../data/actor-component";
import { isSceneActive } from "../../../data/game-object-helper";
import { ActorDataChangedEvent } from "../../../data/actor-data";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { RepresentableComponent } from "../../../entity/components/representable-component";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { GateComponent } from "../../../entity/components/building/gate-component";
import { FlyingComponent } from "../../../entity/components/movement/flying-component";
import type { FogShade } from "../../tilemap/fog-of-war/fog-scenery";
import { FogScenery } from "../../tilemap/fog-of-war/fog-scenery";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { NavigationService } from "../navigation.service";
import { getSceneService } from "../scene-component-helpers";
import { resolveActorFlatViewSpec, type ResolvedFlatViewSpec } from "./flat-view-policy";
import { FlatViewProxy } from "./flat-view-proxy";
import { registerFlatViewAdapter, unregisterFlatViewAdapter, type FlatViewQueryAdapter } from "./flat-view-owner";

/**
 * Local-only presentation service for Stronghold-style flattened landscape (z-collapse) view.
 *
 * Keeps simulation state (`logicalWorldTransform`, navigation, `StateHashService`) untouched while
 * collapsing tall buildings, fortifications, trees, and static cliff obstacles into flat ground-plane
 * isometric tiles with updated hitboxes, visual bounds, and flattened unit elevation.
 */
export class FlatViewService implements FlatViewQueryAdapter {
  private readonly _isFlattened = new BehaviorSubject<boolean>(false);
  readonly isFlattened$ = this._isFlattened.asObservable();

  private readonly collapsedActors = new Map<
    Phaser.GameObjects.GameObject,
    {
      readonly actor: Phaser.GameObjects.GameObject;
      readonly spec: ResolvedFlatViewSpec;
      readonly proxy: FlatViewProxy;
      readonly originalAlpha: number;
      readonly disabledInputs: Set<Phaser.GameObjects.GameObject>;
      readonly onDestroyedOrKilled: () => void;
      readonly onRebuildNeeded: () => void;
    }
  >();
  private readonly sceneryFog = new FogScenery();
  private readonly lastSceneryFogShade = new WeakMap<Phaser.GameObjects.GameObject, FogShade | undefined>();

  private flattened = false;
  private externalModalOpen = false;
  private externalModalSubscription?: Subscription;
  private actorRegisteredSubscription?: Subscription;
  private actorUnregisteredSubscription?: Subscription;
  private actorIndex?: ActorIndexSystem;
  private destroyed = false;

  constructor(
    private readonly scene: ProbableWaffleScene,
    private readonly tilemap: Phaser.Tilemaps.Tilemap,
    actorIndex?: ActorIndexSystem
  ) {
    this.actorIndex = actorIndex ?? getSceneService(scene, ActorIndexSystem);
    registerFlatViewAdapter(scene, this);
    this.bindEvents();
  }

  get isFlattened(): boolean {
    return this.flattened;
  }

  toggle(): boolean {
    this.setFlattened(!this.flattened);
    return this.flattened;
  }

  setFlattened(enabled: boolean): void {
    if (this.destroyed || this.flattened === enabled) return;

    this.flattened = enabled;
    if (enabled) {
      this.enterFlatView();
    } else {
      this.exitFlatView();
    }

    this.refreshElevatedActors();
    // Notify subscribers only after proxies and elevated unit transforms reflect the new state.
    this._isFlattened.next(enabled);
  }

  /** Returns true when the given actor is currently represented by a flat ground proxy. */
  isActorFlattened(actor: Phaser.GameObjects.GameObject): boolean {
    return this.flattened && this.collapsedActors.has(actor);
  }

  /** Returns the world-space visual bounding rectangle of a flattened actor's pad, if active. */
  getFlatProxyVisualBounds(actor: Phaser.GameObjects.GameObject): Phaser.Geom.Rectangle | null {
    if (!this.flattened) return null;
    const entry = this.collapsedActors.get(actor);
    if (!entry) return null;
    const bounds = entry.proxy.visualBounds;
    return new Phaser.Geom.Rectangle(bounds.x, bounds.y, bounds.width, bounds.height);
  }

  /** Returns the render depth of a flattened actor's pad, if active. */
  getFlatProxyDepth(actor: Phaser.GameObjects.GameObject): number | null {
    if (!this.flattened) return null;
    return this.collapsedActors.get(actor)?.proxy.depth ?? null;
  }

  /**
   * Returns the visual Z offset to apply when projecting an actor's rendered Y coordinate.
   * Non-flying ground actors elevated on walls/towers/stairs drop to z = 0 while flattened.
   */
  getEffectiveRenderedZ(actor: Phaser.GameObjects.GameObject, logicalZ: number): number {
    if (!this.flattened) return logicalZ;
    if (getActorComponent(actor, FlyingComponent)) return logicalZ;
    return 0;
  }

  /** Receives FogOfWar scenery shading so flattened trees and cliff blocks match tile fog state. */
  syncSceneryFog(actor: Phaser.GameObjects.GameObject, shade: FogShade | undefined): void {
    this.lastSceneryFogShade.set(actor, shade);
    const entry = this.collapsedActors.get(actor);
    if (entry) {
      entry.proxy.applySceneryFog(this.sceneryFog, shade);
    }
  }

  private bindEvents(): void {
    const updateEvent = Phaser.Scenes.Events.UPDATE ?? "update";
    this.scene.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.scene.events.on(updateEvent, this.onSceneUpdate, this);
    this.scene.events.on(NavigationService.UpdateNavigationEvent, this.onNavigationUpdated, this);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);

    this.actorRegisteredSubscription = this.actorIndex?.actorRegistered.subscribe(this.onActorRegistered);
    this.actorUnregisteredSubscription = this.actorIndex?.actorUnregistered.subscribe(this.onActorUnregistered);

    this.externalModalSubscription = this.scene.communicator?.allScenes?.subscribe((event) => {
      if (event.name === "external-modal-opened") {
        this.externalModalOpen = true;
      } else if (event.name === "external-modal-closed") {
        this.externalModalOpen = false;
      }
    });
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.destroyed || this.externalModalOpen) return;
    if (event.code !== "Space" || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (isTypingTarget(event.target)) return;

    event.preventDefault();
    this.toggle();
  }

  private onActorRegistered = (actor: Phaser.GameObjects.GameObject): void => {
    if (!this.flattened || this.destroyed) return;
    this.tryCollapseActor(actor);
  };

  private onActorUnregistered = (actor: Phaser.GameObjects.GameObject): void => {
    this.restoreActor(actor);
  };

  private onNavigationUpdated(): void {
    if (!this.flattened || this.destroyed) return;

    // Newly constructed or rebuilt structures may swap child sprites or change footprint/blocking tiles.
    for (const entry of Array.from(this.collapsedActors.values())) {
      if (!entry.actor.active || getActorComponent(entry.actor, HealthComponent)?.killed) {
        this.restoreActor(entry.actor);
        continue;
      }
      this.disableInputRecursive(entry.actor, entry.disabledInputs);
      entry.proxy.rebuild();
      this.reapplySceneryFog(entry.actor, entry.proxy);
    }

    this.scanSceneForCollapsibleActors();
  }

  private onSceneUpdate(): void {
    if (!this.flattened || this.destroyed) return;

    for (const entry of this.collapsedActors.values()) {
      if (!entry.actor.active) {
        this.restoreActor(entry.actor);
        continue;
      }
      const alphaTarget = entry.actor as unknown as Phaser.GameObjects.Components.Alpha;
      if (
        typeof alphaTarget.alpha === "number" &&
        alphaTarget.alpha !== 0 &&
        typeof alphaTarget.setAlpha === "function"
      ) {
        alphaTarget.setAlpha(0);
      }
      entry.proxy.syncVisibility();
    }
  }

  private enterFlatView(): void {
    this.scanSceneForCollapsibleActors();
  }

  private exitFlatView(): void {
    for (const actor of Array.from(this.collapsedActors.keys())) {
      this.restoreActor(actor);
    }
  }

  private scanSceneForCollapsibleActors(): void {
    if (!isSceneActive(this.scene)) return;
    const children = this.scene.children?.list;
    if (!children) return;

    // Snapshot the list because creating proxy containers appends to scene.children.
    for (const child of children.slice()) {
      if (this.collapsedActors.has(child)) continue;
      this.tryCollapseActor(child);
    }
  }

  private tryCollapseActor(actor: Phaser.GameObjects.GameObject): void {
    if (this.collapsedActors.has(actor)) return;
    const spec = resolveActorFlatViewSpec(actor);
    if (!spec) return;

    const alphaTarget = actor as unknown as Phaser.GameObjects.Components.Alpha;
    const originalAlpha = typeof alphaTarget.alpha === "number" ? alphaTarget.alpha : 1;
    const disabledInputs = new Set<Phaser.GameObjects.GameObject>();

    const proxy = new FlatViewProxy(this.scene, this.tilemap, actor, spec);
    if (typeof alphaTarget.setAlpha === "function") {
      alphaTarget.setAlpha(0);
    }
    this.disableInputRecursive(actor, disabledInputs);

    const onDestroyedOrKilled = () => this.restoreActor(actor);
    const onRebuildNeeded = () => {
      const current = this.collapsedActors.get(actor);
      if (!current) return;
      this.disableInputRecursive(actor, current.disabledInputs);
      current.proxy.rebuild();
      this.reapplySceneryFog(actor, current.proxy);
    };

    actor.once(Phaser.GameObjects.Events.DESTROY, onDestroyedOrKilled);
    actor.once(HealthComponent.KilledEvent, onDestroyedOrKilled);
    actor.on(GateComponent.StateChangedEvent, onRebuildNeeded);
    actor.on(OwnerComponent.OwnerColorAppliedEvent, onRebuildNeeded);
    actor.on(OwnerComponent.OwnerChangedEvent, onRebuildNeeded);
    actor.on(ActorDataChangedEvent, onRebuildNeeded);

    const entry = {
      actor,
      spec,
      proxy,
      originalAlpha,
      disabledInputs,
      onDestroyedOrKilled,
      onRebuildNeeded
    };
    this.collapsedActors.set(actor, entry);
    this.reapplySceneryFog(actor, proxy);
  }

  private restoreActor(actor: Phaser.GameObjects.GameObject): void {
    const entry = this.collapsedActors.get(actor);
    if (!entry) return;
    this.collapsedActors.delete(actor);

    actor.off(Phaser.GameObjects.Events.DESTROY, entry.onDestroyedOrKilled);
    actor.off(HealthComponent.KilledEvent, entry.onDestroyedOrKilled);
    actor.off(GateComponent.StateChangedEvent, entry.onRebuildNeeded);
    actor.off(OwnerComponent.OwnerColorAppliedEvent, entry.onRebuildNeeded);
    actor.off(OwnerComponent.OwnerChangedEvent, entry.onRebuildNeeded);
    actor.off(ActorDataChangedEvent, entry.onRebuildNeeded);

    if (actor.active && actor.scene) {
      const alphaTarget = actor as unknown as Phaser.GameObjects.Components.Alpha;
      if (typeof alphaTarget.setAlpha === "function") {
        alphaTarget.setAlpha(entry.originalAlpha);
      }
      for (const target of entry.disabledInputs) {
        if (target.active && target.input) {
          target.input.enabled = true;
        }
      }
    }

    entry.disabledInputs.clear();
    entry.proxy.destroy();
  }

  private disableInputRecursive(
    gameObject: Phaser.GameObjects.GameObject,
    disabledInputs: Set<Phaser.GameObjects.GameObject>
  ): void {
    if (gameObject.input?.enabled) {
      gameObject.input.enabled = false;
      disabledInputs.add(gameObject);
    }
    if (gameObject instanceof Phaser.GameObjects.Container) {
      for (const child of gameObject.list) {
        this.disableInputRecursive(child, disabledInputs);
      }
    }
  }

  private reapplySceneryFog(actor: Phaser.GameObjects.GameObject, proxy: FlatViewProxy): void {
    const shade = this.lastSceneryFogShade.get(actor);
    if (shade !== undefined) {
      proxy.applySceneryFog(this.sceneryFog, shade);
    }
  }

  private refreshElevatedActors(): void {
    const children = this.scene.children?.list;
    if (!children) return;
    for (const child of children) {
      if (!child.active) continue;
      const representable = getActorComponent(child, RepresentableComponent);
      if (!representable) continue;
      if (representable.logicalWorldTransform.z !== 0) {
        representable.refreshRenderedTransform();
      }
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.flattened = false;
    unregisterFlatViewAdapter(this.scene, this);

    const updateEvent = Phaser.Scenes.Events.UPDATE ?? "update";
    this.scene.input?.keyboard?.off("keydown", this.onKeyDown, this);
    this.scene.events?.off(updateEvent, this.onSceneUpdate, this);
    this.scene.events?.off(NavigationService.UpdateNavigationEvent, this.onNavigationUpdated, this);
    this.actorRegisteredSubscription?.unsubscribe();
    this.actorRegisteredSubscription = undefined;
    this.actorUnregisteredSubscription?.unsubscribe();
    this.actorUnregisteredSubscription = undefined;
    this.externalModalSubscription?.unsubscribe();
    this.externalModalSubscription = undefined;

    for (const actor of Array.from(this.collapsedActors.keys())) {
      this.restoreActor(actor);
    }
    this._isFlattened.complete();
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as HTMLElement).tagName !== "string") return false;
  const element = target as HTMLElement;
  const tagName = element.tagName.toUpperCase();
  return tagName === "INPUT" || tagName === "TEXTAREA" || element.isContentEditable;
}
