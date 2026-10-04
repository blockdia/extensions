import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

export const hash = (data) => createHash("sha256").update(data).digest("hex");
export const json = (value) => JSON.stringify(value, null, 2) + "\n";
export const object = (value, label) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label}: expected an object`);
  }
};
export const keys = (value, allowed, label) => {
  object(value, label);
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key))
      throw new Error(`${label}: unknown field ${key}`);
  }
};
export const nonempty = (value, label) => {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${label}: expected a nonempty string`);
  }
};
export const stringList = (value, label) => {
  if (!Array.isArray(value)) throw new Error(`${label}: expected an array`);
  for (const item of value) nonempty(item, label);
  if (new Set(value).size !== value.length)
    throw new Error(`${label}: duplicate value`);
};
export const safePath = (value) => {
  if (
    typeof value !== "string" ||
    !/^[a-zA-Z0-9_./-]+$/.test(value) ||
    value
      .split("/")
      .some(
        (part) =>
          !part || part === "." || part === ".." || part.startsWith("."),
      )
  ) {
    throw new Error(`Unsafe relative path: ${value}`);
  }
  return value;
};

// Reject symlinks in every component, including links back into the package.
export async function readFile(root, relative) {
  safePath(relative);
  let location = root;
  for (const part of relative.split("/")) {
    location = path.join(location, part);
    if ((await fs.lstat(location)).isSymbolicLink()) {
      throw new Error(`Symlinks are not publishable: ${relative}`);
    }
  }
  if (!(await fs.stat(location)).isFile())
    throw new Error(`Not a file: ${relative}`);
  return fs.readFile(location);
}

export async function readJSON(root, relative) {
  try {
    return JSON.parse(await readFile(root, relative));
  } catch (error) {
    throw new Error(`${relative}: ${error.message}`, { cause: error });
  }
}

export function webURL(
  value,
  label,
  { directory = false, local = false } = {},
) {
  const url = new URL(value);
  if (
    (url.protocol !== "https:" &&
      !(local && url.protocol === "http:" && url.hostname === "localhost")) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (directory && !url.pathname.endsWith("/"))
  ) {
    throw new Error(
      `${label}: expected ${local ? "HTTPS or localhost HTTP" : "HTTPS"}${directory ? " directory URL ending in /" : " URL"}`,
    );
  }
  return url.href;
}
