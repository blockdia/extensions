import path from "node:path";
import spdx from "spdx-expression-parse";
import {
  readJSON,
  readFile,
  keys,
  nonempty,
  stringList,
  safePath,
  webURL,
  hash,
} from "./files.js";
import { inspectSource, validateTranslations } from "./source.js";
import { loadSiteLocales, tagIDs } from "./i18n.js";
import { validateDependencies } from "./dependencies.js";
import { generateScratchblocks } from "./scratchblocks.js";

export async function loadCatalog(
  root,
  { example = false, siteURL, editorURL } = {},
) {
  const config = await readJSON(root, "gallery.config.json");
  keys(
    config,
    [
      "siteURL",
      "editorURL",
      "siteLocales",
      "extensionLocales",
      "defaultLocale",
    ],
    "config",
  );
  config.siteURL = webURL(siteURL || config.siteURL, "siteURL", {
    directory: true,
    local: !!siteURL,
  });
  config.editorURL = webURL(editorURL || config.editorURL, "editorURL", {
    local: !!editorURL,
  });
  const dictionaries = await loadSiteLocales(root, config);
  const catalog = await readJSON(root, "catalog.json");
  keys(catalog, ["schemaVersion", "extensions"], "catalog");
  if (catalog.schemaVersion !== 1)
    throw new Error("Unsupported catalog schemaVersion");
  stringList(catalog.extensions, "catalog.extensions");
  const slugs = [...catalog.extensions];
  if (example) slugs.push("examples/basic");
  const extensions = [];
  const ids = new Set();
  for (const slug of slugs) {
    if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(slug))
      throw new Error(`Expected namespace/name slug: ${slug}`);
    const relativeRoot =
      example && slug === "examples/basic"
        ? "templates/basic"
        : `packages/${slug}`;
    // Read through repository root so symlinked package directories cannot escape checks.
    const read = (file) => readFile(root, `${relativeRoot}/${safePath(file)}`);
    const readObject = async (file) => JSON.parse(await read(file));
    try {
      const manifest = await readObject("extension.json");
      keys(
        manifest,
        [
          "id",
          "version",
          "source",
          "image",
          "docs",
          "metadataTranslations",
          "runtimeTranslations",
          "licenseFiles",
          "assets",
          "tags",
          "targets",
          "origin",
          "dependencies",
          "scratchblocks",
        ],
        "manifest",
      );
      if (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(manifest.id))
        throw new Error("Invalid extension id");
      if (
        manifest.scratchblocks !== undefined &&
        typeof manifest.scratchblocks !== "boolean"
      )
        throw new Error("scratchblocks must be a boolean");
      if (ids.has(manifest.id))
        throw new Error(`Duplicate extension id: ${manifest.id}`);
      ids.add(manifest.id);
      if (!/^\d+\.\d+\.\d+$/.test(manifest.version))
        throw new Error("version must be X.Y.Z");
      if (!manifest.source?.endsWith(".js"))
        throw new Error("source must be a JavaScript file");
      const code = (await read(manifest.source)).toString("utf8");
      const inspected = inspectSource(code);
      const { metadata, strings, dependencies } = inspected;
      for (const key of ["id", "name", "description", "license"])
        nonempty(metadata[key], `header.${key}`);
      if (metadata.id !== manifest.id)
        throw new Error("manifest.id must match // ID:");
      spdx(metadata.license);
      if (!metadata.by.length && !metadata.original.length)
        throw new Error("Missing author attribution");
      for (const person of [...metadata.by, ...metadata.original]) {
        nonempty(person.name, "author.name");
        if (person.link) webURL(person.link, "author.link");
      }
      stringList(manifest.licenseFiles, "licenseFiles");
      if (!manifest.licenseFiles.length)
        throw new Error("licenseFiles cannot be empty");
      stringList(manifest.assets, "assets");
      stringList(manifest.tags, "tags");
      if (manifest.tags.some((tag) => !tagIDs.includes(tag)))
        throw new Error("Unknown tag ID");
      if (manifest.docs !== undefined) {
        keys(manifest.docs, config.siteLocales, "docs");
        for (const [locale, file] of Object.entries(manifest.docs)) {
          safePath(file);
          if (!file.endsWith(".md"))
            throw new Error(`docs.${locale} must be Markdown`);
        }
      }
      const docs = manifest.docs || {};
      stringList(manifest.targets, "targets");
      if (
        !manifest.targets.length ||
        manifest.targets.some(
          (target) =>
            !["sprite", "stage", "container", "component"].includes(target),
        )
      )
        throw new Error("Invalid targets");
      keys(
        manifest.origin,
        ["type", "repository", "revision", "path", "modifications"],
        "origin",
      );
      if (manifest.origin.type === "upstream") {
        webURL(manifest.origin.repository, "origin.repository");
        if (!/^[a-f0-9]{40}$/.test(manifest.origin.revision))
          throw new Error("origin.revision must be a full Git commit");
        safePath(manifest.origin.path);
        stringList(manifest.origin.modifications, "origin.modifications");
      } else if (manifest.origin.type !== "original")
        throw new Error("Invalid origin.type");
      const runtimeTranslations = manifest.runtimeTranslations
        ? await readObject(manifest.runtimeTranslations)
        : {};
      validateTranslations(
        runtimeTranslations,
        strings,
        config.extensionLocales,
        "runtimeTranslations",
      );
      const metadataTranslations = manifest.metadataTranslations
        ? await readObject(manifest.metadataTranslations)
        : {};
      validateTranslations(
        metadataTranslations,
        {
          name: { string: metadata.name },
          description: { string: metadata.description },
        },
        config.extensionLocales,
        "metadataTranslations",
      );
      const lock = manifest.dependencies
        ? await readObject(manifest.dependencies)
        : {};
      validateDependencies(dependencies, lock);
      const files = new Map();
      const declared = [
        manifest.source,
        "extension.json",
        ...manifest.licenseFiles,
        ...manifest.assets,
        manifest.image,
        ...Object.values(docs),
        manifest.metadataTranslations,
        manifest.runtimeTranslations,
        manifest.dependencies,
      ].filter(Boolean);
      if (new Set(declared).size !== declared.length)
        throw new Error("A package file is declared more than once");
      for (const file of declared) files.set(file, await read(file));
      if (manifest.image && !/\.(svg|png|jpe?g|webp)$/.test(manifest.image))
        throw new Error("Unsupported image format");
      const entry = {
        slug,
        manifest,
        code,
        metadata,
        strings,
        dependencies,
        lock,
        runtimeTranslations,
        metadataTranslations,
        files,
        sourceSHA256: hash(code),
      };
      if (manifest.scratchblocks !== false)
        entry.scratchblocks = generateScratchblocks(entry);
      extensions.push(entry);
    } catch (error) {
      throw new Error(`${slug}: ${error.message}`, { cause: error });
    }
  }
  return {
    root: path.resolve(root),
    config,
    dictionaries,
    extensions,
    example,
  };
}
