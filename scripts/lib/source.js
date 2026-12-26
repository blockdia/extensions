import * as espree from "espree";
import esquery from "esquery";
import parseMetadata from "../../vendor/turbowarp/parse-extension-metadata.js";
import parseTranslations from "../../vendor/turbowarp/parse-extension-translations.js";

// Keep input parsing identical to Runtime._convertBlockForScratchBlocks.
export const blockInput = /\[(.+?)]/g;

function checkExternalAccess(ast, calls) {
  const reject = () => {
    throw new Error("Do not alias or dynamically access Scratch.external");
  };
  const couldBeExternal = (key, computed) =>
    computed
      ? key.type !== "Literal" || key.value === "external"
      : (key.name ?? key.value) === "external";
  // A destructured property (including renames, nested bindings and rest)
  // has no MemberExpression for the dependency scanner to find.
  const checkBinding = (pattern) => {
    if (pattern.name === "Scratch") return;
    if (
      pattern.type !== "ObjectPattern" ||
      pattern.properties.some(
        (prop) =>
          prop.type === "RestElement" ||
          couldBeExternal(prop.key, prop.computed),
      )
    )
      reject();
  };
  for (const binding of esquery(
    ast,
    'VariableDeclarator[init.name="Scratch"], AssignmentExpression[right.name="Scratch"], AssignmentPattern[right.name="Scratch"]',
  )) {
    checkBinding(binding.id ?? binding.left);
  }
  // Extensions typically receive Scratch through an immediately invoked wrapper.
  for (const call of esquery(ast, "CallExpression[callee.params]")) {
    call.callee.params.forEach((param, index) => {
      if (call.arguments[index]?.name === "Scratch") checkBinding(param);
    });
  }
  const direct = new Set(calls.map((call) => call.callee.object));
  for (const access of esquery(
    ast,
    'MemberExpression[object.name="Scratch"]',
  )) {
    if (
      couldBeExternal(access.property, access.computed) &&
      (access.computed || !direct.has(access))
    )
      reject();
  }
}

export function inspectSource(code) {
  const ast = espree.parse(code, { ecmaVersion: 2022, range: true });
  // These parsers inspect syntax; extension code is never executed by the builder.
  for (const property of esquery(ast, "Property")) {
    const key = property.key.name ?? property.key.value;
    if (["__proto__", "constructor", "prototype"].includes(key)) {
      throw new Error(`Unsupported object key: ${key}`);
    }
  }
  if (
    esquery(
      ast,
      'CallExpression[callee.object.object.name="Scratch"][callee.object.property.name="translate"][callee.property.name="setup"]',
    ).length
  ) {
    throw new Error(
      "Keep runtime translations in the manifest file, not Scratch.translate.setup()",
    );
  }
  const metadata = parseMetadata(code);
  const strings = parseTranslations(code);
  const infoMethods = esquery(ast, 'MethodDefinition[key.name="getInfo"]');
  const ids = infoMethods.flatMap((method) =>
    esquery(
      method.value.body,
      'ReturnStatement > ObjectExpression > Property[key.name="id"]',
    ).map((property) => property.value.value),
  );
  if (ids.length !== 1 || ids[0] !== metadata.id) {
    throw new Error("getInfo() must return one literal id matching // ID:");
  }
  const externalCalls = esquery(
    ast,
    'CallExpression[callee.object.object.name="Scratch"][callee.object.property.name="external"]',
  );
  checkExternalAccess(ast, externalCalls);
  const dependencies = externalCalls.map((call) => {
    const type = call.callee.property.name;
    const url = call.arguments[0]?.value;
    if (
      call.callee.computed ||
      !["importModule", "blob"].includes(type) ||
      call.arguments.length !== 1 ||
      typeof url !== "string"
    ) {
      throw new Error(
        "Supported dependency syntax: Scratch.external.importModule/blob(literalURL)",
      );
    }
    return { url, type, range: call.range };
  });
  // Duplicate translation IDs with different source strings would silently overwrite upstream.
  const seen = new Map();
  for (const call of esquery(
    ast,
    'CallExpression[callee.object.name="Scratch"][callee.property.name="translate"]',
  )) {
    const argument = call.arguments[0];
    const properties = Object.fromEntries(
      (argument.properties || []).map((p) => [
        p.key.name ?? p.key.value,
        p.value?.value,
      ]),
    );
    const value =
      argument.type === "Literal" ? argument.value : properties.default;
    const id = properties.id || `_${value}`;
    if (seen.has(id) && seen.get(id) !== value)
      throw new Error(`Translation ID has conflicting defaults: ${id}`);
    seen.set(id, value);
  }
  return { metadata, strings, dependencies };
}

const placeholders = (text) =>
  JSON.stringify([
    (text.match(blockInput) || []).sort(),
    (text.match(/\{[A-Za-z0-9_]+\}/g) || []).sort(),
  ]);

export function validateTranslations(translations, strings, locales, label) {
  if (
    !translations ||
    typeof translations !== "object" ||
    Array.isArray(translations)
  )
    throw new Error(`${label}: expected an object`);
  for (const [locale, values] of Object.entries(translations)) {
    if (locale === "en" || !locales.includes(locale))
      throw new Error(`${label}: unmaintained locale ${locale}`);
    if (!values || typeof values !== "object" || Array.isArray(values))
      throw new Error(`${label}/${locale}: expected an object`);
    for (const [id, value] of Object.entries(values)) {
      if (!Object.hasOwn(strings, id))
        throw new Error(`${label}/${locale}: unknown translation ID ${id}`);
      if (typeof value !== "string" || !value.trim())
        throw new Error(`${label}/${locale}/${id}: empty translation`);
      if (placeholders(value) !== placeholders(strings[id].string))
        throw new Error(`${label}/${locale}/${id}: placeholders do not match`);
    }
    // An included locale must be complete; omitted locales fall back to source English.
    for (const id of Object.keys(strings)) {
      if (!Object.hasOwn(values, id))
        throw new Error(`${label}/${locale}: missing translation ${id}`);
    }
  }
}

export function injectTranslations(code, translations) {
  if (!Object.keys(translations).length) return code;
  const boundary = code.search(/^(?!\/\/)[^\r\n]/m);
  const index = boundary === -1 ? code.length : boundary;
  return (
    code.slice(0, index) +
    `Scratch.translate.setup(${JSON.stringify(translations)});\n` +
    code.slice(index)
  );
}
