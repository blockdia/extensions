// Exact language matches take priority; regional variants may use a supported base.
// zh-Hans maps to our maintained Simplified Chinese locale. Other zh variants
// only use it when it is the sole maintained Chinese locale.
export function resolveLocale(value, supported) {
  if (typeof value !== "string") return undefined;
  const locale = value.toLowerCase();
  if (supported.includes(locale)) return locale;
  if (locale.startsWith("zh-hans") && supported.includes("zh-cn"))
    return "zh-cn";
  const base = locale.split("-")[0];
  if (supported.includes(base)) return base;
  const variants = supported.filter(
    (candidate) => candidate.split("-")[0] === base,
  );
  if (variants.length === 1) return variants[0];
}

export function chooseLocale(supported, fallback, preference, languages = []) {
  // Only an explicit, still-supported saved choice overrides browser preferences.
  if (supported.includes(preference)) return preference;
  for (const language of languages) {
    const locale = resolveLocale(language, supported);
    if (locale) return locale;
  }
  return fallback;
}
