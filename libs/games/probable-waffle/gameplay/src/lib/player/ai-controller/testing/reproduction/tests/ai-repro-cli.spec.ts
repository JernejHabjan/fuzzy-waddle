import { FactionType, ProbableWaffleAiDifficulty } from "@fuzzy-waddle/probable-waffle-protocol";
import { PureAiBrain } from "../../../brain/ai-brain";
import { createAiBrainState } from "../../../brain/state/create-ai-brain-state";
import { createAiProfileConfig } from "../../../profiles/ai-profile-defaults";
import { createAiTestObservation } from "../../fixtures/coordination/ai-test-fixtures";
import {
  type AiDecisionReproArtifact,
  AiOfflineDecisionStepper,
  captureAiDecisionBundle,
  compareAiDecisionBundles,
  replayAiDecisionBundle,
  runAiOfflineWhatIf
} from "../ai-repro-runner";
import { readFileSync } from "node:fs";
import { parseAiReproBundle } from "../../../debug/parse-ai-repro-bundle";

const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
const priorState = createAiBrainState({
  playerNumber: 1,
  faction: FactionType.Tivara,
  profile,
  tick: 20,
  archetypeId: "opening:test"
});

function artifact(sourceRevision = "source-a"): AiDecisionReproArtifact {
  return captureAiDecisionBundle(
    { observation: createAiTestObservation(), priorState, outcomes: [] },
    {
      sourceRevision,
      dirtySourceDigest: null,
      mapId: "test-map",
      mapDigest: "map:1",
      contentDigest: "content:1",
      configVersion: "config:1",
      profileVersion: profile.profileVersion,
      archetypeVersion: profile.archetypeVersion,
      difficulty: "normal",
      faction: FactionType.Tivara,
      playerNumber: 1,
      rulesVersion: "rules:1",
      tickInterval: 50,
      authorityEpoch: 0,
      tick: 20,
      expectedCheckpoints: [],
      scenarioId: "DBG-03"
    },
    "fixture"
  );
}

describe("reproduction runner / DBG-01,03,04,05", () => {
  const brain = new PureAiBrain(profile, []);

  it("blocks incomplete history and incompatible source instead of claiming exact replay", () => {
    const incomplete = artifact();
    const replay = replayAiDecisionBundle(
      {
        ...incomplete,
        manifest: {
          ...incomplete.manifest,
          completeness: { ...incomplete.manifest.completeness, outcomes: "missing" }
        }
      },
      brain,
      {
        sourceRevision: "source-a",
        configVersion: "config:1",
        mapDigest: "map:1",
        contentDigest: "content:1",
        rulesVersion: "rules:1"
      }
    );
    expect(replay).toEqual({ status: "blocked", blocker: "missing_outcome_history" });
    expect(
      replayAiDecisionBundle(artifact(), brain, {
        sourceRevision: "source-b",
        configVersion: "config:1",
        mapDigest: "map:1",
        contentDigest: "content:1",
        rulesVersion: "rules:1"
      })
    ).toEqual({
      status: "blocked",
      blocker: "incompatible_source"
    });
  });

  it("labels changed provenance separately from same-input divergence", () => {
    expect(compareAiDecisionBundles(artifact("source-a"), artifact("source-b")).classification).toBe("changed_input");
    const original = artifact();
    const candidate = {
      ...artifact(),
      payload: {
        ...artifact().payload,
        expectedResult: brain.step(createAiTestObservation(), priorState, [])
      }
    };
    expect(compareAiDecisionBundles(original, candidate).classification).toBe("same_input_divergence");
  });

  it("DBG-04 distinguishes input and config changes from the first same-input result field", () => {
    const original = artifact();
    expect(compareAiDecisionBundles(original, structuredClone(original))).toEqual({
      classification: "same", firstDifference: null
    });
    const changedInput = captureAiDecisionBundle(
      {
        ...original.payload,
        observation: {
          ...original.payload.observation,
          resources: original.payload.observation.resources.map((resource) => ({
            ...resource, stockpile: resource.stockpile + 1
          }))
        }
      },
      original.manifest.replayInputs,
      "changed input"
    );
    expect(compareAiDecisionBundles(original, changedInput)).toMatchObject({
      classification: "changed_input", firstDifference: { path: "$.inputDigest" }
    });
    const changedConfig = {
      ...original,
      manifest: { ...original.manifest, replayInputs: { ...original.manifest.replayInputs, configVersion: "config:2" } }
    };
    expect(compareAiDecisionBundles(original, changedConfig)).toMatchObject({
      classification: "changed_input", firstDifference: { path: "$.configVersion" }
    });
    const result = brain.step(original.payload.observation, original.payload.priorState, original.payload.outcomes);
    const baseline = { ...original, payload: { ...original.payload, expectedResult: result } };
    const divergent = {
      ...baseline,
      payload: {
        ...baseline.payload,
        expectedResult: {
          ...result,
          nextState: {
            ...result.nextState,
            scheduler: { ...result.nextState.scheduler, decisionSequence: result.nextState.scheduler.decisionSequence + 1 }
          }
        }
      }
    };
    expect(compareAiDecisionBundles(baseline, divergent)).toMatchObject({
      classification: "same_input_divergence", firstDifference: { path: "$.nextState.scheduler.decisionSequence" }
    });
  });

  it("steps an isolated decision once and stops on a named safe boundary", () => {
    const stepper = new AiOfflineDecisionStepper(artifact(), brain);
    expect(stepper.stepDecision("decision_complete").status).toBe("breakpoint");
    expect(stepper.stepDecision().status).toBe("exhausted");
  });

  it("DBG-04 runs a pure what-if without mutating the captured observation, state or RNG", () => {
    const original = artifact();
    const before = JSON.stringify(original);
    const result = runAiOfflineWhatIf(original, brain, {
      ...original.payload,
      observation: { ...original.payload.observation, tick: original.payload.observation.tick + 1 }
    });
    expect(result.classification).toBe("counterfactual_divergence");
    expect(JSON.stringify(original)).toBe(before);
  });

  it("executes a CLI-requested pure artifact through the same validated replay boundary", () => {
    const rawRequest = process.env.AI_SKIRMISH_MATRIX_REQUEST;
    if (!rawRequest) return;
    const request = JSON.parse(rawRequest) as { suite?: string; replayArtifactPath?: string | null };
    if (request.suite !== "replay" || !request.replayArtifactPath) return;
    const rawArtifact = JSON.parse(readFileSync(request.replayArtifactPath, "utf8")) as AiDecisionReproArtifact;
    parseAiReproBundle(JSON.stringify(rawArtifact.manifest), { access: "developer" });
    const replay = replayAiDecisionBundle(rawArtifact, brain, {
      sourceRevision: rawArtifact.manifest.replayInputs.sourceRevision,
      configVersion: rawArtifact.manifest.replayInputs.configVersion,
      mapDigest: rawArtifact.manifest.replayInputs.mapDigest,
      contentDigest: rawArtifact.manifest.replayInputs.contentDigest,
      rulesVersion: rawArtifact.manifest.replayInputs.rulesVersion
    });
    expect(replay.status).toBe("reproduced");
  });
});
