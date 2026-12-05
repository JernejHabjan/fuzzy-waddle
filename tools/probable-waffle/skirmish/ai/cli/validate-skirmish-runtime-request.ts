import { readFileSync } from "node:fs";
import { fixtureDirectory } from "../shared/workspace-paths.ts";
import { validateRuntimeRequestPreLaunch } from "../matrix/skirmish-runtime-prelaunch-guard.ts";

// Node owns the expanded-fixture modules; Playwright may load its spec as CommonJS.
const request = JSON.parse(readFileSync(0, "utf8"));
validateRuntimeRequestPreLaunch(fixtureDirectory, request.scenarioIds, request.fixtures, request.diagnosticSelection);
