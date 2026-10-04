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

const syncLanguageLinks = (query) => {
  for (const link of languageLinks) {
    const target = new URL(link.href);
    target.search = query;
    link.href = target.href;
  }
};

const search = document.querySelector("#search");
const cards = [...document.querySelectorAll("[data-search]")];
const chips = [...document.querySelectorAll("[data-tag-filter]")];
if (search) {
  const params = new URLSearchParams(location.search);
  const known = chips.map((chip) => chip.dataset.tagFilter);
  let tag = known.includes(params.get("tag")) ? params.get("tag") : "";
  search.value = params.get("q") || "";
  document.querySelector("#filters")?.removeAttribute("hidden");

  const filter = () => {
    const query = search.value
      .trim()
      .toLocaleLowerCase(document.documentElement.lang);
    let count = 0;
    for (const card of cards) {
      card.hidden =
        !card.dataset.search.includes(query) ||
        (tag !== "" && !card.dataset.tags.split(" ").includes(tag));
      if (!card.hidden) count++;
    }
    for (const chip of chips)
      chip.setAttribute("aria-pressed", String(chip.dataset.tagFilter === tag));
    const result = document.querySelector("#result-count");
    result.textContent = (
      count === 1 ? result.dataset.one : result.dataset.other
    ).replace("{count}", String(count));
    const empty = document.querySelector("#no-results");
    if (empty) empty.hidden = count !== 0;
  };
  // Keep the address shareable and carry the filter across language switches.
  const remember = () => {
    const next = new URLSearchParams(location.search);
    const text = search.value.trim();
    if (text) next.set("q", text);
    else next.delete("q");
    if (tag) next.set("tag", tag);
    else next.delete("tag");
    const query = next.size ? `?${next}` : "";
    try {
      history.replaceState(
        null,
        "",
        `${location.pathname}${query}${location.hash}`,
      );
    } catch {
      /* Sandboxed frames may forbid history updates. */
    }
    syncLanguageLinks(query);
  };
  const update = () => {
    filter();
    remember();
  };
  search.addEventListener("input", update);
  search.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && search.value) {
      search.value = "";
      update();
    }
  });
  for (const chip of chips)
    chip.addEventListener("click", () => {
      tag = chip.dataset.tagFilter;
      update();
    });
  document.querySelector("#reset-filters")?.addEventListener("click", () => {
    search.value = "";
    tag = "";
    update();
    search.focus();
  });
  // "/" focuses search unless the reader is already typing somewhere.
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing =
      target?.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName);
    if (
      event.key !== "/" ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      typing
    )
      return;
    event.preventDefault();
    search.focus();
  });
  filter();
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* Fall back for insecure contexts and restrictive embeds. */
  }
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
  }
}
for (const button of document.querySelectorAll("[data-copy]")) {
  button.hidden = false;
  let timer;
  button.addEventListener("click", async () => {
    const ok = await copyText(button.dataset.copy);
    const message = ok ? button.dataset.done : button.dataset.failed;
    const label = button.querySelector(".copy-label");
    button.dataset.state = ok ? "done" : "failed";
    if (label) label.textContent = message;
    const announce = document.querySelector("#announce");
    if (announce) announce.textContent = message;
    clearTimeout(timer);
    timer = setTimeout(() => {
      delete button.dataset.state;
      if (label) label.textContent = label.dataset.default;
      if (announce) announce.textContent = "";
    }, 2000);
  });
}
