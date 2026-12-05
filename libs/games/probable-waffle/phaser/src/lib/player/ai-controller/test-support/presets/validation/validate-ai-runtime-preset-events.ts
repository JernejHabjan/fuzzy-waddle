import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { isRecord, hasOnlyKeys } from "../../harness/fixtures/ai-runtime-fixture-values";

const actorNames = new Set<string>(Object.values(ObjectNames));

/** Finite native loss/cancellation schedule; cancellation always pins an original declared role. */
export function validAiRuntimePresetEvents(
  events: unknown, owners: ReadonlyMap<string, number | null>, names: ReadonlyMap<string, string>
): boolean {
  if (!Array.isArray(events) || events.length > 16) return false;
  const eventIds = new Set<string>();
  const validEvents = events.every((event) => {
    if (!isRecord(event) || !hasOnlyKeys(event,
      ["id", "tick", "kind", "owner", "objectName", "fixtureActorId", "damage", "membership", "cargoTrigger", "attackTrigger", "recoveryTrigger"]))
      return false;
    if (typeof event["id"] !== "string" || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(event["id"])) return false;
    if (eventIds.has(event["id"])) return false;
    eventIds.add(event["id"]);
    const target = event["fixtureActorId"];
    const trigger = event["cargoTrigger"];
    const attack = event["attackTrigger"];
    const recovery = event["recoveryTrigger"];
    if (recovery !== undefined && (!isRecord(recovery) ||
      !hasOnlyKeys(recovery, ["actorFixtureActorId", "targetFixtureActorId"]) ||
      typeof recovery["actorFixtureActorId"] !== "string" || owners.get(recovery["actorFixtureActorId"]) !== 2 ||
      typeof recovery["targetFixtureActorId"] !== "string" || owners.get(recovery["targetFixtureActorId"]) !== 1 ||
      event["owner"] !== 2 || event["kind"] !== "destroy_owned_actor" || typeof target !== "string" ||
      trigger !== undefined || attack !== undefined || event["membership"] !== undefined)) return false;
    if (attack !== undefined && (!isRecord(attack) || !hasOnlyKeys(attack, ["attackerFixtureActorId"]) ||
      typeof attack["attackerFixtureActorId"] !== "string" || owners.get(attack["attackerFixtureActorId"]) !== 2 ||
      event["owner"] !== 1 || event["kind"] !== "destroy_owned_actor" || typeof target !== "string" ||
      trigger !== undefined || event["membership"] !== undefined)) return false;
    if (trigger !== undefined && (!isRecord(trigger) ||
      !hasOnlyKeys(trigger, ["workerFixtureActorId", "sourceFixtureActorId", "amount"]) ||
      typeof trigger["workerFixtureActorId"] !== "string" ||
      typeof trigger["sourceFixtureActorId"] !== "string" ||
      owners.get(trigger["workerFixtureActorId"]) !== event["owner"] ||
      !owners.has(trigger["sourceFixtureActorId"]) || owners.get(trigger["sourceFixtureActorId"]) !== null ||
      !Number.isSafeInteger(trigger["amount"]) || (trigger["amount"] as number) < 1 ||
      event["kind"] !== "destroy_owned_actor" || typeof target !== "string")) return false;
    if (event["membership"] !== undefined && (event["membership"] !== "optional_passenger" ||
      event["kind"] !== "destroy_owned_actor" || event["owner"] !== 2 || target !== undefined)) return false;
    if (event["kind"] === "destroy_ai_site" && target !== undefined) return false;
    if (event["kind"] === "damage_owned_actor" ? typeof target !== "string" ||
      typeof event["damage"] !== "number" || !Number.isSafeInteger(event["damage"]) ||
      event["damage"] <= 0 || event["damage"] > 100000 : event["damage"] !== undefined) return false;
    if (
      target !== undefined &&
      (typeof target !== "string" ||
        !names.has(target) ||
        owners.get(target) !== event["owner"] ||
        names.get(target) !== event["objectName"])
    )
      return false;
    return (
      Number.isSafeInteger(event["tick"]) &&
      (event["tick"] as number) > 0 &&
      (event["kind"] === "destroy_owned_actor" ||
        event["kind"] === "destroy_ai_site" ||
        event["kind"] === "damage_owned_actor" ||
        (event["kind"] === "cancel_unfinished_site" && typeof target === "string")) &&
      Number.isSafeInteger(event["owner"]) &&
      (event["owner"] as number) > 0 &&
      typeof event["objectName"] === "string" &&
      actorNames.has(event["objectName"])
    );
  });

  return validEvents;
}
