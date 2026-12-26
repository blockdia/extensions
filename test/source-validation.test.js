import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { inspectSource, validateTranslations } from "../scripts/lib/source.js";
import { generateScratchblocks } from "../scripts/lib/scratchblocks.js";

const template = await readFile(
  new URL("../templates/basic/extension.js", import.meta.url),
  "utf8",
);

function translatedEntry(code, join) {
  return {
    code,
    ...inspectSource(code),
    runtimeTranslations: { "zh-cn": { name: "示例", join } },
  };
}

function validate({ runtimeTranslations, strings }) {
  validateTranslations(runtimeTranslations, strings, ["zh-cn"], "runtime");
}

test("translations and scratchblocks reject extra VM inputs beyond ASCII words", () => {
  for (const extra of ["[字符串]", "[x-y]", "[two words]", "[LEFT]"]) {
    const entry = translatedEntry(template, "连接 [LEFT] 和 [RIGHT] " + extra);
    assert.throws(() => validate(entry), /placeholders do not match/);
    assert.throws(
      () => generateScratchblocks(entry),
      /Unknown or repeated input/,
    );
  }
});

test("translated input order and non-ASCII names match the VM", () => {
  const code = template.replaceAll("LEFT", "左边").replaceAll("RIGHT", "右边");
  const entry = translatedEntry(code, "将 [右边] 接到 [左边] 之后");
  validate(entry);
  const manifest = generateScratchblocks(entry);
  assert.equal(manifest.blocks.join.spec, "join %1 and %2");
  assert.deepEqual(manifest.blocks.join.inputs, ["%s", "%s"]);
  assert.equal(manifest.translations["zh-cn"].join, "将 %2 接到 %1 之后");
  const missing = translatedEntry(code, "连接 [左边]");
  assert.throws(() => validate(missing), /placeholders do not match/);
  assert.throws(() => generateScratchblocks(missing), /each input/);
});

test("destructuring the external dependency API cannot skip inlining", () => {
  for (const binding of [
    "const {external} = Scratch;",
    "const {external: files} = Scratch;",
    "const {['external']: files} = Scratch;",
    "const {external: {blob}} = Scratch;",
    "let files; ({external: files} = Scratch);",
    "function read({external: files} = Scratch) {}",
    "const {Cast, ...rest} = Scratch;",
    "(({external}) => external.blob(url))(Scratch);",
    "(function (api) { api.external.blob(url); })(Scratch);",
    "const loader = Scratch.external.blob;",
    "const loader = Scratch['external'].blob;",
    "const api = Scratch; api.external.blob(url);",
    "Scratch[external].blob('https://example.com/a');",
  ]) {
    assert.throws(
      () => inspectSource(template + "\n" + binding),
      /alias or dynamically access Scratch.external/,
      binding,
    );
  }
});

test("ordinary destructuring and direct dependency calls remain valid", () => {
  const url = "https://cdn.jsdelivr.net/npm/example@2.0.0/model.bin";
  const call = `Scratch.external.blob("${url}")`;
  const code = `${template}
    const {Cast, BlockType: Type} = Scratch;
    const {external} = {external: 42};
    ${call};`;
  const { dependencies } = inspectSource(code);
  assert.equal(dependencies.length, 1);
  assert.equal(dependencies[0].url, url);
  assert.equal(code.slice(...dependencies[0].range), call);
});
