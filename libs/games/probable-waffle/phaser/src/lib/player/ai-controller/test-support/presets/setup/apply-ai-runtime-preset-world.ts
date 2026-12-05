import { CampaignContentAllowanceService } from "@fuzzy-waddle/probable-waffle-campaign";
import { applyAiRuntimeRecoveryStart } from "../../harness/controls/apply-ai-runtime-recovery-start";
import { bindAiRuntimeExistingActors } from "./bind-ai-runtime-existing-actors";
import { applyAiRuntimeConstructionOrders } from "../../construction/apply-ai-runtime-construction-orders";
import { captureAiRuntimePlacementClearance } from "../../construction/capture-ai-runtime-placement-clearance";
import { applyAiRuntimeSourceStocks } from "../../economy/setup/ai-runtime-source-stocks";
import { applyAiRuntimeHealthStarts } from "../../harness/capture/ai-runtime-health-starts";
import { requiresScheduledAiRuntimePresetSetup } from "./ai-runtime-preset-setup-requirement";
import { applyAiRuntimeTerrainPatches } from "../../navigation/controls/ai-runtime-terrain-patches";
import { installAiRuntimeRouteOutages } from "../../navigation/controls/ai-runtime-route-outages";
import { installAiRuntimeReceiptFault } from "../../authority/controls/install-ai-runtime-receipt-fault";
import { ActorIndexSystem } from "../../../../../world/services/ActorIndexSystem";
import { getSceneService } from "../../../../../world/services/scene-component-helpers";
import { NavigationService } from "../../../../../world/services/navigation.service";
import { TechTreeService } from "../../../../../data/tech-tree/tech-tree.service";
import { installAiRuntimeProductionRallies } from "../../production/lifecycle/install-ai-runtime-production-rallies";
import { installAiRuntimePresetControls } from "../controls/install-ai-runtime-preset-controls";
import { environment } from "@fuzzy-waddle/environments/environment";
import type Phaser from "phaser";
import { ObjectNames, ResourceType, type PlayerStateResources } from "@fuzzy-waddle/probable-waffle-protocol";
import { emitResource, getPlayer } from "../../../../../data/scene-data";
import { getActorComponent } from "../../../../../data/actor-component";
import { getPwActorDefinition } from "../../../../../prefabs/definitions/actor-definitions";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { OrderData } from "../../../../../ai/OrderData";
import { OrderType } from "../../../../../ai/order-type";
import { GathererComponent } from "../../../../../entity/components/resource/gatherer-component";
import { ConstructionSiteComponent } from "../../../../../entity/components/construction/construction-site-component";
import { ResourceSourceComponent } from "../../../../../entity/components/resource/resource-source-component";
import { TendableComponent } from "../../../../../entity/components/tendable/tendable-component";
import { PawnAiController } from "../../../../../prefabs/ai-agents/controller/pawn-ai-controller";
import type GameProbableWaffleScene from "../../../../../world/scenes/GameProbableWaffleScene";
import type { SceneActorCreator } from "../../../../../world/services/scene-actor-creator";
import { scheduleAiRuntimePresetSetup } from "./schedule-ai-runtime-preset-setup";
import { applyAiRuntimePresetQueues } from "./apply-ai-runtime-preset-queues";
import { installAiRuntimeProductionCapture } from "../../production/capture/install-ai-runtime-production-capture";
import { mountAiRuntimeBundleImport } from "../../../../../prefabs/gui/debug/ai-runtime-bundle-import";
import { installAiRuntimePresetEvents } from "../controls/install-ai-runtime-preset-events";
import { assertAiRuntimePresetRoster } from "../validation/assert-ai-runtime-preset-roster";
import { recordAiRuntimePresetApplication } from "../../browser/ai-runtime-browser-test-config";
import { readAiRuntimeSceneConfig } from "../../browser/ai-runtime-scene-config";

/** Applies a validated preset after normal map indexing and before the first simulation tick or AI observation. */
export function applyAiRuntimePresetWorld(scene: GameProbableWaffleScene, creator: SceneActorCreator): void {
  if (environment.production) return;
  installAiRuntimeProductionCapture(scene);
  mountAiRuntimeBundleImport(scene);
  // A save owns actors, balances and queues. Restore only authored fixture terrain, which is map geometry and
  // intentionally is not part of the game save payload; skip actor-sensitive footprint filtering on reload.
  if (scene.baseGameData.gameInstance.gameInstanceMetadata.data.startOptions.loadFromSave) {
    const savedPreset = readAiRuntimeSceneConfig(scene.game)?.presetWorld;
    if (savedPreset?.terrainPatches?.length) {
      applyAiRuntimeTerrainPatches(scene.tilemap, { terrainPatches: savedPreset.terrainPatches });
      scene.events.emit(NavigationService.UpdateNavigationEvent);
    }
    return;
  }
  const preset = readAiRuntimeSceneConfig(scene.game)?.presetWorld;
  if (!preset) return;
  assertAiRuntimePresetRoster(scene, preset);
  const validOwners = new Set(
    scene.players.map((player) => player.playerNumber).filter((owner) => owner !== undefined)
  );
  for (const actor of preset.actors) {
    if (actor.owner === null) {
      if (!getPwActorDefinition(actor.actorName, null)?.components?.resourceSource) {
        throw new Error(`runtime_preset_neutral_not_resource_source:${actor.fixtureActorId}`);
      }
    } else if (!validOwners.has(actor.owner)) {
      throw new Error(`runtime_preset_unknown_owner:${actor.fixtureActorId}`);
    }
    if (
      Math.abs(actor.position.x) > scene.tilemap.widthInPixels ||
      actor.position.y < 0 ||
      actor.position.y > scene.tilemap.heightInPixels ||
      Math.abs(actor.position.z) > scene.tilemap.heightInPixels
    ) {
      throw new Error(`runtime_preset_position_out_of_bounds:${actor.fixtureActorId}`);
    }
  }
  for (const grant of preset.resourceGrants) {
    if (!validOwners.has(grant.playerNumber)) throw new Error("runtime_preset_resource_owner_unknown");
  }
  for (const start of preset.resourceStarts ?? []) {
    if (!validOwners.has(start.playerNumber)) throw new Error("runtime_preset_resource_start_owner_unknown");
  }
  for (const event of preset.events ?? []) {
    if (!validOwners.has(event.owner)) throw new Error(`runtime_preset_event_owner_unknown:${event.id}`);
  }
  for (const queue of preset.queues ?? []) {
    const producer = [...preset.actors, ...(preset.existingActorBindings ?? [])].find(
      (actor) => actor.fixtureActorId === queue.producerFixtureActorId
    );
    const available =
      producer && getPwActorDefinition(producer.actorName, null)?.components?.production?.availableProduceActors;
    const cost = getPwActorDefinition(queue.actorName, null)?.components?.productionCost;
    if (!available?.includes(queue.actorName) || !cost) {
      throw new Error(`runtime_preset_unsupported_queue:${queue.producerFixtureActorId}`);
    }
  }
  const createdActorNames: string[] = [];
  const createdActors = new Map<string, Phaser.GameObjects.GameObject>();
  const createdActorIds: Record<string, string> = {};
  bindAiRuntimeExistingActors(scene, preset, createdActors, createdActorIds);
  for (const actor of preset.actors) {
    const created = creator.createFinishedActor(
      actor.actorName as ObjectNames,
      actor.position,
      actor.owner ?? undefined
    );
    if (!created) throw new Error(`runtime_preset_actor_creation_failed:${actor.fixtureActorId}`);
    const actorId = getActorComponent(created, IdComponent)?.id;
    if (!actorId) throw new Error(`runtime_preset_actor_id_missing:${actor.fixtureActorId}`);
    createdActorNames.push(created.name);
    createdActors.set(actor.fixtureActorId, created);
    createdActorIds[actor.fixtureActorId] = actorId;
  }
  if (preset.terrainPatches?.length) {
    applyAiRuntimeTerrainPatches(scene.tilemap, preset, getSceneService(scene, ActorIndexSystem)?.getAllIdActors());
    scene.events.emit(NavigationService.UpdateNavigationEvent);
  }
  applyAiRuntimeSourceStocks(preset, createdActors);
  for (const crop of preset.cropStarts ?? []) {
    const actor = createdActors.get(crop.fixtureActorId);
    const tendable = actor ? getActorComponent(actor, TendableComponent) : undefined;
    if (!tendable) throw new Error(`runtime_preset_crop_start_invalid:${crop.fixtureActorId}`);
    tendable.setData({ growthPercent: crop.growthPercent });
  }
  const completeSetup = () => {
    if (preset.disallowedActors?.length) {
      const allowances = getSceneService(scene, CampaignContentAllowanceService);
      if (!allowances) throw new Error("runtime_preset_allowance_service_missing");
      for (const entry of preset.disallowedActors)
        allowances.setOverride(entry.playerNumber, "actor", entry.actorName, false);
    }
    assertAiRuntimePresetRoster(scene, preset);
    for (const grant of preset.resourceGrants) {
      emitResource(scene, "resource.added", grant.amounts as Partial<PlayerStateResources>, grant.playerNumber);
    }
    applyAiRuntimeHealthStarts(preset, createdActors);
    const techTree = getSceneService(scene, TechTreeService);
    if ((preset.completedResearch?.length ?? 0) > 0) {
      if (!techTree) throw new Error("runtime_preset_research_service_missing");
      for (const research of preset.completedResearch ?? []) {
        if (!scene.players.some((player) => player.playerNumber === research.playerNumber))
          throw new Error(`runtime_preset_research_player_missing:${research.playerNumber}`);
        techTree.registerResearchComplete(research.playerNumber, research.researchType);
      }
    }
    const placementBaseline = preset.protectedRoutes
      ? captureAiRuntimePlacementClearance(scene, preset.protectedRoutes)
      : undefined;
    const { queuedItemCount, initialQueueItems, queueApplications } = applyAiRuntimePresetQueues(
      scene,
      preset,
      createdActors
    );
    const constructionApplications = applyAiRuntimeConstructionOrders(
      scene,
      preset.fixtureId,
      preset.constructionOrders ?? [],
      createdActors,
      createdActorIds
    );
    let stagedCost: Readonly<Partial<Record<ResourceType, number>>> | undefined;
    if (preset.stagedPaidNeighbor) {
      const staged = preset.stagedPaidNeighbor;
      const site = createdActors.get(staged.fixtureActorId);
      const construction = site && getActorComponent(site, ConstructionSiteComponent);
      const definition = site && getPwActorDefinition(site.name, null)?.components?.productionCost?.resources;
      const pending = construction?.pendingStartResources;
      const starts = preset.resourceStarts?.filter((entry) => entry.playerNumber === 2) ?? [];
      if (!site || !construction || !definition || !pending || starts.length !== 1 ||
        !Object.values(ResourceType).every((type) => Number.isSafeInteger(starts[0]?.amounts[type]) &&
          Number.isSafeInteger(definition[type] ?? 0) && (definition[type] ?? 0) >= 0 &&
          (pending[type] ?? 0) === (definition[type] ?? 0)) ||
        !Object.values(ResourceType).some((type) => (pending[type] ?? 0) > 0))
        throw new Error("runtime_paid_neighbor_unpaid_setup_missing");
      stagedCost = pending;
    }
    for (const start of preset.resourceStarts ?? []) {
      const player = getPlayer(scene, start.playerNumber);
      if (!player) throw new Error("runtime_preset_resource_start_player_missing");
      for (const resourceType of Object.values(ResourceType)) {
        const desired = start.amounts[resourceType];
        if (desired === undefined) continue;
        // The extra pre-tick funding pays the actual unfinished neighbor; its native charge leaves exactly desired.
        const target = desired + (start.playerNumber === 2 ? (stagedCost?.[resourceType] ?? 0) : 0);
        if (!Number.isSafeInteger(target)) throw new Error("runtime_paid_neighbor_budget_invalid");
        const current = player.getResources()[resourceType] ?? 0;
        if (target > current)
          emitResource(scene, "resource.added", { [resourceType]: target - current }, start.playerNumber);
        if (target < current)
          emitResource(scene, "resource.removed", { [resourceType]: current - target }, start.playerNumber);
      }
    }
    if (preset.recoveryStart) applyAiRuntimeRecoveryStart(scene, preset.recoveryStart);
    for (const initialOrder of preset.initialOrders ?? []) {
      const worker = createdActors.get(initialOrder.workerFixtureActorId);
      const source = createdActors.get(initialOrder.sourceFixtureActorId);
      const pawn = worker ? getActorComponent(worker, PawnAiController) : undefined;
      if (
        !worker ||
        !source ||
        !pawn ||
        !getActorComponent(worker, GathererComponent) ||
        !getActorComponent(source, ResourceSourceComponent)
      ) {
        throw new Error(`runtime_preset_invalid_initial_gather:${initialOrder.workerFixtureActorId}`);
      }
      pawn.blackboard.overrideOrderQueueAndActiveOrder(new OrderData(OrderType.Gather, { targetGameObject: source }));
    }
    recordAiRuntimePresetApplication({
      fixtureId: preset.fixtureId,
      sourceRevision: preset.provenance.sourceRevision,
      fixtureDigest: preset.provenance.fixtureDigest,
      createdActorNames: createdActorNames.sort(),
      createdActorIds,
      resourceGrantCount: preset.resourceGrants.length,
      resourceStartCount: preset.resourceStarts?.length ?? 0,
      queuedItemCount,
      initialQueueItems,
      queueApplications,
      ...(preset.completedResearch ? { completedResearch: preset.completedResearch } : {}),
      initialOrderCount: preset.initialOrders?.length ?? 0,
      constructionApplications,
      placementBaseline,
      eventResults: []
    });
    installAiRuntimePresetEvents(scene, preset, createdActors);
    installAiRuntimePresetControls(scene, preset, createdActors);
    installAiRuntimeRouteOutages(scene, preset, createdActors);
    installAiRuntimeReceiptFault(scene, preset);
    installAiRuntimeProductionRallies(scene, preset, createdActors);
  };
  if (requiresScheduledAiRuntimePresetSetup(preset)) {
    scheduleAiRuntimePresetSetup(scene, completeSetup);
  } else {
    completeSetup();
  }
}
