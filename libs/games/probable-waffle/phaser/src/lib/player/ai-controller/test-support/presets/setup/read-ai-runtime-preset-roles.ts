import { validAiRuntimePresetProvenance } from "../validation/validate-ai-runtime-preset-provenance";
import { validAiRuntimeBrainFault } from "../../authority/controls/ai-runtime-brain-fault";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { validAiRuntimeExistingBindings } from "../validation/validate-ai-runtime-existing-bindings";
import { validAiRuntimeConstructionOrders } from "../../construction/validate-ai-runtime-construction-orders";
import { validAiRuntimeSourceStocks } from "../../economy/setup/ai-runtime-source-stocks";
import { validAiRuntimeHealthStarts } from "../../harness/capture/ai-runtime-health-starts";
import { validAiRuntimeTerrainPatches } from "../../navigation/controls/ai-runtime-terrain-patches";
import { validAiRuntimeRouteOutages } from "../../navigation/controls/ai-runtime-route-outages";
import { validAiRuntimeReceiptFault } from "../../authority/controls/ai-runtime-receipt-fault";
import { isRecord, hasOnlyKeys } from "../../harness/fixtures/ai-runtime-fixture-values";

const actorNames = new Set<string>(Object.values(ObjectNames));

/** Validated preset identity/owner tables; later native controls never infer a missing role. */
export function readAiRuntimePresetRoles(value: unknown) {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, [
      "fixtureId",
      "requireFactionRoster",
      "terrainPatches",
      "terrainPreserveFootprints",
      "routeOutages",
      "receiptFault",
      "brainFault",
      "proposalOrder",
      "stagedPaidNeighbor",
      "recoveryStart",
      "provenance",
      "actors",
      "existingActorBindings",
      "resourceGrants",
      "sourceStocks",
      "cropStarts",
      "healthStarts",
      "constructionOrders",
      "protectedRoutes",
      "resourceStarts",
      "queues",
      "researchQueues",
      "completedResearch",
      "disallowedActors",
      "initialOrders",
      "controls",
      "productionRallies",
      "events"
    ])
  ) {
    return null;
  }
  if (typeof value["fixtureId"] !== "string" || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(value["fixtureId"])) return null;
  if (value["requireFactionRoster"] !== undefined && value["requireFactionRoster"] !== true) return null;
  if (!validAiRuntimeTerrainPatches(value["terrainPatches"])) return null;
  if (value["terrainPreserveFootprints"] !== undefined &&
      (value["terrainPreserveFootprints"] !== true || !Array.isArray(value["terrainPatches"]))) return null;
  if (!validAiRuntimePresetProvenance(value["provenance"])) return null;
  if (!Array.isArray(value["actors"]) || value["actors"].length > 100) return null;
  const fixtureActorIds = new Set<string>();
  const actorOwners = new Map<string, number | null>();
  const authoredNames = new Map<string, string>();
  for (const actor of value["actors"]) {
    if (!isRecord(actor) || !hasOnlyKeys(actor, ["fixtureActorId", "actorName", "owner", "position"])) return null;
    const fixtureActorId = actor["fixtureActorId"];
    if (typeof fixtureActorId !== "string" || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(fixtureActorId)) return null;
    if (fixtureActorIds.has(fixtureActorId)) return null;
    fixtureActorIds.add(fixtureActorId);
    if (typeof actor["actorName"] !== "string" || !actorNames.has(actor["actorName"])) return null;
    if (actor["owner"] !== null && (!Number.isSafeInteger(actor["owner"]) || (actor["owner"] as number) < 1)) {
      return null;
    }
    actorOwners.set(fixtureActorId, actor["owner"] as number | null);
    authoredNames.set(fixtureActorId, actor["actorName"]);
    const position = actor["position"];
    if (!isRecord(position) || !hasOnlyKeys(position, ["x", "y", "z"])) return null;
    if (![position["x"], position["y"], position["z"]].every((coordinate) => Number.isFinite(coordinate))) return null;
  }
  if (!validAiRuntimeExistingBindings(value["existingActorBindings"], fixtureActorIds, actorOwners, authoredNames))
    return null;
  if (!validAiRuntimeSourceStocks(value["sourceStocks"], fixtureActorIds)) return null;
  if (value["cropStarts"] !== undefined) {
    if (!Array.isArray(value["cropStarts"]) || value["cropStarts"].length > 32) return null;
    const crops = new Set<string>();
    for (const crop of value["cropStarts"]) {
      if (!isRecord(crop) || !hasOnlyKeys(crop, ["fixtureActorId", "growthPercent"])) return null;
      const id = crop["fixtureActorId"], growth = crop["growthPercent"];
      if (typeof id !== "string" || !fixtureActorIds.has(id) || crops.has(id) ||
          typeof growth !== "number" || !Number.isFinite(growth) || growth < 0 || growth >= 100) return null;
      crops.add(id);
    }
  }
  if (!validAiRuntimeHealthStarts(value["healthStarts"], fixtureActorIds)) return null;
  if (!validAiRuntimeRouteOutages(value["routeOutages"], fixtureActorIds)) return null;
  if (!validAiRuntimeReceiptFault(value["receiptFault"]) || !validAiRuntimeBrainFault(value["brainFault"])) return null;
  if (value["recoveryStart"] !== undefined && (typeof value["recoveryStart"] !== "string" ||
      !["one_worker", "bootstrap", "infeasible"].includes(value["recoveryStart"])))
    return null;
  if (value["proposalOrder"] !== undefined && value["proposalOrder"] !== "forward" && value["proposalOrder"] !== "reverse")
    return null;
  const outages = value["routeOutages"], events = value["events"];
  if (Array.isArray(outages) && Array.isArray(events) && outages.some((outage) => isRecord(outage) &&
      events.some((event) => isRecord(event) && event["id"] === outage["id"]))) return null;
  if (!validAiRuntimeConstructionOrders(value["constructionOrders"], fixtureActorIds, actorOwners, authoredNames)) return null;
  if (value["stagedPaidNeighbor"] !== undefined) {
    const staged = value["stagedPaidNeighbor"], orders = value["constructionOrders"];
    if (value["recoveryStart"] !== undefined || !isRecord(staged) || !hasOnlyKeys(staged, ["fixtureActorId", "deadlineTick"]) ||
      typeof staged["fixtureActorId"] !== "string" || !Number.isSafeInteger(staged["deadlineTick"]) ||
      (staged["deadlineTick"] as number) < 1 || !Array.isArray(orders) ||
      !orders.some((order) => isRecord(order) && order["fixtureActorId"] === staged["fixtureActorId"] &&
        Array.isArray(order["builderFixtureActorIds"]) && order["builderFixtureActorIds"].length > 0 &&
        order["builderFixtureActorIds"].every((id: unknown) => typeof id === "string" && actorOwners.get(id) === 2)) ||
      (value["proposalOrder"] !== "forward" && value["proposalOrder"] !== "reverse")) return null;
  }
  return { fixtureActorIds, actorOwners, authoredNames };
}
