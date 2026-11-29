import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { ESLint, Linter } from "eslint";

const require = createRequire(import.meta.url);
const plugin = require("./index.cjs");

function verify(source, filename = "virtual/new-source.mjs") {
  const linter = new Linter({ configType: "flat" });
  return linter.verify(
    source,
    [
      {
        files: ["**/*.{js,mjs}"],
        languageOptions: { ecmaVersion: "latest", sourceType: "module" },
        plugins: { "fuzzy-waddle": plugin },
        rules: { "fuzzy-waddle/source-structure-limits": "error" }
      }
    ],
    { filename }
  );
}

test("accepts a small responsibility-focused source file", () => {
  assert.deepEqual(verify("export function answer() {\n  return 42;\n}\n"), []);
});

test("rejects source, function, line-width, and declaration limit violations", () => {
  const longSource = Array.from({ length: 401 }, (_, index) => `const value${index} = ${index};`).join("\n");
  assert.match(verify(longSource)[0]?.message ?? "", /maximum is 400/u);

  const longFunction = `function oversized() {\n${"  consume();\n".repeat(201)}}`;
  assert.match(verify(longFunction)[0]?.message ?? "", /maximum is 200/u);

  const longLine = `const value = "${"x".repeat(150)}";`;
  assert.match(verify(longLine)[0]?.message ?? "", /maximum is 140/u);

  const declarations = verify("class First {}\nclass Second {}\n");
  assert.match(declarations[0]?.message ?? "", /one substantive top-level/u);
});

test("shared configuration warns for both existing and new files", async () => {
  const eslint = new ESLint();
  const source = Array.from({ length: 401 }, (_, index) => `export const value${index} = ${index};`).join("\n");
  const [existing] = await eslint.lintText(source, {
    filePath: "tools/eslint-plugin-fuzzy-waddle/source-structure-limits.test.mjs"
  });
  const [added] = await eslint.lintText(source, { filePath: "tools/eslint-plugin-fuzzy-waddle/new-source.mjs" });
  for (const result of [existing, added]) {
    const warning = result.messages.find((message) => message.ruleId === "fuzzy-waddle/source-structure-limits");
    assert.equal(warning?.severity, 1);
    assert.equal(result.errorCount, 0);
  }
  const aiConfig = new ESLint({ overrideConfigFile: "tools/probable-waffle/skirmish/ai/eslint.config.mjs" });
  const config = await aiConfig.calculateConfigForFile(
    "tools/probable-waffle/skirmish/ai/cli/scenario-requirements.ts"
  );
  assert.equal(config.rules["fuzzy-waddle/source-structure-limits"][0], 1);
});

test("excludes comment-only lines from source and function limits", () => {
  const comments = Array.from({ length: 450 }, () => "// explanation").join("\n");
  assert.deepEqual(verify(`${comments}\nexport function answer() {\n  return 42;\n}\n`), []);
});

test("keeps parser offsets aligned when comments contain supplementary Unicode characters", () => {
  const comments = "// \u{1f3ae}\n".repeat(450);
  assert.deepEqual(verify(`${comments}export function answer() {\n  return 42;\n}\n`), []);
  const oversized = `function oversized() {\n${"  consume();\n".repeat(201)}}`;
  assert.match(verify(`${comments}${oversized}`)[0]?.message ?? "", /maximum is 200/u);
});
