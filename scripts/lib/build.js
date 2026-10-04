import fs from "node:fs/promises";
import path from "node:path";
import { loadCatalog } from "./catalog.js";
import { readFile, json, hash } from "./files.js";
import { injectTranslations } from "./source.js";
import { bundleDependencies } from "./dependencies.js";
import { renderGallery, renderExtension, renderAttribution } from "./render.js";

export async function buildGallery(root, options = {}) {
  const catalog = await loadCatalog(root, options);
  const { config } = catalog;
  const files = new Map();
  const add = (file, content) => {
    if (files.has(file)) throw new Error(`Output collision: ${file}`);
    files.set(file, Buffer.isBuffer(content) ? content : Buffer.from(content));
  };
  for (const file of ["style.css", "gallery.js", "icon.svg", "unknown.svg"])
    add(`assets/${file}`, await readFile(root, `website/${file}`));
  for (const file of ["LICENSE", "UPSTREAM.md"])
    add(file, await readFile(root, file));
  const extensions = [];
  for (const entry of catalog.extensions) {
    const { slug, manifest, metadata } = entry;
    const bundled = await bundleDependencies(
      entry.code,
      entry.dependencies,
      entry.lock,
      path.join(root, ".cache/dependencies"),
      options,
    );
    const script = injectTranslations(bundled, entry.runtimeTranslations);
    add(`${slug}.js`, script);
    // Only explicitly declared package files are ever published, including source and licenses.
    for (const [file, content] of entry.files)
      add(`source/${slug}/${file}`, content);
    for (const file of manifest.assets)
      add(`resources/${slug}/${file}`, entry.files.get(file));
    let image = "assets/unknown.svg";
    if (manifest.image) {
      image = `images/${slug}${path.extname(manifest.image)}`;
      add(image, entry.files.get(manifest.image));
    }
    const extension = {
      slug,
      id: metadata.id,
      name: metadata.name,
      description: metadata.description,
      nameTranslations: Object.fromEntries(
        Object.entries(entry.metadataTranslations).map(([locale, value]) => [
          locale,
          value.name,
        ]),
      ),
      descriptionTranslations: Object.fromEntries(
        Object.entries(entry.metadataTranslations).map(([locale, value]) => [
          locale,
          value.description,
        ]),
      ),
      by: metadata.by,
      original: metadata.original,
      image,
      docs: true,
      scratchCompatible: metadata.scratchCompatible,
      extensionURL: new URL(`${slug}.js`, config.siteURL).href,
      docsURI: new URL(`${slug}.html`, config.siteURL).href,
      version: manifest.version,
      license: metadata.license,
      licenseFiles: manifest.licenseFiles,
      tags: manifest.tags,
      targets: manifest.targets,
      origin: manifest.origin,
      sourceSHA256: entry.sourceSHA256,
      sha256: hash(script),
    };
    extensions.push(extension);
    const markdown = manifest.docs
      ? entry.files.get(manifest.docs).toString("utf8")
      : "";
    add(
      `${slug}.html`,
      renderExtension(config, extension, markdown, options.example),
    );
    // Directory index also serves extensionless documentation links on plain static hosts.
    add(
      `${slug}/index.html`,
      renderExtension(config, extension, markdown, options.example),
    );
  }
  add("index.html", renderGallery(config, extensions, options.example));
  add(
    "attribution.html",
    renderAttribution(config, extensions, options.example),
  );
  add("generated-metadata/extensions-v0.json", json({ extensions }));
  add(".nojekyll", "");
  add(
    "404.html",
    '<!doctype html><meta charset="utf-8"><title>未找到页面</title><h1>未找到页面</h1>',
  );
  const manifest = {
    schemaVersion: 1,
    extensions: extensions.map(
      ({ id, slug, version, sha256, sourceSHA256, origin }) => ({
        id,
        slug,
        version,
        sha256,
        sourceSHA256,
        origin,
      }),
    ),
    files: Object.fromEntries(
      [...files]
        .sort(([a], [b]) => a.localeCompare(b, "en"))
        .map(([file, bytes]) => [
          file,
          { sha256: hash(bytes), bytes: bytes.length },
        ]),
    ),
  };
  add("build-manifest.json", json(manifest));
  return { files, config, extensions };
}

export async function exportBuild(root, build) {
  // Only replace the known generated directory after the entire build has succeeded.
  const output = path.join(root, "dist");
  try {
    if ((await fs.lstat(output)).isSymbolicLink())
      throw new Error("Refusing to replace symlinked dist");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await fs.rm(output, { recursive: true, force: true });
  for (const [file, bytes] of build.files) {
    const destination = path.join(output, file);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, bytes);
  }
  return output;
}
