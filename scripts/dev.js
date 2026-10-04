import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildGallery } from "./lib/build.js";
import { createGalleryServer } from "./lib/server.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--example"))
  throw new Error("Usage: npm run dev -- [--example]");
// Keep port 8000: the editor trusts this exact localhost origin for development.
const options = {
  example: args.includes("--example"),
  siteURL: "http://localhost:8000/",
  editorURL: process.env.EDITOR_URL,
};
let revision = 0;
let builtRevision = -1;
let pending;
let current;
let failure;
const getBuild = async () => {
  if (pending) return pending;
  if (builtRevision === revision) {
    if (failure) throw failure;
    return current;
  }
  const startedAt = revision;
  pending = buildGallery(root, options)
    .then((build) => {
      current = build;
      failure = null;
      console.log(
        `Built ${build.extensions.length} extensions. Refresh the page or reload the extension to see changes.`,
      );
      return build;
    })
    .catch((error) => {
      failure = error;
      throw error;
    })
    .finally(() => {
      builtRevision = startedAt;
      pending = null;
    });
  return pending;
};
// A failed rebuild never serves the previous successful snapshot.
const watcher = fs.watch(root, { recursive: true }, (_event, filename) => {
  if (!filename) return;
  const first = filename.toString().split(path.sep)[0];
  if (
    [
      "catalog.json",
      "gallery.config.json",
      "packages",
      "templates",
      "website",
      "UPSTREAM.md",
      "LICENSE",
    ].includes(first)
  )
    revision++;
});
const server = createGalleryServer(getBuild);
server.on("error", (error) => {
  console.error(error.message);
  watcher.close();
  process.exitCode = 1;
});
server.listen(8000, "localhost", () =>
  console.log("Gallery: http://localhost:8000/ (Ctrl+C to stop)"),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    watcher.close();
    server.close();
  });
