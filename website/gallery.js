import { chooseLocale } from "./locale.js";

const preferenceKey = "blockdia-gallery-language";
const languageLinks = [...document.querySelectorAll("[data-locale]")];
// Retain queries and anchors on both explicit switches and neutral entry routes.
for (const link of languageLinks) {
  const target = new URL(link.href);
  target.search = location.search;
  target.hash = location.hash;
  link.href = target.href;
  link.addEventListener("click", () => {
    try {
      localStorage.setItem(preferenceKey, link.dataset.locale);
    } catch {
      /* Storage can be disabled. */
    }
  });
}
if (document.body.hasAttribute("data-language-entry")) {
  let preference;
  try {
    preference = localStorage.getItem(preferenceKey);
  } catch {
    /* Use browser preferences. */
  }
  const locale = chooseLocale(
    languageLinks.map((link) => link.dataset.locale),
    document.body.dataset.defaultLocale,
    preference,
    navigator.languages,
  );
  const target = languageLinks.find((link) => link.dataset.locale === locale);
  if (target) location.replace(target.href);
}

const search = document.querySelector("#search");
const cards = [...document.querySelectorAll("[data-search]")];
if (search) {
  const filter = () => {
    const query = search.value
      .trim()
      .toLocaleLowerCase(document.documentElement.lang);
    let count = 0;
    for (const card of cards) {
      card.hidden = !card.dataset.search.includes(query);
      if (!card.hidden) count++;
    }
    const result = document.querySelector("#result-count");
    result.textContent = (
      count === 1 ? result.dataset.one : result.dataset.other
    ).replace("{count}", String(count));
    const empty = document.querySelector("#no-results");
    if (empty) empty.hidden = count !== 0;
  };
  search.addEventListener("input", filter);
}
