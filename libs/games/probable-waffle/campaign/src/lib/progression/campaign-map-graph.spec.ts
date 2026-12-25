import { AOTA_CAMPAIGN_CATALOG } from "../catalog/ashes-of-the-ancients-content";
import {
  applyCampaignMapMutations,
  createEmptyCampaignMapGraphState,
  isCampaignMapGraphState,
  mergeCampaignMapGraphStates,
  resolveCampaignMapGraph
} from "./campaign-map-graph";

describe("campaign-map-graph", () => {
  it("preserves linear prerequisite unlocking when no mapGraphState mutations exist", () => {
    const initial = resolveCampaignMapGraph(AOTA_CAMPAIGN_CATALOG, new Set());
    expect(initial.isMissionUnlocked("dreams")).toBe(true);
    expect(initial.isMissionUnlocked("cyclops-and-sheep")).toBe(false);

    const afterDreams = resolveCampaignMapGraph(AOTA_CAMPAIGN_CATALOG, new Set(["dreams"]));
    expect(afterDreams.isMissionUnlocked("cyclops-and-sheep")).toBe(true);
    expect(afterDreams.isMissionUnlocked("snow-wendigo-and-fire")).toBe(false);
  });

  it("applies unlock-route, close-route, replace-route, and world-flag mutations idempotently", () => {
    const state = applyCampaignMapMutations(createEmptyCampaignMapGraphState(), [
      {
        mutationId: "branch-snow",
        operation: "unlock-route",
        fromMissionId: "dreams",
        toMissionId: "snow-wendigo-and-fire"
      },
      {
        mutationId: "branch-snow",
        operation: "close-route",
        fromMissionId: "dreams",
        toMissionId: "snow-wendigo-and-fire"
      },
      {
        mutationId: "flag-bridge",
        operation: "set-world-flag",
        flagId: "bridge-collapsed",
        value: true
      }
    ]);

    expect(isCampaignMapGraphState(state)).toBe(true);
    expect(state.appliedMutationIds).toEqual(["branch-snow", "flag-bridge"]);
    expect(state.worldFlags["bridge-collapsed"]).toBe(true);

    const graph = resolveCampaignMapGraph(AOTA_CAMPAIGN_CATALOG, new Set(["dreams"]), state);
    expect(graph.isMissionUnlocked("snow-wendigo-and-fire")).toBe(true);
  });

  it("closes original route and opens replacement route on replace-route", () => {
    const state = applyCampaignMapMutations(undefined, [
      {
        mutationId: "reroute-after-dreams",
        operation: "replace-route",
        fromMissionId: "dreams",
        toMissionId: "cyclops-and-sheep",
        replacementMissionId: "snow-wendigo-and-fire"
      }
    ]);

    const graph = resolveCampaignMapGraph(AOTA_CAMPAIGN_CATALOG, new Set(["dreams"]), state);
    expect(graph.isMissionUnlocked("cyclops-and-sheep")).toBe(false);
    expect(graph.closedMissionIds).toContain("cyclops-and-sheep");
    expect(graph.isMissionUnlocked("snow-wendigo-and-fire")).toBe(true);
  });

  it("merges map graph states deterministically", () => {
    const left = applyCampaignMapMutations(undefined, [
      { mutationId: "m1", operation: "set-world-flag", flagId: "river-frozen", value: true }
    ]);
    const right = applyCampaignMapMutations(undefined, [
      {
        mutationId: "m2",
        operation: "close-route",
        fromMissionId: "dreams",
        toMissionId: "cyclops-and-sheep"
      }
    ]);

    const merged = mergeCampaignMapGraphStates(left, right);
    expect(merged?.worldFlags["river-frozen"]).toBe(true);
    expect(merged?.appliedMutationIds).toEqual(["m1", "m2"]);
    expect(merged?.routeOverrides["dreams->cyclops-and-sheep"]).toBe("closed");
  });
});
