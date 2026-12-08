import assert from "node:assert/strict";
import test from "node:test";
import { parseArguments } from "./run-agent-process.mjs";

test("parses only adapter-declared lifecycle actions", () => {
  assert.deepEqual(parseArguments(["--", "--adapter", "portal", "--action", "status"]), {
    adapter: "portal",
    action: "status"
  });
  assert.throws(() => parseArguments(["--adapter", "portal"]), /missing_process_options/u);
});
