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
} = {}) {
  const links = supported.map((language) => ({
    href: `https://example.org/gallery/${language}/lab/text.html`,
    dataset: { locale: language },
    addEventListener(_event, callback) {
      this.click = callback;
    },
  }));
  const cards = [
    { dataset: { search: "面部感知 face sensing 摄像头 camera" } },
    { dataset: { search: "动态文字 animated text" } },
  ];
  const result = {
    dataset:
      locale === "en"
        ? { one: "{count} extension", other: "{count} extensions" }
        : { one: "{count} 个扩展", other: "{count} 个扩展" },
  };
  const empty = {};
  const search = {
    value: "",
    addEventListener(_event, callback) {
      this.input = callback;
    },
  };
  let redirected;
  let saved;
  vm.runInNewContext(
    code,
    {
      URL,
      chooseLocale,
      document: {
        documentElement: { lang: locale },
        body: {
          hasAttribute: () => entry,
          dataset: { defaultLocale: "zh-cn" },
        },
        querySelectorAll: (selector) =>
          selector === "[data-locale]" ? links : cards,
        querySelector: (selector) =>
          ({
            "#search": search,
            "#result-count": result,
            "#no-results": empty,
          })[selector],
      },
      location: {
        search: "?from=editor",
        hash: "#main",
        replace: (url) => {
          redirected = url;
        },
      },
      navigator: { languages },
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
