import { strict as assert } from "node:assert";
import { test } from "node:test";
import { pureJestInvocation, summarizePureScenarioEvidence } from "../pure-scenario-evidence.ts";
import { readPureFixtureCase } from "../../scenarios/validation/pure-fixture-cases.ts";
import { economyPureSelection } from "../economy-pure-selection.ts";
import { productionPureSelection } from "../production-pure-selection.ts";

test("economy selection restricts projects, files and scenario names while preserving mixed routing", () => {
  const selection = economyPureSelection([{ id: "ECO-03", group: "economy" }]);
  assert.ok(selection);
  assert.deepEqual(selection.projects, ["gameplay"]);
  const paths = new RegExp(selection.testPathPattern);
  const names = new RegExp(selection.testNamePattern);
  assert.equal(paths.test("ai-economy-forecast-scenarios.spec.ts"), true);
  assert.equal(paths.test("ai-resource-service-manager.spec.ts"), false);
  assert.equal(names.test("economy ECO-03: spare source"), true);
  assert.equal(names.test("economy ECO-030: different case"), false);
  assert.equal(
    economyPureSelection([
      { id: "ECO-03", group: "economy" },
      { id: "PRO-01", group: "production" }
    ]),
    null
  );
  assert.ok(economyPureSelection([{ id: "H-18", group: "recovery" }]));
});

test("production selection routes each ID independently and binds Phaser component specs for H-17", () => {
  const pro02 = productionPureSelection([{ id: "PRO-02", group: "production" }]);
  assert.ok(pro02 && "testNamePattern" in pro02);
  assert.deepEqual(pro02.projects, ["gameplay"]);
  assert.equal(new RegExp(pro02.testPathPattern).test("ai-production-scenarios-capacity.spec.ts"), true);
  assert.equal(new RegExp(pro02.testNamePattern).test("PRO-02 counts an unfinished producer"), true);
  const h17 = productionPureSelection([{ id: "H-17", group: "production" }]);
  assert.ok(h17);
  assert.deepEqual(h17.projects, ["gameplay", "phaser"]);
  assert.equal(new RegExp(h17.testPathPattern).test("production-spatial-spawn.spec.ts"), true);
  assert.equal(new RegExp(h17.testPathPattern).test("mutate-shared-queue-item.spec.ts"), true);
  assert.equal(new RegExp(h17.testPathPattern).test("ai-production-scenarios-capacity.spec.ts"), true);
  assert.equal(
    productionPureSelection([
      { id: "PRO-01", group: "production" },
      { id: "ECO-01", group: "economy" }
    ]),
    null
  );
});

test("requires a passing executed assertion naming every requested pure scenario", () => {
  const report = {
    testResults: [
      {
        assertionResults: [
          { fullName: "production PRO-01: dated capacity", status: "passed" },
          { fullName: "production PRO-02: no speculative capacity", status: "pending" },
          { fullName: "production PRO-010: different case", status: "passed" }
        ]
      }
    ]
  };
  assert.deepEqual(summarizePureScenarioEvidence(report, ["PRO-01", "PRO-02", "PRO-03"]).missingScenarioIds, [
    "PRO-02",
    "PRO-03"
  ]);
  assert.equal(summarizePureScenarioEvidence(null, ["ECO-01"]).missingScenarioIds[0], "ECO-01");
});

test("pure Jest execution invokes the JavaScript entry point without a shell", () => {
  assert.deepEqual(pureJestInvocation(["exec", "jest", "spec.ts"], "node.exe"), {
    command: "node.exe",
    args: ["node_modules/jest/bin/jest.js", "spec.ts"]
  });
  assert.deepEqual(pureJestInvocation(["exec", "jest", "--testPathPatterns=(a|b)\\.spec.ts$"], "node.exe"), {
    command: "node.exe",
    args: ["node_modules/jest/bin/jest.js", "--testPathPatterns=(a|b)\\.spec.ts$"]
  });
});

const file = "libs/games/probable-waffle/gameplay/src/lib/player/ai-controller/example.spec.ts";
const bound = {
  scenarioId: "H-12",
  coverage: "owner_contract",
  setup: "two waiting projects",
  expected: "one reversible claim released",
  remaining: ["world reassignment"],
  tests: [
    { file, title: "releases a cycle" },
    { file, title: "retains paid work" }
  ]
};
const reportFor = (assertionResults, name = `/workspace/${file}`) => ({ testResults: [{ name, assertionResults }] });

test("exact fixture bindings require every declared assertion in its real file", () => {
  const entries = bound.tests.map((entry) => ({ title: entry.title, fullName: entry.title, status: "passed" }));
  const result = summarizePureScenarioEvidence(reportFor(entries), ["H-12"], [bound], "/workspace");
  assert.deepEqual(result.missingScenarioIds, []);
  assert.equal(result.executed[0].passedTestCount, 2);
  assert.deepEqual(result.executed[0].remaining, ["world reassignment"]);
  for (const report of [
    reportFor(entries.slice(0, 1)),
    reportFor(entries, "/wrong/example.spec.ts"),
    reportFor([...entries, entries[0]]),
    reportFor([{ ...entries[0], status: "pending" }, entries[1]]),
    reportFor([{ ...entries[0], status: "failed" }, entries[1]])
  ]) {
    assert.deepEqual(summarizePureScenarioEvidence(report, ["H-12"], [bound], "/workspace").missingScenarioIds, [
      "H-12"
    ]);
  }
});

test("an incidental ID-named passing test cannot bypass a missing fixture-bound assertion", () => {
  const report = reportFor([{ title: "H-12 unrelated", fullName: "H-12 unrelated", status: "passed" }]);
  assert.deepEqual(summarizePureScenarioEvidence(report, ["H-12"], [bound], "/workspace").missingScenarioIds, ["H-12"]);
});

test("fixture case parsing rejects unsafe, ambiguous and empty coverage declarations", () => {
  const fixture = { scenarioIds: ["H-12"], pureCases: [bound] };
  assert.deepEqual(readPureFixtureCase(fixture, "H-12"), bound);
  assert.equal(readPureFixtureCase({}, "H-12"), null);
  assert.throws(() => readPureFixtureCase(fixture, "H-13"), /missing_pure_fixture_case/);
  for (const entry of [
    { ...bound, tests: [] },
    { ...bound, tests: [bound.tests[0], bound.tests[0]] },
    { ...bound, remaining: [] },
    { ...bound, setup: "" },
    { ...bound, coverage: "passed" },
    { ...bound, tests: [{ file: `${file}/../escape.spec.ts`, title: "x" }] },
    { ...bound, tests: [{ file: "/absolute.spec.ts", title: "x" }] }
  ]) {
    assert.throws(() => readPureFixtureCase({ ...fixture, pureCases: [entry] }, "H-12"), /invalid_pure_fixture_case/);
  }
  assert.throws(
    () => readPureFixtureCase({ ...fixture, pureCases: [bound, bound] }, "H-12"),
    /invalid_pure_fixture_cases/
  );
});
