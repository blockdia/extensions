import MarkdownIt from "markdown-it";
import { translator, tagIDs } from "./i18n.js";

export const escapeHTML = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
const md = new MarkdownIt({ html: false, linkify: false });
const h = escapeHTML;
const url = (config, file) => new URL(file, config.siteURL).href;
const localizedURL = (config, locale, route = "") =>
  url(config, `${locale}/${route}`);
// Preview hosts serve the same artifact under a different origin. Keep stable
// public URLs in metadata, copy buttons and editor imports only.
const sitePath = (config, file) => new URL(file, config.siteURL).pathname;
const localizedPath = (config, locale, route = "") =>
  sitePath(config, `${locale}/${route}`);
const htmlLang = (locale) => Intl.getCanonicalLocales(locale)[0];
const people = (extension) =>
  [...extension.original, ...extension.by]
    .map((person) => person.name)
    .join(", ");
const icons = {
  external:
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6m0-6L10 14M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/></svg>',
  back: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m10 5-7 7 7 7M3 12h18"/></svg>',
  search:
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>',
  copy: '<svg class="icon icon-copy" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
  done: '<svg class="icon icon-done" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
};

// Copy buttons stay hidden until gallery.js confirms the Clipboard flow can run.
function copyButton(t, value, { label = false } = {}) {
  const text = h(t("copyURL"));
  return `<button type="button" class="copy-button${label ? " has-label" : ""}" data-copy="${h(value)}" data-done="${h(t("copied"))}" data-failed="${h(t("copyFailed"))}"${label ? "" : ` aria-label="${text}" title="${text}"`} hidden>${icons.copy}${icons.done}${label ? `<span class="copy-label" data-default="${text}">${text}</span>` : ""}</button>`;
}

export function editorLink(config, extensionURL) {
  const link = new URL(config.editorURL);
  link.searchParams.set("extension", extensionURL);
  return link.href;
}

function languageLinks(config, dictionaries, locale, route) {
  return config.siteLocales
    .map(
      (target) =>
        `<a href="${h(localizedPath(config, target, route))}" data-locale="${h(target)}" lang="${h(htmlLang(target))}" hreflang="${h(htmlLang(target))}"${target === locale ? ' aria-current="true"' : ""}>${h(dictionaries[target].languageName)}</a>`,
    )
    .join("");
}

function page(
  config,
  dictionaries,
  locale,
  route,
  title,
  body,
  { example, entry = false } = {},
) {
  const t = translator(dictionaries[locale]);
  const alternates = config.siteLocales
    .map(
      (target) =>
        `<link rel="alternate" hreflang="${h(htmlLang(target))}" href="${h(localizedURL(config, target, route))}">`,
    )
    .join("");
  return `<!doctype html>
<html lang="${h(htmlLang(locale))}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)} · ${h(t("siteName"))}</title><meta name="description" content="${h(t("siteDescription"))}">
${entry ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${h(localizedURL(config, locale, route))}">`}${alternates}<link rel="alternate" hreflang="x-default" href="${h(url(config, route))}">
<link rel="icon" href="${h(sitePath(config, "assets/icon.svg"))}" type="image/svg+xml"><link rel="stylesheet" href="${h(sitePath(config, "assets/style.css"))}">
<script src="${h(sitePath(config, "assets/gallery.js"))}" type="module"></script></head><body${entry ? ` data-language-entry data-default-locale="${h(config.defaultLocale)}"` : ""}>
<a class="skip" href="#main">${h(t("skip"))}</a><header class="site-header"><a class="brand" href="${h(localizedPath(config, locale))}"><img src="${h(sitePath(config, "assets/icon.svg"))}" width="32" height="32" alt=""><span>Blockdia <span class="brand-divider">/</span> ${h(t("brand"))}</span></a><div class="header-actions">${entry ? "" : `<nav class="languages" aria-label="${h(t("language"))}">${languageLinks(config, dictionaries, locale, route)}</nav>`}<a class="editor-link" href="${h(config.editorURL)}">${h(t("openEditor"))}${icons.external}</a></div></header>
${example ? `<div class="preview-note">${h(t("preview"))}</div>` : ""}
<main id="main">${body}</main><p class="sr-only" id="announce" role="status"></p><footer><span>${h(t("footer"))}</span><a href="${h(localizedPath(config, locale, "attribution.html"))}">${h(t("attribution"))}</a></footer></body></html>\n`;
}

export function renderGallery(
  config,
  dictionaries,
  locale,
  extensions,
  example,
) {
  const t = translator(dictionaries[locale]);
  const tagCounts = tagIDs
    .map((tag) => ({
      tag,
      count: extensions.filter((extension) => extension.tags.includes(tag))
        .length,
    }))
    .filter(({ count }) => count > 0);
  const chip = (tag, label, count, pressed) =>
    `<button type="button" class="chip" data-tag-filter="${h(tag)}" aria-pressed="${pressed}">${h(label)}<span class="chip-count">${count}</span></button>`;
  const filters = tagCounts.length
    ? `<div class="filters" id="filters" role="group" aria-label="${h(t("filterLabel"))}" hidden>${chip("", t("filterAll"), extensions.length, "true")}${tagCounts.map(({ tag, count }) => chip(tag, t(`tag.${tag}`), count, "false")).join("")}</div>`
    : "";
  const cards = extensions
    .map((extension) => {
      const name = extension.nameTranslations[locale] || extension.name;
      const description =
        extension.descriptionTranslations[locale] || extension.description;
      const tags = extension.tags.map((tag) => t(`tag.${tag}`));
      const englishTags = extension.tags.map(
        (tag) => dictionaries.en[`tag.${tag}`],
      );
      const docsURI = sitePath(config, extension.docsTranslations[locale]);
      return `<article class="card" data-tags="${h(extension.tags.join(" "))}" data-search="${h([name, extension.name, description, extension.description, ...tags, ...englishTags].join(" ").toLocaleLowerCase(locale))}">
<a class="cover-link" href="${h(docsURI)}" tabindex="-1" aria-hidden="true"><img class="cover" src="${h(sitePath(config, extension.image))}" alt="" width="600" height="300" loading="lazy"></a>
<div class="card-body"><ul class="card-tags">${(tags.length ? tags : [t("extension")]).map((tag) => `<li>${h(tag)}</li>`).join("")}</ul><h3><a href="${h(docsURI)}">${h(name)}</a></h3><p class="description">${h(description)}</p><p class="byline">${h(t("authors", { authors: people(extension) }))}</p>
<div class="card-actions"><a class="button" href="${h(editorLink(config, extension.extensionURL))}">${h(t("add"))}${icons.external}</a>${copyButton(t, extension.extensionURL)}<a class="instructions-link" href="${h(docsURI)}">${h(t("instructions"))}</a></div></div></article>`;
    })
    .join("\n");
  return page(
    config,
    dictionaries,
    locale,
    "",
    t("galleryTitle"),
    `<section class="hero"><h1>${h(t("heroTitle"))}</h1><p>${h(t("heroIntro"))}</p><p class="hero-detail">${h(t("heroDetail"))}</p></section>
<section class="collection" aria-label="${h(t("catalog"))}"><div class="toolbar"><div class="toolbar-row"><div class="collection-heading"><h2>${h(t("explore"))}</h2><p id="result-count" role="status" data-one="${h(dictionaries[locale].countOne)}" data-other="${h(dictionaries[locale].countOther)}">${h(t(extensions.length === 1 ? "countOne" : "countOther", { count: extensions.length }))}</p></div><label class="search"><span class="sr-only">${h(t("search"))}</span>${icons.search}<input id="search" type="search" placeholder="${h(t("searchPlaceholder"))}" autocomplete="off" aria-keyshortcuts="/"><kbd aria-hidden="true">/</kbd></label></div>${filters}</div>
${extensions.length ? `<div class="cards">${cards}</div><div class="empty" id="no-results" hidden><p>${h(t("noResults"))}</p><button type="button" class="text-button" id="reset-filters">${h(t("resetFilters"))}</button></div>` : `<div class="empty"><h2>${h(t("emptyTitle"))}</h2><p>${h(t("emptyDescription"))}</p></div>`}</section>`,
    { example },
  );
}

export function renderExtension(
  config,
  dictionaries,
  locale,
  extension,
  markdown,
  docsLocale,
  example,
) {
  const t = translator(dictionaries[locale]);
  const name = extension.nameTranslations[locale] || extension.name;
  const tokens = md.parse(markdown || t("noDocs"), {});
  // The page already has its own title; omit the document's leading H1.
  if (tokens[0]?.type === "heading_open" && tokens[0].tag === "h1") {
    const end = tokens.findIndex((token) => token.type === "heading_close");
    tokens.splice(0, end + 1);
  }
  const bodyHTML = md.renderer.render(tokens, md.options, {});
  const fallback =
    docsLocale && docsLocale !== locale
      ? `<p class="translation-note">${h(t("docsFallback", { language: new Intl.DisplayNames([locale], { type: "language" }).of(htmlLang(docsLocale)) }))}</p>`
      : "";
  return page(
    config,
    dictionaries,
    locale,
    `${extension.slug}.html`,
    name,
    `<div class="doc-heading"><a class="back-link" href="${h(localizedPath(config, locale))}">${icons.back}${h(t("allExtensions"))}</a><h1>${h(name)}</h1><p>${h(extension.descriptionTranslations[locale] || extension.description)}</p><div class="doc-actions"><a class="button" href="${h(editorLink(config, extension.extensionURL))}">${h(t("add"))}${icons.external}</a>${copyButton(t, extension.extensionURL, { label: true })}<a class="source-link" href="${h(sitePath(config, extension.extensionURL))}">${h(t("viewScript"))}</a></div></div>${fallback}<div class="doc-layout"><article class="prose" lang="${h(htmlLang(docsLocale || locale))}">${bodyHTML}</article><aside class="source-note"><section><h2><label for="extension-url">${h(t("extensionURL"))}</label></h2><input id="extension-url" class="url-field" type="text" readonly value="${h(extension.extensionURL)}"><p class="hint">${h(t("extensionURLHint"))}</p></section><dl class="facts"><dt>${h(t("tags"))}</dt><dd><ul class="card-tags">${extension.tags.map((tag) => `<li>${h(t(`tag.${tag}`))}</li>`).join("") || `<li>${h(t("extension"))}</li>`}</ul></dd><dt>${h(t("targets"))}</dt><dd>${h(extension.targets.map((target) => t(`target.${target}`)).join(" · "))}</dd></dl><section><h2>${h(t("licenseInfo"))}</h2><p>${h(t("version", { version: extension.version }))}<br>${h(extension.license)}</p><p>${h(t("authors", { authors: people(extension) }))}</p><div class="source-links"><a href="${h(sitePath(config, `source/${extension.slug}/extension.json`))}">${h(t("sourceRecord"))}</a><a href="${h(localizedPath(config, locale, "attribution.html"))}">${h(t("attribution"))}</a></div></section></aside></div>`,
    { example },
  );
}

export function renderAttribution(
  config,
  dictionaries,
  locale,
  extensions,
  example,
) {
  const t = translator(dictionaries[locale]);
  const entries = extensions
    .map(
      (extension) =>
        `<section><h2>${h(extension.nameTranslations[locale] || extension.name)}</h2><p>${h(extension.license)}<br>${h(t("authors", { authors: people(extension) }))}</p><ul>${extension.licenseFiles.map((file) => `<li><a href="${h(sitePath(config, `source/${extension.slug}/${file}`))}">${h(file)}</a></li>`).join("")}</ul>${extension.origin.type === "upstream" ? `<p>${h(t("upstream"))}: <a href="${h(`${extension.origin.repository}/blob/${extension.origin.revision}/${extension.origin.path}`)}">${h(t("pinnedSource"))}</a></p>` : ""}</section>`,
    )
    .join("");
  return page(
    config,
    dictionaries,
    locale,
    "attribution.html",
    t("attribution"),
    `<article class="prose attribution"><h1>${h(t("attribution"))}</h1><p>${h(t("attributionIntro"))}</p>${entries}<h2>${h(t("toolsTitle"))}</h2><p>${h(t("toolsDescription"))}</p><div class="source-links"><a href="${h(sitePath(config, "LICENSE"))}">${h(t("fullLicense"))}</a><a href="${h(sitePath(config, "UPSTREAM.md"))}">${h(t("reuseNotes"))}</a></div></article>`,
    { example },
  );
}

export function renderLanguageEntry(config, dictionaries, route, example) {
  const locale = config.defaultLocale;
  return page(
    config,
    dictionaries,
    locale,
    route,
    dictionaries[locale].chooseLanguage,
    `<section class="language-entry"><h1>${h(dictionaries[locale].chooseLanguage)}</h1>${config.siteLocales
      .filter((lang) => lang !== locale)
      .map(
        (lang) =>
          `<p lang="${h(htmlLang(lang))}">${h(dictionaries[lang].chooseLanguage)}</p>`,
      )
      .join(
        "",
      )}<nav class="languages" aria-label="${h(dictionaries[locale].language)}">${languageLinks(config, dictionaries, null, route)}</nav></section>`,
    { example, entry: true },
  );
}

export function renderNotFound(config, dictionaries, locale) {
  const t = translator(dictionaries[locale]);
  return page(
    config,
    dictionaries,
    locale,
    "404.html",
    t("notFoundTitle"),
    `<section class="doc-heading"><h1>${h(t("notFoundTitle"))}</h1><p>${h(t("notFoundDescription"))}</p><a href="${h(localizedPath(config, locale))}">${h(t("allExtensions"))}</a></section>`,
  );
}
