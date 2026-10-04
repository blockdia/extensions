import fs from "node:fs/promises";
import path from "node:path";
import { loadCatalog } from "./catalog.js";
import { readFile, json, hash } from "./files.js";
import { injectTranslations } from "./source.js";
import { bundleDependencies } from "./dependencies.js";
import {
  renderGallery,
  renderExtension,
  renderAttribution,
  renderLanguageEntry,
  renderNotFound,
} from "./render.js";
import { documentationLocale } from "./i18n.js";

export async function buildGallery(root, options = {}) {
  const catalog = await loadCatalog(root, options);
  const { config, dictionaries } = catalog;
  const files = new Map();
  const add = (file, content) => {
    if (files.has(file)) throw new Error(`Output collision: ${file}`);
    files.set(file, Buffer.isBuffer(content) ? content : Buffer.from(content));
  };
  for (const file of [
    "style.css",
    "gallery.js",
    "locale.js",
    "icon.svg",
    "unknown.svg",
  ])
    add(`assets/${file}`, await readFile(root, `website/${file}`));
  for (const file of ["LICENSE", "UPSTREAM.md"])
    add(file, await readFile(root, file));
  const extensions = [];
  for (const entry of catalog.extensions) {
    const { slug, manifest, metadata } = entry;
    const scratchblocksPath = `scratchblocks/${slug}.json`;
    if (entry.scratchblocks) add(scratchblocksPath, json(entry.scratchblocks));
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
      ...(entry.scratchblocks
        ? {
            scratchblocksURL: new URL(scratchblocksPath, config.siteURL).href,
          }
        : {}),
      docsURI: new URL(`${slug}.html`, config.siteURL).href,
      docsTranslations: Object.fromEntries(
        config.siteLocales.map((locale) => [
          locale,
          new URL(`${locale}/${slug}.html`, config.siteURL).href,
        ]),
      ),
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
    for (const locale of config.siteLocales) {
      const docs = manifest.docs || {};
      const docsLocale = documentationLocale(
        docs,
        locale,
        config.defaultLocale,
      );
      const markdown = docsLocale
        ? entry.files.get(docs[docsLocale]).toString("utf8")
        : "";
      const html = renderExtension(
        config,
        dictionaries,
        locale,
        extension,
        markdown,
        docsLocale,
        options.example,
      );
      add(`${locale}/${slug}.html`, html);
      add(`${locale}/${slug}/index.html`, html);
    }
    // Preserve existing documentation URLs as language-neutral entry points.
    const entryHTML = renderLanguageEntry(
      config,
      dictionaries,
      `${slug}.html`,
      options.example,
    );
    add(`${slug}.html`, entryHTML);
    add(`${slug}/index.html`, entryHTML);
  }
  for (const locale of config.siteLocales) {
    add(
      `${locale}/index.html`,
      renderGallery(config, dictionaries, locale, extensions, options.example),
    );
    add(
      `${locale}/attribution.html`,
      renderAttribution(
        config,
        dictionaries,
        locale,
        extensions,
        options.example,
      ),
    );
    add(`${locale}/404.html`, renderNotFound(config, dictionaries, locale));
  }
  add(
    "index.html",
    renderLanguageEntry(config, dictionaries, "", options.example),
  );
  add(
    "attribution.html",
    renderLanguageEntry(
      config,
      dictionaries,
      "attribution.html",
      options.example,
    ),
  );
  add("generated-metadata/extensions-v0.json", json({ extensions }));
  add("_headers", await readFile(root, "website/_headers"));
  add(".nojekyll", "");
  add("404.html", renderNotFound(config, dictionaries, config.defaultLocale));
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
