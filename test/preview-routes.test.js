import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import config from "../gallery.config.json" with { type: "json" };
import { loadSiteLocales } from "../scripts/lib/i18n.js";
import {
  renderAttribution,
  renderExtension,
  renderGallery,
  renderLanguageEntry,
  renderNotFound,
} from "../scripts/lib/render.js";

const dictionaries = await loadSiteLocales(
  fileURLToPath(new URL("../", import.meta.url)),
  config,
);

for (const base of ["/", "/gallery/"]) {
  test(`preview navigation and assets stay on the serving origin at ${base}`, () => {
    const siteURL = `https://production.example${base}`;
    const preview = `https://preview.example${base}`;
    const site = { ...config, siteURL };
    const extension = {
      slug: "test/example",
      extensionURL: siteURL + "test/example.js",
      image: "images/test/example.svg",
      docsTranslations: { en: siteURL + "en/test/example.html" },
      name: "Example",
      description: "Example",
      nameTranslations: {},
      descriptionTranslations: {},
      tags: [],
      original: [],
      by: [],
      targets: ["sprite"],
      origin: { type: "local" },
      license: "MIT",
      licenseFiles: ["LICENSE"],
      version: "1.0.0",
    };
    const home = renderGallery(site, dictionaries, "en", [extension]);
    const details = renderExtension(site, dictionaries, "en", extension);
    const entry = renderLanguageEntry(site, dictionaries, "test/example.html");
    const pages = [
      entry,
      renderLanguageEntry(site, dictionaries, ""),
      home,
      details,
      renderAttribution(site, dictionaries, "en", [extension]),
      renderNotFound(site, dictionaries, "en"),
    ];
    for (const page of pages) {
      assert.ok(page.includes(`src="${base}assets/gallery.js"`));
      assert.ok(page.includes(`href="${base}assets/style.css"`));
      for (const [, path] of page.matchAll(
        /<(?:a|script|img) [^>]*?(?:src|href)="([^"]+)"/g,
      )) {
        if (path.startsWith(config.editorURL)) continue;
        const target = new URL(path, preview + "nested/example/");
        assert.ok(target.href.startsWith(preview), target.href);
      }
    }
    assert.ok(
      entry.includes(`href="${base}en/test/example.html" data-locale="en"`),
    );
    assert.ok(home.includes(`href="${base}en/test/example.html"`));
    assert.ok(home.includes(`src="${base}images/test/example.svg"`));
    assert.ok(details.includes(`href="${base}test/example.js"`));
    assert.ok(
      details.includes(`rel="canonical" href="${siteURL}en/test/example.html"`),
    );
    assert.ok(
      details.includes(
        `hreflang="x-default" href="${siteURL}test/example.html"`,
      ),
    );
    for (const page of [home, details]) {
      assert.ok(page.includes(`data-copy="${extension.extensionURL}"`));
      assert.ok(
        page.includes(
          `extension=${encodeURIComponent(extension.extensionURL)}`,
        ),
      );
    }
  });
}
