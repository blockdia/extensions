import fs from "node:fs/promises";
import path from "node:path";
import { hash, keys, object } from "./files.js";

const pinnedURL =
  /^https:\/\/(?:cdn\.jsdelivr\.net\/npm\/(?:[\w-]+|@[\w-]+\/[\w-]+)@\d+\.\d+\.\d+[^/]*\/|raw\.githubusercontent\.com\/[\w.-]+\/[\w.-]+\/[a-f0-9]{40}\/)/;

export function validateDependencies(calls, lock) {
  object(lock, "dependencies");
  const urls = new Set(calls.map((call) => call.url));
  for (const url of urls) {
    if (!pinnedURL.test(url))
      throw new Error(`Dependency URL must pin a version or commit: ${url}`);
    if (!Object.hasOwn(lock, url))
      throw new Error(`Dependency missing from lock: ${url}`);
    const entry = lock[url];
    keys(entry, ["sha256", "contentType"], url);
    if (!/^[a-f0-9]{64}$/.test(entry.sha256))
      throw new Error(`Invalid dependency SHA256: ${url}`);
    if (
      ![
        "application/javascript; charset=utf-8",
        "application/octet-stream",
        "application/wasm",
      ].includes(entry.contentType)
    )
      throw new Error(`Unsupported content type: ${url}`);
    if (
      calls.some((call) => call.url === url && call.type === "importModule") &&
      !entry.contentType.startsWith("application/javascript")
    )
      throw new Error(`Module must have JavaScript content type: ${url}`);
  }
  for (const url of Object.keys(lock)) {
    if (!urls.has(url)) throw new Error(`Unused dependency in lock: ${url}`);
  }
}

export async function dependencyBytes(
  url,
  entry,
  cacheDir,
  { offline = false, fetcher = fetch } = {},
) {
  const cachePath = path.join(cacheDir, entry.sha256);
  let content;
  try {
    content = await fs.readFile(cachePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    if (offline) throw new Error(`Dependency is not cached (offline): ${url}`);
    const response = await fetcher(url, {
      signal: AbortSignal.timeout(60000),
      redirect: "error",
    });
    if (!response.ok)
      throw new Error(`Dependency HTTP ${response.status}: ${url}`);
    content = Buffer.from(await response.arrayBuffer());
  }
  if (hash(content) !== entry.sha256)
    throw new Error(`Dependency SHA256 mismatch: ${url}`);
  await fs.mkdir(cacheDir, { recursive: true });
  await fs.writeFile(cachePath, content);
  return content;
}

// Embed all declared bytes, so deployed extensions need no CDN or Scratch.external runtime.
// This intentionally supports only the two APIs used by our selected extensions.
export async function bundleDependencies(
  code,
  calls,
  lock,
  cacheDir,
  options = {},
) {
  const contents = new Map();
  for (const url of new Set(calls.map((call) => call.url))) {
    contents.set(url, await dependencyBytes(url, lock[url], cacheDir, options));
  }
  let result = code;
  for (const call of [...calls].sort((a, b) => b.range[0] - a.range[0])) {
    const entry = lock[call.url];
    const bytes = `Uint8Array.from(atob(${JSON.stringify(contents.get(call.url).toString("base64"))}),c=>c.charCodeAt(0))`;
    const blob = `new Blob([${bytes}],{type:${JSON.stringify(entry.contentType)}})`;
    const replacement =
      call.type === "blob"
        ? `Promise.resolve(${blob})`
        : `(async()=>{const url=URL.createObjectURL(${blob});try{return await import(url);}finally{URL.revokeObjectURL(url);}})()`;
    result =
      result.slice(0, call.range[0]) +
      replacement +
      result.slice(call.range[1]);
  }
  return result;
}
