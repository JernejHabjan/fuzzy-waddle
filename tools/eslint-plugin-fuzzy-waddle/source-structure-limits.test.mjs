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

test("exempts existing paths regardless of content while enforcing new paths", () => {
  const oversized = Array.from({ length: 401 }, (_, index) => `const value${index} = ${index};`).join("\n");
  assert.deepEqual(verify(oversized, "tools/eslint-plugin-fuzzy-waddle/source-structure-limits.test.mjs"), []);
  assert.match(verify(oversized, "tools/source-quality/new-file.mjs")[0]?.message ?? "", /maximum is 400/u);
});

test("shared configuration applies the rule to new files and exempts existing ones", async () => {
  const eslint = new ESLint();
  const source = Array.from({ length: 401 }, (_, index) => `export const value${index} = ${index};`).join("\n");
  const [existing] = await eslint.lintText(source, {
    filePath: "tools/eslint-plugin-fuzzy-waddle/source-structure-limits.test.mjs"
  });
  const [added] = await eslint.lintText(source, { filePath: "tools/eslint-plugin-fuzzy-waddle/new-source.mjs" });
  assert.equal(
    existing.messages.some((message) => message.ruleId === "fuzzy-waddle/source-structure-limits"),
    false
  );
  assert.ok(added.messages.some((message) => message.ruleId === "fuzzy-waddle/source-structure-limits"));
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
