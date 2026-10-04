import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { generateScratchblocks } from "../scripts/lib/scratchblocks.js";
import { loadCatalog } from "../scripts/lib/catalog.js";

function fixture(
  blocks,
  { translations = {}, info = "", before = "", body = "" } = {},
) {
  return {
    metadata: { id: "example", name: "Example" },
    runtimeTranslations: translations,
    code: `(() => {
      ${before}
      class Example {
        constructor() { throw new Error("Do not construct me"); }
        getInfo() { ${body} return { id: "example", ${info} blocks: ${blocks} }; }
        dangerous() { throw new Error("Do not call me"); }
      }
      throw new Error("Do not execute the extension");
    })();`,
  };
}

test("maps argument positions by English text and keeps reordered translations", () => {
  const result = generateScratchblocks(
    fixture(
      `[{
    opcode: "pair", blockType: Scratch.BlockType.COMMAND,
    text: Scratch.translate({ id: "pair", default: "pair [FIRST] with [SECOND]" }),
    arguments: {
      SECOND: { type: Scratch.ArgumentType.NUMBER, defaultValue: dangerous() },
      FIRST: { type: Scratch.ArgumentType.STRING }
    }
  }]`,
      { translations: { "zh-cn": { pair: "将 [SECOND] 与 [FIRST] 配对" } } },
    ),
  );
  assert.equal(result.id, "example");
  assert.deepEqual(result.blocks.pair, {
    spec: "pair %1 with %2",
    inputs: ["%s", "%n"],
    shape: "stack",
  });
  assert.equal(result.translations["zh-cn"].pair, "将 %2 与 %1 配对");
});

test("includes hidden blocks and both conditional lists, but skips palette-only entries", () => {
  const result = generateScratchblocks(
    fixture(`[
    "---", {blockType: Scratch.BlockType.BUTTON, text: dangerous()},
    ...(runtime.detector ? [] : [{blockType: Scratch.BlockType.LABEL, text: dangerous()}]),
    ...(runtime.mode ? [{opcode: "a", blockType: "reporter", text: "first"}] :
      [{opcode: "b", blockType: "Boolean", text: "second?"}]),
    {opcode: "c", blockType: "command", text: "hidden", hideFromPalette: dangerous()}
  ]`),
  );
  assert.deepEqual(Object.keys(result.blocks), ["a", "b", "c"]);
  assert.equal(result.blocks.b.shape, "boolean");
});

test("reads static constants and icon templates without running extension code", () => {
  const result = generateScratchblocks(
    fixture(
      `[
    {opcode: "run", blockType: Scratch.BlockType.COMMAND, text: TEXT}
  ]`,
      {
        before:
          'const ICON = `<svg xmlns="http://www.w3.org/2000/svg"/>`; const TEXT = "outer";',
        body: 'const TEXT = "inner";',
        info: 'color1: "#96f", blockIconURI: `data:image/svg+xml,${encodeURIComponent(ICON)}`,',
      },
    ),
  );
  assert.equal(result.blocks.run.spec, "inner");
  assert.deepEqual(result.category.styles.scratch3, {
    primary: "#9966ff",
    secondary: "#8a5ce6",
    tertiary: "#7a52cc",
  });
  assert.match(result.icons[0].name, /^[A-Za-z]+$/);
  assert.equal(result.category.icon, result.icons[0].name);
  assert.match(
    result.icons[0].scratch3.source.data,
    /^data:image\/svg\+xml,%3Csvg/,
  );
});

test("maps menus without resolving callbacks, and maps caps, hats and single-branch loops", () => {
  const result = generateScratchblocks(
    fixture(
      `[
    {opcode: "menus", blockType: "command", text: "use [A] [B] [C] [D] [E]",
      arguments: {A: {menu: "fixed"}, B: {menu: "dynamic"}, C: {type: "Boolean"},
        D: {type: "color"}, E: {type: "note"}}},
    {opcode: "stop", blockType: "command", isTerminal: true, text: "stop"},
    {opcode: "loop", blockType: "loop", branchCount: 1, text: "repeat"},
    {opcode: "forever", blockType: "loop", isTerminal: true, text: "forever"},
    {opcode: "when", blockType: "event", text: "when ready"}
  ]`,
      {
        info: 'menus: {fixed: ["a"], dynamic: {acceptReporters: true, items: "dangerous"}},',
      },
    ),
  );
  assert.deepEqual(result.blocks.menus.inputs, [
    "%m",
    "%s",
    "%b",
    "%c",
    "%d.note",
  ]);
  assert.equal(result.blocks.stop.shape, "cap");
  assert.equal(result.blocks.loop.shape, "c-block");
  assert.equal(result.blocks.loop.hasLoopArrow, true);
  assert.equal(result.blocks.forever.shape, "c-block cap");
  assert.equal(result.blocks.when.shape, "hat");
});

test("unsupported or ambiguous metadata fails with source context instead of partial output", () => {
  for (const [blocks, error, options] of [
    [
      '[{opcode: "run", blockType: "command", text: dangerous()}]',
      /Unsupported metadata expression/,
    ],
    ['[{opcode: "run", blockType: "xml"}]', /Unsupported block type/],
    [
      '[{opcode: "run", blockType: "loop", text: "loop", branchCount: 2}]',
      /single-branch/,
    ],
    [
      '[{opcode: "run", blockType: "command", text: "use [A]"}]',
      /Missing argument/,
    ],
    [
      '[{opcode: "run", blockType: "command", text: "use [A] [A]", arguments: {A: {type: "string"}}}]',
      /repeated input/,
    ],
    [
      '[{opcode: "run", blockType: "command", text: "use [A]", arguments: {A: {type: "image"}}}]',
      /Unsupported argument/,
    ],
    [
      '[{opcode: "run", blockType: "command", text: "%1 [A]", arguments: {A: {type: "string"}}}]',
      /reserved scratchblocks tokens/,
    ],
    [
      '[{opcode: "run", blockType: "command", text: "@icon"}]',
      /reserved scratchblocks tokens/,
    ],
    [
      '[{opcode: "run", blockType: "command", text: "use [A]", arguments: {A: {menu: "missing"}}}]',
      /Unknown menu/,
    ],
    [
      '[{opcode: "run", blockType: "command", text: TEXT}]',
      /static const/,
      { before: 'let TEXT = "mutable";' },
    ],
    [
      '[{opcode: "run", blockType: "command", text: TEXT}]',
      /Cyclic/,
      { before: "const TEXT = `${TEXT}`;" },
    ],
    ["[]", /without control flow/, { body: "if (runtime.mode) return {};" }],
    ["[]", /No renderable blocks/],
    ["[...dangerous()]", /static blocks array/],
    [
      '[{opcode: "run", blockType: "command", text: "a"}, {opcode: "run", blockType: "command", text: "b"}]',
      /Duplicate opcode/,
    ],
  ]) {
    assert.throws(() => generateScratchblocks(fixture(blocks, options)), error);
  }
  assert.throws(
    () =>
      generateScratchblocks(
        fixture(
          `[{opcode: "run", blockType: "command",
    text: Scratch.translate("use [A]"), arguments: {A: {type: "string"}}}]`,
          { translations: { "zh-cn": { "_use [A]": "丢失参数" } } },
        ),
      ),
    /each input/,
  );
});

test("curated manifests retain runtime IDs, all text blocks and Chinese; Face Sensing is excluded", async () => {
  const catalog = await loadCatalog(
    fileURLToPath(new URL("../", import.meta.url)),
  );
  const manifests = catalog.extensions
    .filter((entry) => entry.scratchblocks)
    .map((entry) => entry.scratchblocks);
  assert.deepEqual(
    manifests.map((manifest) => manifest.id),
    ["text", "videoSprites"],
  );
  assert.equal(Object.keys(manifests[0].blocks).length, 30);
  assert.equal(Object.keys(manifests[1].blocks).length, 5);
  assert.equal(manifests[0].blocks.setText.spec, "show text %1");
  assert.equal(manifests[0].blocks.getLines.shape, "reporter");
  for (const manifest of manifests)
    assert.deepEqual(
      Object.keys(manifest.translations["zh-cn"]),
      Object.keys(manifest.blocks),
    );
});
