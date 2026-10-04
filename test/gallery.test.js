import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { buildGallery, exportBuild } from "../scripts/lib/build.js";
import { loadCatalog } from "../scripts/lib/catalog.js";
import {
  dependencyBytes,
  bundleDependencies,
  validateDependencies,
} from "../scripts/lib/dependencies.js";
import { createGalleryServer } from "../scripts/lib/server.js";
import { inspectSource } from "../scripts/lib/source.js";
import { hash, json } from "../scripts/lib/files.js";

const repository = fileURLToPath(new URL("../", import.meta.url));
const slug = "test/example";

async function fixture(t) {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), "blockdia-gallery-test-"),
  );
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const file of ["gallery.config.json", "LICENSE", "UPSTREAM.md"])
    await fs.copyFile(path.join(repository, file), path.join(root, file));
  await fs.cp(path.join(repository, "website"), path.join(root, "website"), {
    recursive: true,
  });
  await fs.cp(
    path.join(repository, "templates"),
    path.join(root, "templates"),
    { recursive: true },
  );
  await fs.cp(
    path.join(repository, "templates/basic"),
    path.join(root, `packages/${slug}`),
    { recursive: true },
  );
  const writeJSON = (file, value) =>
    fs.writeFile(path.join(root, file), json(value));
  await writeJSON("catalog.json", { schemaVersion: 1, extensions: [slug] });
  return {
    root,
    writeJSON,
    packagePath: `packages/${slug}`,
    manifest: JSON.parse(
      await fs.readFile(path.join(root, `packages/${slug}/extension.json`)),
    ),
  };
}

test("only explicitly selected packages and declared files are published", async (t) => {
  const { root, packagePath } = await fixture(t);
  await fs.writeFile(
    path.join(root, packagePath, "private.js"),
    "throw new Error('never publish')",
  );
  await fs.mkdir(path.join(root, "packages/unlisted"));
  await fs.writeFile(
    path.join(root, "packages/unlisted/secret.js"),
    "unselected",
  );
  const build = await buildGallery(root);
  assert.equal(build.extensions.length, 1);
  assert.ok(build.files.has("test/example.js"));
  assert.ok(build.files.has("source/test/example/LICENSE"));
  assert.ok(
    ![...build.files.keys()].some((file) =>
      /private|secret|templates|examples\/basic/.test(file),
    ),
  );
  assert.ok(build.files.has("test/example.html"));
  assert.ok(build.files.has("test/example/index.html"));
});

test("build never executes extension code and preserves its header", async (t) => {
  const { root, packagePath } = await fixture(t);
  const source = path.join(root, packagePath, "extension.js");
  await fs.appendFile(
    source,
    "\nthrow new Error('building must not execute me');\n",
  );
  const build = await buildGallery(root);
  assert.match(
    build.files.get(`${slug}.js`).toString(),
    /^\/\/ Name: Text Example/,
  );
});

test("built example registers with translated blocks and usable arguments", async (t) => {
  const { root } = await fixture(t);
  const build = await buildGallery(root);
  let translations;
  let extension;
  const translate = (message) => translations["zh-cn"][message.id];
  translate.setup = (data) => {
    translations = data;
  };
  vm.runInNewContext(
    build.files.get(`${slug}.js`).toString(),
    {
      Scratch: {
        translate,
        extensions: {
          register: (value) => {
            extension = value;
          },
        },
        BlockType: { REPORTER: "reporter" },
        ArgumentType: { STRING: "string" },
        Cast: { toString: String },
      },
    },
    { timeout: 1000 },
  );
  assert.equal(extension.getInfo().name, "文本示例");
  assert.equal(extension.getInfo().blocks[0].text, "连接 [LEFT] 和 [RIGHT]");
  assert.equal(extension.join({ LEFT: "值：", RIGHT: 42 }), "值：42");
});

test("missing, stale and mismatched translations fail validation", async (t) => {
  const { root, packagePath, writeJSON } = await fixture(t);
  for (const [values, expected] of [
    [{ name: "示例" }, /missing translation/],
    [
      { name: "示例", join: "连接 [LEFT]", unused: "过期" },
      /placeholders|unknown translation/,
    ],
    [
      { name: "示例", join: "连接 [LEFT] 和 [RIGHT]", unused: "过期" },
      /unknown translation/,
    ],
  ]) {
    await writeJSON(`${packagePath}/locales/runtime.json`, { "zh-cn": values });
    await assert.rejects(loadCatalog(root), expected);
  }
});

test("only deliberately maintained locales are accepted", async (t) => {
  const { root, packagePath, writeJSON } = await fixture(t);
  await writeJSON(`${packagePath}/locales/runtime.json`, {
    fr: { name: "Test", join: "[LEFT] [RIGHT]" },
  });
  await assert.rejects(loadCatalog(root), /unmaintained locale/);
});

test("missing locale is allowed and falls back to source strings", async (t) => {
  const { root, packagePath, writeJSON } = await fixture(t);
  await writeJSON(`${packagePath}/locales/runtime.json`, {});
  const build = await buildGallery(root);
  assert.doesNotMatch(
    build.files.get(`${slug}.js`).toString(),
    /Scratch.translate.setup/,
  );
});

test("duplicate IDs cannot publish under different slugs", async (t) => {
  const { root, packagePath, writeJSON } = await fixture(t);
  await fs.cp(
    path.join(root, packagePath),
    path.join(root, "packages/test/duplicate"),
    { recursive: true },
  );
  await writeJSON("catalog.json", {
    schemaVersion: 1,
    extensions: [slug, "test/duplicate"],
  });
  await assert.rejects(loadCatalog(root), /Duplicate extension id/);
});

test("runtime ID must match manifest and header", async (t) => {
  const { root, packagePath } = await fixture(t);
  const location = path.join(root, packagePath, "extension.js");
  await fs.writeFile(
    location,
    (await fs.readFile(location, "utf8")).replace(
      'id: "blockdiaExample"',
      'id: "anotherId"',
    ),
  );
  await assert.rejects(loadCatalog(root), /matching \/\/ ID/);
});

test("package traversal, undeclared schema fields and symlinks are rejected", async (t) => {
  const { root, packagePath, manifest, writeJSON } = await fixture(t);
  await writeJSON(`${packagePath}/extension.json`, {
    ...manifest,
    assets: ["../private.txt"],
  });
  await assert.rejects(loadCatalog(root), /Unsafe relative path/);
  await writeJSON(`${packagePath}/extension.json`, {
    ...manifest,
    runtimeTranslation: "typo",
  });
  await assert.rejects(loadCatalog(root), /unknown field/);
  await writeJSON(`${packagePath}/extension.json`, manifest);
  await fs.rm(path.join(root, packagePath, "cover.svg"));
  await fs.symlink(
    path.join(root, "website/unknown.svg"),
    path.join(root, packagePath, "cover.svg"),
  );
  await assert.rejects(loadCatalog(root), /Symlinks/);
});

test("duplicate file declarations and missing license files fail closed", async (t) => {
  const { root, packagePath, manifest, writeJSON } = await fixture(t);
  await writeJSON(`${packagePath}/extension.json`, {
    ...manifest,
    assets: ["extension.js"],
  });
  await assert.rejects(loadCatalog(root), /declared more than once/);
  await writeJSON(`${packagePath}/extension.json`, {
    ...manifest,
    licenseFiles: [],
  });
  await assert.rejects(loadCatalog(root), /licenseFiles cannot be empty/);
});

test("HTML in metadata and documentation cannot become page script", async (t) => {
  const { root, packagePath, writeJSON } = await fixture(t);
  await writeJSON(`${packagePath}/locales/metadata.json`, {
    "zh-cn": {
      name: '<img src=x onerror="alert(1)">',
      description: "安全文本",
    },
  });
  await fs.writeFile(
    path.join(root, packagePath, "README.md"),
    "# Demo\n<script>alert(1)</script>\n[bad](javascript:alert(1))",
  );
  const build = await buildGallery(root);
  assert.doesNotMatch(build.files.get("index.html").toString(), /<img src=x/);
  assert.doesNotMatch(
    build.files.get(`${slug}.html`).toString(),
    /<script>alert|href="javascript:/,
  );
});

test("site subpaths and editor links use configured URLs", async (t) => {
  const { root } = await fixture(t);
  const build = await buildGallery(root, {
    siteURL: "https://example.org/gallery/",
    editorURL: "https://editor.example.org/playground",
  });
  assert.equal(
    build.extensions[0].extensionURL,
    "https://example.org/gallery/test/example.js",
  );
  assert.match(
    build.files.get("index.html").toString(),
    /https:\/\/example.org\/gallery\/assets\/style.css/,
  );
  assert.match(
    build.files.get("index.html").toString(),
    /https:\/\/editor.example.org\/playground\?extension=/,
  );
});

test("builds are deterministic and a fresh export removes stale extensions", async (t) => {
  const { root, writeJSON } = await fixture(t);
  const first = await buildGallery(root);
  const second = await buildGallery(root);
  assert.deepEqual(first.files, second.files);
  await exportBuild(root, first);
  await writeJSON("catalog.json", { schemaVersion: 1, extensions: [] });
  await exportBuild(root, await buildGallery(root));
  await assert.rejects(fs.stat(path.join(root, "dist/test/example.js")), {
    code: "ENOENT",
  });
});

test("dependency lock requires immutable URLs, matching calls, and no unused entries", () => {
  assert.throws(
    () =>
      validateDependencies(
        [{ url: "https://example.org/latest.js", type: "blob" }],
        {},
      ),
    /pin/,
  );
  assert.throws(
    () => validateDependencies([], { "https://example.org/x": {} }),
    /Unused/,
  );
});

test("dependency cache validates bytes, supports offline builds and rejects tampering", async (t) => {
  const { root } = await fixture(t);
  const cache = path.join(root, ".cache");
  const bytes = Buffer.from("model bytes");
  const entry = {
    sha256: hash(bytes),
    contentType: "application/octet-stream",
  };
  const fetcher = async () => new Response(bytes);
  await assert.rejects(
    dependencyBytes("https://example.org/model", entry, cache, {
      offline: true,
    }),
    /not cached/,
  );
  assert.deepEqual(
    await dependencyBytes("https://example.org/model", entry, cache, {
      fetcher,
    }),
    bytes,
  );
  assert.deepEqual(
    await dependencyBytes("https://example.org/model", entry, cache, {
      offline: true,
    }),
    bytes,
  );
  await fs.writeFile(path.join(cache, entry.sha256), "tampered");
  await assert.rejects(
    dependencyBytes("https://example.org/model", entry, cache, {
      offline: true,
    }),
    /SHA256 mismatch/,
  );
});

test("dependency inliner preserves exact binary bytes without a runtime CDN", async (t) => {
  const { root } = await fixture(t);
  const location = "https://cdn.jsdelivr.net/npm/example@1.0.0/model.bin";
  const code = `Scratch.external.blob(${JSON.stringify(location)})`;
  const bytes = Buffer.from([0, 1, 255, 128, 65]);
  const lock = {
    [location]: {
      sha256: hash(bytes),
      contentType: "application/octet-stream",
    },
  };
  const bundled = await bundleDependencies(
    code,
    [{ url: location, type: "blob", range: [0, code.length] }],
    lock,
    path.join(root, ".cache"),
    { fetcher: async () => new Response(bytes) },
  );
  assert.doesNotMatch(bundled, /Scratch\.external|cdn\.jsdelivr/);
  const blob = await vm.runInNewContext(bundled, { Blob, Uint8Array, atob });
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()), bytes);
});

test("unsupported dependency calls, inline translations and conflicting IDs fail", async () => {
  const code = await fs.readFile(
    path.join(repository, "templates/basic/extension.js"),
    "utf8",
  );
  assert.throws(
    () =>
      inspectSource(
        code + '\nScratch.external.fetch("https://example.org/x");',
      ),
    /Supported dependency syntax/,
  );
  assert.throws(
    () => inspectSource(code + "\nScratch.translate.setup({});"),
    /Keep runtime translations/,
  );
  assert.throws(
    () =>
      inspectSource(code + '\nScratch.translate({id:"name",default:"Other"});'),
    /conflicting defaults/,
  );
});

test("server serves only artifact routes, CORS and correct MIME; errors fail closed", async (t) => {
  const { root } = await fixture(t);
  const build = await buildGallery(root);
  let failed = false;
  const server = createGalleryServer(async () => {
    if (failed) throw new Error("Intentional test build failure");
    return build;
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const script = await fetch(`${origin}/${slug}.js`);
  assert.equal(script.status, 200);
  assert.match(script.headers.get("content-type"), /javascript/);
  assert.equal(script.headers.get("access-control-allow-origin"), "*");
  assert.equal((await fetch(`${origin}/${slug}`)).status, 200);
  assert.equal((await fetch(`${origin}/.git/config`)).status, 404);
  assert.equal(
    (await fetch(`${origin}/templates/basic/extension.js`)).status,
    404,
  );
  assert.equal((await fetch(`${origin}/%ZZ`)).status, 400);
  assert.equal((await fetch(`${origin}/%2e%2e%2fpackage.json`)).status, 400);
  assert.equal((await fetch(`${origin}/`, { method: "POST" })).status, 405);
  failed = true;
  assert.equal((await fetch(`${origin}/${slug}.js`)).status, 503);
});

test("selected Lab baseline has stable IDs, complete Chinese strings and exactly eight locked dependencies", async () => {
  const catalog = await loadCatalog(repository);
  assert.deepEqual(
    catalog.extensions.map((entry) => entry.metadata.id),
    ["text", "faceSensing", "videoSprites"],
  );
  assert.deepEqual(
    catalog.extensions.map((entry) => entry.slug),
    ["lab/text", "lab/face-sensing", "lab/video-sprites"],
  );
  assert.equal(
    catalog.extensions.reduce(
      (count, entry) => count + entry.dependencies.length,
      0,
    ),
    8,
  );
  for (const entry of catalog.extensions) {
    assert.equal(
      Object.keys(entry.runtimeTranslations["zh-cn"]).length,
      Object.keys(entry.strings).length,
    );
    assert.deepEqual(entry.manifest.origin.modifications, []);
  }
});
