import { createAiTestOwnedActor, requireAiTestEntry } from "../../../../testing/fixtures/coordination/ai-test-fixtures";
import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiCapabilityCatalog } from "../../../../contracts/observation/ai-capability-catalog";
import { createAiProductionPolicyFixture } from "../../../../testing/fixtures/production/ai-production-policy-fixture";
import { renewableFoodReserve } from "../ai-renewable-food-reserve";
import { proposeAiFoodEconomy } from "../ai-food-economy-proposal";
import { proposeAiWorkerRecovery } from "../../../recovery/ai-worker-recovery";
import { proposeAiFoodPrerequisite } from "../ai-food-prerequisite-proposal";
import { proposeAiFieldCapacity } from "../ai-field-capacity-proposal";

function fixture() {
  const f = createAiProductionPolicyFixture(),
    workerName = ObjectNames.TivaraWorkerMale;
  const entry = (sourceObjectName: ObjectNames, wood: number, requiredObjectNames: readonly ObjectNames[] = []) => ({
    ...requireAiTestEntry(f.catalog.entries, 0),
    sourceObjectName,
    produces: [],
    constructs: [],
    gathers: [],
    constructionProfile: {
      resourceCost: { [ResourceType.Wood]: wood },
      requiredObjectNames,
      footprintRadiusTiles: 0,
      visionRange: 6,
      navigableHeight: null,
      enterHeight: null,
      exitHeight: null
    }
  });
  const catalog: AiCapabilityCatalog = {
    ...f.catalog,
    entries: [
      ...f.catalog.entries.filter((entry) => entry.sourceObjectName !== workerName),
      { ...entry(workerName, 10), gathers: [ResourceType.Food], constructs: [ObjectNames.Granary, ObjectNames.Field] },
      entry(ObjectNames.Field, 60, [ObjectNames.Granary]),
      entry(ObjectNames.Granary, 80)
    ]
  };
  const worker = { ...createAiTestOwnedActor("worker-0"), objectName: workerName };
  const producer = { ...f.producer };
  const producerEntry = catalog.entries.find((item) => item.sourceObjectName === producer.objectName);
  const withWorker = {
    ...catalog,
    entries: catalog.entries.map((item) => (item !== producerEntry ? item : { ...item, produces: [workerName] }))
  };
  const observation = {
    ...f.observation,
    actors: [worker, producer],
    resources: f.observation.resources.map((resource) => ({
      ...resource,
      stockpile: resource.resourceType === ResourceType.Wood ? 140 : 0
    }))
  };
  return { ...f, workerName, catalog: withWorker, worker, producer, observation };
}

it("reserves the whole missing prerequisite closure, without charging a paid unfinished prerequisite twice", () => {
  const f = fixture();
  expect(renewableFoodReserve([f.worker], f.catalog)).toEqual({ wood: 140 });
  const paid = { ...createAiTestOwnedActor("paid-granary"), objectName: ObjectNames.Granary };
  expect(renewableFoodReserve([f.worker, paid], f.catalog)).toEqual({ wood: 60 });
  const unknown = {
    ...f.catalog,
    entries: f.catalog.entries.filter((entry) => entry.sourceObjectName !== ObjectNames.Granary)
  };
  expect(renewableFoodReserve([f.worker], unknown)).toBeNull();
});

it("keeps the last complete chain budget instead of buying an extra worker, but allows the first legal worker", () => {
  const f = fixture(),
    workerName = f.workerName,
    reserve = renewableFoodReserve([f.worker], f.catalog);
  expect(
    proposeAiWorkerRecovery(f.observation, f.state, f.catalog, workerName, 6, undefined, {}, reserve).intent
  ).toBeNull();
  const bootstrap = { ...f.observation, actors: [f.producer] };
  expect(
    proposeAiWorkerRecovery(bootstrap, f.state, f.catalog, workerName, 6, undefined, {}, reserve).intent?.kind
  ).toBe("produce");
});

it("H-11 protects the full food-chain vector when worker and prerequisite prices use different resources", () => {
  const f = fixture();
  const catalog = {
    ...f.catalog,
    entries: f.catalog.entries.map((entry) =>
      entry.sourceObjectName === f.workerName && entry.constructionProfile
        ? { ...entry, constructionProfile: { ...entry.constructionProfile, resourceCost: { food: 10 } } }
        : entry
    )
  };
  const reserve = renewableFoodReserve([f.worker], catalog);
  expect(reserve).toEqual({ wood: 140 });
  const bank = (wood: number) => ({
    ...f.observation,
    resources: f.observation.resources.map((resource) => ({
      ...resource,
      stockpile: resource.resourceType === ResourceType.Wood ? wood : resource.resourceType === ResourceType.Food ? 10 : 0
    }))
  });
  expect(proposeAiWorkerRecovery(bank(139), f.state, catalog, f.workerName, 6, undefined, {}, reserve).intent).toBeNull();
  expect(proposeAiWorkerRecovery(bank(140), f.state, catalog, f.workerName, 6, undefined, {}, null).intent).toBeNull();
  expect(proposeAiWorkerRecovery(bank(140), f.state, catalog, f.workerName, 6, undefined, {}, reserve).intent?.kind)
    .toBe("produce");
});

it("H-11 chooses the first eligible Granary and then the first eligible Field", () => {
  const f = fixture();
  const cells = Array.from({ length: 25 }, (_, index) => {
    const x = 4 + index % 5, y = 5 + Math.floor(index / 5);
    return { tileKey: `${x},${y}`, position: { x, y, z: 0 }, groundPassable: true,
      waterPassable: false, elevation: 0, observedBlocked: false };
  });
  const observation = (wood: number, actors = [f.worker, f.producer]) => ({
    ...f.observation, actors, resources: f.observation.resources.map((resource) => ({ ...resource,
      stockpile: resource.resourceType === ResourceType.Wood ? wood : 0, reservedUnspent: 0, obligationsDue: 0 })),
    map: { bounds: { status: "unknown" as const, reason: "not_observed" as const }, staticRevision: 1,
      frontierAccessNodeIds: [], scoutCoverageAccessNodeIds: [], dynamicObstacleActorIds: [],
      regionGeneration: { generation: 1, status: "not_ready" as const, continuationCursor: 0 }, constructionCells: cells }
  });
  const field = f.catalog.entries.find((entry) => entry.sourceObjectName === ObjectNames.Field);
  const prerequisite = (wood: number) => proposeAiFoodPrerequisite(observation(wood), f.state, f.catalog,
    [f.worker, f.producer], field, 1, new Set(), new Set(), [], 0);
  expect(prerequisite(79).intent).toBeNull();
  expect(prerequisite(80).intent).toMatchObject({ kind: "construct", objectName: ObjectNames.Granary,
    builderIds: [f.worker.actorId] });
  const granary = { ...createAiTestOwnedActor("completed-granary"), objectName: ObjectNames.Granary };
  const fieldAttempt = (wood: number, ready: boolean) => {
    const self = ready ? [f.worker, f.producer, granary] : [f.worker, f.producer];
    return proposeAiFieldCapacity({ observation: observation(wood, self), state: f.state, catalog: f.catalog,
      self, foodSourceEntry: field, desiredFoodSources: 1, readyFoodSources: [], constructingFoodSources: [],
      acceptedFoodSourceEffectIds: [], pendingFoodLabor: false, hasUnstaffedReadyFoodSource: false,
      foodPrerequisiteObject: ObjectNames.Granary, readyFoodPrerequisites: ready ? [granary] : [],
      reservedActorIds: new Set(), selectedConstructionTileKeys: new Set(), priorIntents: [], ordinal: 0 });
  };
  expect(fieldAttempt(60, false).intent).toBeNull();
  expect(fieldAttempt(59, true).intent).toBeNull();
  expect(fieldAttempt(60, true).intent).toMatchObject({ kind: "construct", objectName: ObjectNames.Field,
    builderIds: [f.worker.actorId] });
});

it("requests the first renewable source with one living worker before the opening finishes", () => {
  const f = fixture(),
    workerName = f.workerName,
    demands: Parameters<typeof proposeAiFoodEconomy>[0]["demands"] = [];
  proposeAiFoodEconomy({
    observation: f.observation,
    state: f.state,
    catalog: f.catalog,
    self: f.observation.actors,
    pressureForecast: [],
    openingComplete: false,
    workerRequiredObject: workerName,
    reservedActorIds: new Set(),
    selectedConstructionTileKeys: new Set(),
    demands,
    intents: [],
    ordinal: 0
  });
  expect(demands.find((demand) => demand.capabilityOrRole === ObjectNames.Field)?.desired).toBe(1);
});
