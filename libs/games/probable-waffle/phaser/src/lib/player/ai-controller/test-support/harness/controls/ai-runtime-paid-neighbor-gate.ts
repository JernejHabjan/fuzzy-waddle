import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import type { ProbableWaffleScene } from "../../../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../../../data/actor-component";
import { getPlayer } from "../../../../../data/scene-data";
import { getPwActorDefinition } from "../../../../../prefabs/definitions/actor-definitions";
import { getSceneService } from "../../../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../../../world/services/simulation-tick.service";
import { CONSTRUCTION_AUTHORITY_EVENT, type ConstructionAuthorityEvent } from
  "../../../../../entity/components/construction/construction-authority-event";
import type { AiRuntimePresetWorld } from "../../presets/setup/ai-runtime-preset-world";

/** Hold only test-owned AI decisions until the already ordered neighbor pays through native authority. */
export function createAiRuntimePaidNeighborGate(scene: ProbableWaffleScene, preset: AiRuntimePresetWorld): (tick: number) => boolean {
  const gate = preset.stagedPaidNeighbor;
  if (!gate) throw new Error("runtime_paid_neighbor_gate_missing");
  let paid = false, failure: string | undefined;
  const observe = (event: ConstructionAuthorityEvent) => {
    if (event.kind !== "resource" || event.operation !== "start_charge") return;
    const host = window.__fuzzyWaddleAiRuntimeBrowserTest;
    const expectedId = host?.game === scene.game ? host.presetApplication?.createdActorIds[gate.fixtureActorId] : undefined;
    const actorId = getActorComponent(event.site, IdComponent)?.id;
    if (!expectedId || actorId !== expectedId) return;
    const definition = getPwActorDefinition(event.site.name, null)?.components?.productionCost?.resources;
    const expectedBank = preset.resourceStarts?.find((entry) => entry.playerNumber === 2)?.amounts;
    const bank = getPlayer(scene, 2)?.getResources();
    const tick = getSceneService(scene, SimulationTickService)?.currentTick;
    if (paid || tick === undefined || tick > gate.deadlineTick || event.ownerArgument !== 2 || event.status !== "returned" ||
      !event.balanceMatches || event.callbackCount !== 1 || event.nestedEmission || event.snapshotRestoreInProgress ||
      !event.site.active || event.site.scene !== scene || !definition || !event.configuredCost || !event.requested ||
      !expectedBank || !bank || Object.values(ResourceType).some((type) =>
        expectedBank[type] === undefined || bank[type] !== expectedBank[type] ||
        (definition[type] ?? 0) !== (event.configuredCost?.[type] ?? 0) ||
        (definition[type] ?? 0) !== (event.requested?.[type] ?? 0))) {
      failure = "runtime_paid_neighbor_invalid_charge";
      return;
    }
    paid = true;
  };
  scene.events.on(CONSTRUCTION_AUTHORITY_EVENT, observe);
  const cleanup = () => {
    scene.events.off(CONSTRUCTION_AUTHORITY_EVENT, observe);
    scene.events.off("shutdown", cleanup);
    scene.events.off("destroy", cleanup);
  };
  scene.events.once("shutdown", cleanup);
  scene.events.once("destroy", cleanup);
  return (tick) => {
    if (failure) throw new Error(failure);
    if (!paid && tick > gate.deadlineTick) throw new Error("runtime_paid_neighbor_deadline_missed");
    return !paid;
  };
}
