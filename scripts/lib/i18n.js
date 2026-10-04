import { readJSON, keys, nonempty, stringList } from "./files.js";

// These keys are the website's contract, independent of extension translations.
const messages = {
  languageName: "",
  siteName: "",
  siteDescription: "",
  brand: "",
  skip: "",
  openEditor: "",
  language: "",
  preview: "",
  footer: "",
  attribution: "",
  galleryTitle: "",
  heroTitle: "",
  heroIntro: "",
  heroDetail: "",
  catalog: "",
  explore: "",
  search: "",
  searchPlaceholder: "",
  countOne: "{count}",
  countOther: "{count}",
  noResults: "",
  emptyTitle: "",
  emptyDescription: "",
  extension: "",
  add: "",
  instructions: "",
  allExtensions: "",
  viewScript: "",
  noDocs: "",
  docsFallback: "{language}",
  version: "{version}",
  authors: "{authors}",
  sourceRecord: "",
  licenseInfo: "",
  attributionIntro: "",
  upstream: "",
  pinnedSource: "",
  toolsTitle: "",
  toolsDescription: "",
  fullLicense: "",
  reuseNotes: "",
  chooseLanguage: "",
  notFoundTitle: "",
  notFoundDescription: "",
  filterLabel: "",
  filterAll: "",
  resetFilters: "",
  copyURL: "",
  copied: "",
  copyFailed: "",
  extensionURL: "",
  extensionURLHint: "",
  tags: "",
  targets: "",
  "target.sprite": "",
  "target.stage": "",
  "target.container": "",
  "target.component": "",
  "tag.text": "",
  "tag.animation": "",
  "tag.camera": "",
  "tag.interaction": "",
  "tag.appearance": "",
};
export const tagIDs = Object.keys(messages)
  .filter((key) => key.startsWith("tag."))
  .map((key) => key.slice(4));
const placeholders = (text) =>
  (text.match(/\{[a-z]+\}/g) || []).sort().join(",");

export async function loadSiteLocales(root, config) {
  for (const key of ["siteLocales", "extensionLocales"]) {
    stringList(config[key], `config.${key}`);
    if (
      !config[key].includes("en") ||
      config[key].some((locale) => !/^[a-z]{2,3}(-[a-z0-9]+)*$/.test(locale))
    )
      throw new Error(
        `config.${key}: must include en and use lowercase language codes`,
      );
    // Reject syntactically plausible but invalid BCP 47 tags early.
    for (const locale of config[key]) Intl.getCanonicalLocales(locale);
  }
  if (!config.siteLocales.includes(config.defaultLocale))
    throw new Error("config.defaultLocale must be in siteLocales");
  const dictionaries = {};
  for (const locale of config.siteLocales) {
    const label = `website/locales/${locale}.json`;
    const dictionary = await readJSON(root, label);
    keys(dictionary, Object.keys(messages), label);
    for (const [key, expected] of Object.entries(messages)) {
      nonempty(dictionary[key], `${label}.${key}`);
      if (placeholders(dictionary[key]) !== placeholders(expected))
        throw new Error(`${label}.${key}: mismatched placeholders`);
    }
    dictionaries[locale] = dictionary;
  }
  return dictionaries;
}

export function translator(dictionary) {
  return (key, values = {}) => {
    if (!Object.hasOwn(dictionary, key))
      throw new Error(`Unknown site message: ${key}`);
    return dictionary[key].replace(/\{([a-z]+)\}/g, (_match, name) => {
      if (!Object.hasOwn(values, name))
        throw new Error(`Missing value for ${key}.${name}`);
      return String(values[name]);
    });
  };
}

export function documentationLocale(docs, locale, defaultLocale) {
  return [locale, "en", defaultLocale, ...Object.keys(docs).sort()].find(
    (candidate) => Object.hasOwn(docs, candidate),
  );
}
