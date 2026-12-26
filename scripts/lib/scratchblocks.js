import * as espree from "espree";
import esquery from "esquery";
import { blockInput } from "./source.js";

const blockTypes = {
  COMMAND: "command",
  REPORTER: "reporter",
  BOOLEAN: "Boolean",
  HAT: "hat",
  EVENT: "event",
  LOOP: "loop",
  CONDITIONAL: "conditional",
  BUTTON: "button",
  LABEL: "label",
  XML: "xml",
};
const argumentTypes = {
  STRING: "string",
  NUMBER: "number",
  BOOLEAN: "Boolean",
  ANGLE: "angle",
  COLOR: "color",
  NOTE: "note",
  MATRIX: "matrix",
  IMAGE: "image",
  COSTUME: "costume",
  SOUND: "sound",
};
const shapes = {
  command: "stack",
  reporter: "reporter",
  Boolean: "boolean",
  hat: "hat",
  event: "hat",
  loop: "c-block",
  conditional: "c-block",
};
const inputTypes = {
  string: "%s",
  number: "%n",
  Boolean: "%b",
  angle: "%n",
  color: "%c",
  note: "%d.note",
  costume: "%m.costume",
  sound: "%m.sound",
};
const own = (object, key) => Object.hasOwn(object, key);

// A deliberately small AST reader, not a JavaScript evaluator. Only fields used
// for rendering are read; constructors, menu callbacks and block code never run.
export function generateScratchblocks(entry) {
  const fail = (message, node) => {
    const line = node?.loc?.start.line;
    throw new Error(
      `scratchblocks ${entry.metadata.id}${line ? `:${line}` : ""}: ${message}`,
    );
  };
  const ast = espree.parse(entry.code, { ecmaVersion: 2022, loc: true });
  const parents = new WeakMap();
  function visit(node, parent) {
    if (!node || typeof node.type !== "string") return;
    parents.set(node, parent);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach((child) => visit(child, node));
      else if (value && typeof value === "object") visit(value, node);
    }
  }
  visit(ast, null);

  function binding(node, name) {
    for (let scope = node; scope; scope = parents.get(scope)) {
      if (scope.type === "Program" || scope.type === "BlockStatement") {
        for (const statement of scope.body) {
          if (statement.type === "VariableDeclaration") {
            for (const declaration of statement.declarations) {
              if (declaration.id.type !== "Identifier") continue;
              if (declaration.id.name === name) {
                if (statement.kind !== "const")
                  fail(`'${name}' must be a static const`, node);
                return declaration.init;
              }
            }
          } else if (statement.id?.name === name) {
            fail(`'${name}' is not a static const`, node);
          }
        }
      }
      if (scope.params?.some((param) => param.name === name))
        fail(`Cannot read parameter '${name}'`, node);
    }
    return null;
  }
  function resolve(node) {
    const seen = new Set();
    while (node?.type === "Identifier") {
      if (seen.has(node)) fail("Cyclic const reference", node);
      seen.add(node);
      const value = binding(node, node.name);
      if (!value) fail(`Cannot statically read '${node.name}'`, node);
      node = value;
    }
    return node;
  }
  function properties(node) {
    node = resolve(node);
    if (node?.type !== "ObjectExpression") fail("Expected static object", node);
    const result = Object.create(null);
    for (const property of node.properties) {
      if (
        property.type !== "Property" ||
        property.computed ||
        property.method ||
        property.kind !== "init"
      )
        fail(
          "Object spreads, computed keys and accessors are unsupported",
          property,
        );
      const key = property.key.name ?? property.key.value;
      if (own(result, key)) fail(`Duplicate property '${key}'`, property);
      result[key] = property.value;
    }
    return result;
  }
  const evaluating = new Set();
  function scalar(raw, locale = "en") {
    const node = resolve(raw);
    if (!node) return undefined;
    if (evaluating.has(node)) fail("Cyclic metadata expression", node);
    evaluating.add(node);
    try {
      if (node.type === "Literal" && !node.regex && !node.bigint)
        return node.value;
      if (node.type === "TemplateLiteral")
        return node.quasis.reduce(
          (text, part, i) =>
            text +
            part.value.cooked +
            (i < node.expressions.length
              ? scalar(node.expressions[i], locale)
              : ""),
          "",
        );
      if (node.type === "MemberExpression" && !node.computed) {
        const group = node.object;
        if (
          group.type === "MemberExpression" &&
          !group.computed &&
          group.object.name === "Scratch"
        ) {
          const values =
            group.property.name === "BlockType"
              ? blockTypes
              : group.property.name === "ArgumentType"
                ? argumentTypes
                : {};
          if (own(values, node.property.name))
            return values[node.property.name];
        }
      }
      if (node.type === "CallExpression" && node.arguments.length === 1) {
        const callee = node.callee;
        if (
          callee.type === "MemberExpression" &&
          !callee.computed &&
          callee.object.name === "Scratch" &&
          callee.property.name === "translate"
        ) {
          const argument = resolve(node.arguments[0]);
          const message =
            argument.type === "ObjectExpression" ? properties(argument) : null;
          const english = scalar(message ? message.default : argument);
          const id = message?.id ? scalar(message.id) : `_${english}`;
          if (typeof english !== "string")
            fail("Expected a translation string", node);
          return entry.runtimeTranslations?.[locale]?.[id] ?? english;
        }
        if (
          callee.name === "encodeURIComponent" &&
          !binding(callee, callee.name)
        )
          return encodeURIComponent(scalar(node.arguments[0], locale));
      }
      fail(`Unsupported metadata expression: ${node.type}`, node);
    } finally {
      evaluating.delete(node);
    }
  }

  const methods = esquery(ast, 'MethodDefinition[key.name="getInfo"]');
  if (methods.length !== 1) fail("Expected exactly one getInfo() method");
  const body = methods[0].value.body.body;
  if (
    body.some(
      (statement) =>
        statement.type !== "ReturnStatement" &&
        !(
          statement.type === "VariableDeclaration" && statement.kind === "const"
        ),
    )
  )
    fail(
      "getInfo() must return static metadata without control flow",
      methods[0],
    );
  const returns = body.filter(
    (statement) => statement.type === "ReturnStatement",
  );
  if (returns.length !== 1) fail("Expected one getInfo() return", methods[0]);
  const info = properties(returns[0].argument);
  if (scalar(info.id) !== entry.metadata.id)
    fail("getInfo ID does not match source metadata");
  const id = entry.metadata.id;
  const manifest = {
    id,
    name: scalar(info.name) ?? entry.metadata.name,
    category: { styles: {} },
    blocks: Object.create(null),
    translations: Object.create(null),
  };
  function color(node, fallback) {
    const value = scalar(node) ?? fallback;
    if (
      typeof value !== "string" ||
      !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)
    )
      fail("Expected a three- or six-digit hex color", node);
    return value.length === 4
      ? `#${[...value.slice(1)].map((c) => c + c).join("")}`
      : value;
  }
  const primary = color(info.color1, "#0FBD8C");
  const darken = (factor) =>
    `#${primary
      .slice(1)
      .match(/../g)
      .map((part) =>
        Math.round(parseInt(part, 16) * factor)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  manifest.category.styles.scratch3 = {
    primary,
    secondary: color(info.color2, info.color1 ? darken(0.9) : "#0DA57A"),
    tertiary: color(info.color3, info.color1 ? darken(0.8) : "#0B8E69"),
  };
  if (info.blockIconURI) {
    const data = scalar(info.blockIconURI);
    if (typeof data !== "string" || !data.trim())
      fail("Expected block icon URI", info.blockIconURI);
    // Encode every byte with letters to satisfy the icon API without ID collisions.
    const icon = `blockdia${Buffer.from(entry.metadata.id)
      .toString("hex")
      .replace(
        /[0-9a-f]/g,
        (digit) => "ABCDEFGHIJKLMNOP"[parseInt(digit, 16)],
      )}Icon`;
    manifest.category.icon = icon;
    manifest.icons = [
      {
        name: icon,
        scratch3: { width: 40, height: 40, source: { type: "image", data } },
      },
    ];
  }
  const menus = info.menus ? properties(info.menus) : {};
  function input(argument) {
    const values = properties(argument);
    const type = scalar(values.type) ?? "string";
    if (values.menu) {
      const name = scalar(values.menu);
      if (!own(menus, name)) fail(`Unknown menu '${name}'`, values.menu);
      const menu = resolve(menus[name]);
      // Menu items may be a callback. Its values are unnecessary for rendering.
      const accepts =
        menu.type === "ObjectExpression"
          ? scalar(properties(menu).acceptReporters)
          : false;
      if (accepts !== undefined && typeof accepts !== "boolean")
        fail("Expected boolean acceptReporters", menu);
      return accepts ? (type === "number" ? "%n" : "%s") : "%m";
    }
    if (!own(inputTypes, type))
      fail(`Unsupported argument type '${type}'`, values.type);
    return inputTypes[type];
  }
  function spec(text, names, node) {
    if (typeof text !== "string" || !text.trim())
      fail("Expected nonempty block text", node);
    if (/@[A-Za-z0-9_-]+|%[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)?/.test(text))
      fail("Block text contains reserved scratchblocks tokens", node);
    const used = [];
    const result = text.replace(blockInput, (_, name) => {
      if (!names.includes(name) || used.includes(name))
        fail(`Unknown or repeated input '${name}'`, node);
      used.push(name);
      return `%${names.indexOf(name) + 1}`;
    });
    if (used.length !== names.length)
      fail("Translation must contain each input exactly once", node);
    return result;
  }
  function block(node) {
    node = resolve(node);
    if (node?.type === "Literal" && node.value === "---") return;
    const values = properties(node);
    const type = scalar(values.blockType);
    if (type === "button" || type === "label") return;
    if (!own(shapes, type))
      fail(`Unsupported block type '${type}'`, values.blockType);
    const opcode = scalar(values.opcode);
    if (typeof opcode !== "string" || !/^[A-Za-z0-9_-]+$/.test(opcode))
      fail("Invalid opcode", values.opcode);
    if (own(manifest.blocks, opcode))
      fail(`Duplicate opcode '${opcode}'`, node);
    if (values.branchCount && scalar(values.branchCount) !== 1)
      fail("Only single-branch C blocks are supported", values.branchCount);
    const text = scalar(values.text);
    if (typeof text !== "string")
      fail("Expected a single block text string", values.text);
    const names = [...text.matchAll(blockInput)].map((match) => match[1]);
    if (names.length > 9)
      fail("scratchblocks supports at most nine inputs", values.text);
    const args = values.arguments ? properties(values.arguments) : {};
    const terminal = scalar(values.isTerminal) ?? false;
    if (typeof terminal !== "boolean")
      fail("Expected boolean isTerminal", values.isTerminal);
    manifest.blocks[opcode] = {
      spec: spec(text, names, values.text),
      inputs: names.map((name) => {
        if (!own(args, name)) fail(`Missing argument '${name}'`, values.text);
        return input(args[name]);
      }),
      shape:
        terminal && shapes[type] === "stack"
          ? "cap"
          : terminal && shapes[type] === "c-block"
            ? "c-block cap"
            : shapes[type],
      ...(type === "loop" ? { hasLoopArrow: true } : {}),
    };
    for (const locale of Object.keys(entry.runtimeTranslations || {})) {
      if (locale.toLowerCase().replaceAll("_", "-") === "en")
        fail("English belongs in block specs");
      manifest.translations[locale] ??= Object.create(null);
      manifest.translations[locale][opcode] = spec(
        scalar(values.text, locale),
        names,
        values.text,
      );
    }
  }
  function blocks(node) {
    node = resolve(node);
    if (node?.type === "ConditionalExpression") {
      // Document all variants, including hidden blocks, without evaluating runtime state.
      blocks(node.consequent);
      blocks(node.alternate);
    } else if (node?.type === "ArrayExpression") {
      for (const item of node.elements) {
        if (item?.type === "SpreadElement") blocks(item.argument);
        else block(item);
      }
    } else fail("Expected static blocks array", node);
  }
  blocks(info.blocks);
  if (!Object.keys(manifest.blocks).length) fail("No renderable blocks");
  return manifest;
}
