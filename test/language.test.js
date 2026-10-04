import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import vm from "node:vm";
import { chooseLocale, resolveLocale } from "../website/locale.js";

const supported = ["zh-cn", "en"];
test("entry language selection respects explicit preference and ordered browser languages", () => {
  assert.equal(chooseLocale(supported, "zh-cn", "en", ["zh-CN"]), "en");
  assert.equal(
    chooseLocale(supported, "zh-cn", "removed", ["fr", "en-US", "zh-CN"]),
    "en",
  );
  assert.equal(chooseLocale(supported, "zh-cn", null, ["zh-Hans-CN"]), "zh-cn");
  assert.equal(chooseLocale(supported, "en", null, ["zh-TW"]), "zh-cn");
  assert.equal(chooseLocale(supported, "zh-cn", null, ["ja"]), "zh-cn");
  assert.equal(chooseLocale(supported, "zh-cn", null, []), "zh-cn");
  assert.equal(resolveLocale("zh-TW", ["zh-cn", "zh-tw", "en"]), "zh-tw");
  assert.equal(resolveLocale("zh-HK", ["zh-cn", "zh-tw", "en"]), undefined);
});

const code = (
  await fs.readFile(new URL("../website/gallery.js", import.meta.url), "utf8")
).replace(/^import[^\n]+\n/, "");
function browser({
  entry = false,
  blocked = false,
  preference = "en",
  languages = ["en-US"],
  locale = "en",
  query = "?from=editor",
  blockClipboard = false,
} = {}) {
  const links = supported.map((language) => ({
    href: `https://example.org/gallery/${language}/lab/text.html`,
    dataset: { locale: language },
    addEventListener(_event, callback) {
      this.click = callback;
    },
  }));
  const cards = [
    {
      dataset: {
        search: "面部感知 face sensing 摄像头 camera",
        tags: "camera interaction",
      },
    },
    { dataset: { search: "动态文字 animated text", tags: "text animation" } },
  ];
  const chip = (tag) => ({
    dataset: { tagFilter: tag },
    attributes: { "aria-pressed": tag === "" ? "true" : "false" },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    addEventListener(_event, callback) {
      this.click = callback;
    },
  });
  const chips = ["", "camera", "text"].map(chip);
  const filters = {
    hidden: true,
    removeAttribute(name) {
      if (name === "hidden") this.hidden = false;
    },
  };
  const reset = {
    addEventListener(_event, callback) {
      this.click = callback;
    },
  };
  const copied = [];
  const timers = [];
  const announce = { textContent: "" };
  const label = { textContent: "Copy URL", dataset: { default: "Copy URL" } };
  const copyButton = {
    hidden: true,
    dataset: { copy: "https://example.org/lab/text.js", done: "Copied" },
    querySelector: () => label,
    addEventListener(_event, callback) {
      this.click = callback;
    },
  };
  const keys = [];
  const history = [];
  const result = {
    dataset:
      locale === "en"
        ? { one: "{count} extension", other: "{count} extensions" }
        : { one: "{count} 个扩展", other: "{count} 个扩展" },
  };
  const empty = {};
  const search = {
    value: "",
    focused: false,
    focus() {
      this.focused = true;
    },
    addEventListener(event, callback) {
      this[event] = callback;
    },
  };
  let redirected;
  let saved;
  vm.runInNewContext(
    code,
    {
      URL,
      URLSearchParams,
      chooseLocale,
      history: {
        replaceState: (_state, _title, url) => history.push(url),
      },
      clearTimeout: () => {},
      setTimeout: (callback) => timers.push(callback),
      navigator: {
        languages,
        clipboard: {
          writeText: async (text) => {
            if (blockClipboard) throw new Error("Blocked");
            copied.push(text);
          },
        },
      },
      document: {
        addEventListener: (_event, callback) => keys.push(callback),
        documentElement: { lang: locale },
        body: {
          hasAttribute: () => entry,
          dataset: { defaultLocale: "zh-cn" },
        },
        querySelectorAll: (selector) =>
          ({
            "[data-locale]": links,
            "[data-search]": cards,
            "[data-tag-filter]": chips,
            "[data-copy]": [copyButton],
          })[selector],
        querySelector: (selector) =>
          ({
            "#search": search,
            "#result-count": result,
            "#no-results": empty,
            "#filters": filters,
            "#reset-filters": reset,
            "#announce": announce,
          })[selector],
        createElement: () => ({
          setAttribute() {},
          style: {},
          select() {},
          remove() {},
        }),
      },
      location: {
        pathname: "/gallery/en/",
        search: query,
        hash: "#main",
        replace: (url) => {
          redirected = url;
        },
      },
      localStorage: {
        getItem: () => {
          if (blocked) throw new Error("Blocked");
          return preference;
        },
        setItem: (key, value) => {
          if (blocked) throw new Error("Blocked");
          saved = [key, value];
        },
      },
    },
    { timeout: 1000 },
  );
  return {
    links,
    cards,
    result,
    empty,
    search,
    chips,
    filters,
    reset,
    copyButton,
    label,
    announce,
    copied,
    timers,
    keys,
    history,
    get redirected() {
      return redirected;
    },
    get saved() {
      return saved;
    },
  };
}

test("explicit pages do not redirect; switching retains route, query and anchor", () => {
  const page = browser({ locale: "zh-cn" });
  assert.equal(page.redirected, undefined);
  assert.equal(
    page.links[1].href,
    "https://example.org/gallery/en/lab/text.html?from=editor#main",
  );
  page.links[0].click();
  assert.deepEqual(page.saved, ["blockdia-gallery-language", "zh-cn"]);
});

test("neutral entry redirects safely even when local storage is blocked", () => {
  const page = browser({ entry: true, blocked: true });
  assert.equal(
    page.redirected,
    "https://example.org/gallery/en/lab/text.html?from=editor#main",
  );
  assert.doesNotThrow(() => page.links[0].click());
  const preferred = browser({ entry: true, preference: "zh-cn" });
  assert.match(preferred.redirected, /\/zh-cn\/lab\/text.html/);
});

test("search handles both names, localized counts, reset and empty results", () => {
  for (const locale of ["en", "zh-cn"]) {
    const page = browser({ locale });
    for (const query of ["FACE", "面部感知", "camera", "摄像头"]) {
      page.search.value = query;
      page.search.input();
      assert.equal(
        page.result.textContent,
        locale === "en" ? "1 extension" : "1 个扩展",
      );
      assert.equal(page.cards[0].hidden, false);
      assert.equal(page.cards[1].hidden, true);
    }
    page.search.value = "nomatch";
    page.search.input();
    assert.equal(page.empty.hidden, false);
    assert.equal(
      page.result.textContent,
      locale === "en" ? "0 extensions" : "0 个扩展",
    );
    page.search.value = "  ";
    page.search.input();
    assert.equal(page.empty.hidden, true);
    assert.equal(
      page.result.textContent,
      locale === "en" ? "2 extensions" : "2 个扩展",
    );
  }
});

test("tag filters combine with search, reveal themselves and keep the address shareable", () => {
  const page = browser();
  assert.equal(page.filters.hidden, false);
  page.chips[1].click();
  assert.equal(page.cards[0].hidden, false);
  assert.equal(page.cards[1].hidden, true);
  assert.equal(page.chips[1].attributes["aria-pressed"], "true");
  assert.equal(page.chips[0].attributes["aria-pressed"], "false");
  assert.equal(page.result.textContent, "1 extension");
  assert.equal(page.history.at(-1), "/gallery/en/?from=editor&tag=camera#main");
  assert.match(page.links[0].href, /\?from=editor&tag=camera#main$/);
  page.search.value = "text";
  page.search.input();
  assert.equal(page.empty.hidden, false);
  assert.equal(
    page.history.at(-1),
    "/gallery/en/?from=editor&q=text&tag=camera#main",
  );
  page.reset.click();
  assert.equal(page.search.value, "");
  assert.equal(page.search.focused, true);
  assert.equal(page.empty.hidden, true);
  assert.equal(page.result.textContent, "2 extensions");
  assert.equal(page.history.at(-1), "/gallery/en/?from=editor#main");
});

test("search and category are restored from the address; unknown categories are ignored", () => {
  const page = browser({ query: "?q=camera&tag=camera" });
  assert.equal(page.search.value, "camera");
  assert.equal(page.cards[0].hidden, false);
  assert.equal(page.cards[1].hidden, true);
  assert.equal(page.chips[1].attributes["aria-pressed"], "true");
  const unknown = browser({ query: "?tag=missing" });
  assert.equal(unknown.cards[1].hidden, false);
  assert.equal(unknown.chips[0].attributes["aria-pressed"], "true");
});

test("slash focuses search outside text fields and Escape clears it", () => {
  const page = browser();
  let prevented = false;
  page.keys[0]({
    key: "/",
    target: { tagName: "BODY" },
    preventDefault: () => (prevented = true),
  });
  assert.equal(prevented, true);
  assert.equal(page.search.focused, true);
  page.search.focused = false;
  page.keys[0]({
    key: "/",
    target: { tagName: "INPUT" },
    preventDefault: () => assert.fail(),
  });
  page.keys[0]({
    key: "/",
    metaKey: true,
    target: {},
    preventDefault: () => assert.fail(),
  });
  assert.equal(page.search.focused, false);
  page.search.value = "face";
  page.search.keydown({ key: "Escape" });
  assert.equal(page.search.value, "");
});

test("copy buttons appear with scripting, report success, and recover", async () => {
  const page = browser();
  assert.equal(page.copyButton.hidden, false);
  await page.copyButton.click();
  assert.deepEqual(page.copied, ["https://example.org/lab/text.js"]);
  assert.equal(page.copyButton.dataset.state, "done");
  assert.equal(page.label.textContent, "Copied");
  assert.equal(page.announce.textContent, "Copied");
  page.timers[0]();
  assert.equal(page.copyButton.dataset.state, undefined);
  assert.equal(page.label.textContent, "Copy URL");
});
