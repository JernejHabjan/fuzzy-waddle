import Phaser from "phaser";
import { Subscription } from "rxjs";
import type { ProbableWaffleScene } from "../../../../../core/probable-waffle.scene";
import { NavigationService } from "../../../../../world/services/navigation.service";
import { SimulationTickService } from "../../../../../world/services/simulation-tick.service";
import { getSceneService, getSceneSystem } from "../../../../../world/services/scene-component-helpers";
import { AiPlayerHandler } from "../../../commands/ai-player-handler";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../../../data/actor-component";
import { isRecord, hasOnlyKeys } from "../../harness/fixtures/ai-runtime-fixture-values";
import type { AiRuntimePresetWorld } from "../../presets/setup/ai-runtime-preset-world";
import { recordAiRuntimePresetEvent } from "../../browser/ai-runtime-browser-test-config";

/** Finite actor-scoped route-service failures/delays; never native map connectivity or consumed strategic state. */
export function validAiRuntimeRouteOutages(value: unknown, roles: ReadonlySet<string>): boolean {
  if (value === undefined) return true;
  if (!Array.isArray(value) || value.length > 8) return false;
  const ids = new Set<string>();
  return value.every((entry) => {
    if (!isRecord(entry) || !hasOnlyKeys(entry, ["id", "fromTick", "throughTick", "fixtureActorIds", "mode", "membership"]))
      return false;
    const id = entry["id"], from = entry["fromTick"], through = entry["throughTick"], actors = entry["fixtureActorIds"];
    if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(id) || ids.has(id) ||
        typeof from !== "number" || !Number.isSafeInteger(from) || from < 1 || typeof through !== "number" ||
        !Number.isSafeInteger(through) || through < from || through > 100000 || through - from > 1000 ||
        !Array.isArray(actors) || !actors.length || actors.length > 32 || new Set(actors).size !== actors.length ||
        actors.some((role) => typeof role !== "string" || !roles.has(role)) ||
        entry["membership"] !== undefined && !["optional_passenger", "indispensable_builder"].includes(String(entry["membership"])) ||
        entry["mode"] !== undefined && (typeof entry["mode"] !== "string" ||
          !["null", "pending", "error"].includes(entry["mode"]))) return false;
    ids.add(id);
    return true;
  });
}

/** Fixed simulation deadlines release retained native calls; shutdown resolves null without invoking a dead scene. */
export function installAiRuntimeRouteOutages(
  scene: ProbableWaffleScene, preset: AiRuntimePresetWorld,
  actors: ReadonlyMap<string, Phaser.GameObjects.GameObject>
): void {
  if (!preset.routeOutages?.length) return;
  const navigation = getSceneService(scene, NavigationService), clock = getSceneService(scene, SimulationTickService);
  if (!navigation || !clock) throw new Error("runtime_route_outage_services_missing");
  const entries = preset.routeOutages.map((entry) => ({ ...entry,
    actors: entry.fixtureActorIds.map((role) => {
      const actor = actors.get(role);
      if (!actor || actor.scene !== scene) throw new Error(`runtime_route_outage_actor_missing:${role}`);
      return actor;
    }), observed: false, pinnedActorId: null as string | null }));
  const cleanup = new Subscription();
  let disposed = false;
  const pending: { throughTick: number; release: (shutdown: boolean) => void }[] = [];
  const inFlight = new Set<() => void>();
  const lastTick = Math.max(...entries.map((entry) => entry.throughTick));
  let releasing = false;
  const finishWhenIdle = () => {
    if (!cleanup.closed && !releasing && clock.currentTick > lastTick && !pending.length && !inFlight.size)
      cleanup.unsubscribe();
  };
  const blocked = (actor: Phaser.GameObjects.GameObject) => {
    if (cleanup.closed || actor.scene !== scene) return undefined;
    const actorId = getActorComponent(actor, IdComponent)?.id;
    const entry = entries.find((entry) => {
      if (clock.currentTick < entry.fromTick || clock.currentTick > entry.throughTick || !entry.actors.includes(actor)) return false;
      if (!entry.membership) return true;
      if (entry.pinnedActorId) return entry.pinnedActorId === actorId;
      const manifest = getSceneSystem(scene, AiPlayerHandler)?.getAiPlayerController(2)?.getBrainState()?.transport
        .filter((plan) => !["completed", "cancelled", "failed"].includes(plan.phase))
        .flatMap((plan) => plan.lifecycle?.manifest ?? []);
      const member = manifest?.find((member) => entry.membership === "optional_passenger" ? !member.indispensable :
        member.indispensable && member.role === "builder");
      if (!actorId || member?.actorId !== actorId) return false;
      entry.pinnedActorId = actorId;
      return true;
    });
    if (!entry) return undefined;
    if (!entry.observed) {
      entry.observed = true;
      recordAiRuntimePresetEvent({ id: entry.id, tick: clock.currentTick, affectedActors: 1,
        subjectName: actor.name, affectedActorId: getActorComponent(actor, IdComponent)?.id ?? null });
    }
    return entry;
  };
  const original = navigation.findPathFromGameObjectToTile;
  const dynamic = navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers;
  const live = (actor: Phaser.GameObjects.GameObject) =>
    !disposed && actor.scene === scene && scene.sys?.isActive() !== false;
  const invoke = (actor: Phaser.GameObjects.GameObject, call: () => ReturnType<typeof original>): ReturnType<typeof original> => {
    if (!live(actor)) return Promise.resolve(null);
    const entry = blocked(actor);
    if (!entry) return call();
    if (entry.mode === "error") return Promise.reject(new Error(`runtime_route_service_error:${entry.id}`));
    if (entry.mode !== "pending") return Promise.resolve(null);
    if (pending.length >= 32) return Promise.reject(new Error("runtime_route_pending_budget_exceeded"));
    return new Promise((resolve, reject) => {
      pending.push({ throughTick: entry.throughTick, release: (shutdown) => {
        if (shutdown || !live(actor)) { resolve(null); return; }
        let settled = false;
        const finish = (path: Awaited<ReturnType<typeof original>>, failed = false, error?: unknown) => {
          if (settled) return;
          settled = true;
          inFlight.delete(cancel);
          if (failed && live(actor)) reject(error);
          else resolve(live(actor) ? path : null);
          finishWhenIdle();
        };
        const cancel = () => finish(null);
        inFlight.add(cancel);
        try {
          Promise.resolve(call()).then((path) => finish(path), (error: unknown) => finish(null, true, error));
        } catch (error) {
          finish(null, true, error);
        }
      } });
    });
  };
  const simpleWrapper: typeof original = (actor, to) => invoke(actor, () => original.call(navigation, actor, to));
  const dynamicWrapper: typeof dynamic = (actor, to, blockers) =>
    invoke(actor, () => dynamic.call(navigation, actor, to, blockers));
  navigation.findPathFromGameObjectToTile = simpleWrapper;
  navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers = dynamicWrapper;
  cleanup.add(() => {
    for (const entry of pending.splice(0)) entry.release(disposed);
    if (disposed) for (const cancel of [...inFlight]) cancel();
    if (navigation.findPathFromGameObjectToTile === simpleWrapper) navigation.findPathFromGameObjectToTile = original;
    if (navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers === dynamicWrapper)
      navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers = dynamic;
  });
  const shutdown = () => { disposed = true; cleanup.unsubscribe(); };
  cleanup.add(clock.tick$.subscribe({
    next: () => {
      const due = pending.filter((entry) => clock.currentTick > entry.throughTick);
      for (const entry of due) pending.splice(pending.indexOf(entry), 1);
      releasing = true;
      try {
        for (const entry of due) entry.release(false);
      } finally {
        releasing = false;
      }
      finishWhenIdle();
    },
    // The clock is a scene-owned service; its completion still fences retained work if
    // an earlier scene listener aborts Phaser's SHUTDOWN event dispatch.
    complete: shutdown
  }));
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, shutdown);
  scene.events.once(Phaser.Scenes.Events.DESTROY, shutdown);
  cleanup.add(scene.onShutdown.subscribe(shutdown));
  cleanup.add(() => scene.events.off(Phaser.Scenes.Events.SHUTDOWN, shutdown));
  cleanup.add(() => scene.events.off(Phaser.Scenes.Events.DESTROY, shutdown));
}
