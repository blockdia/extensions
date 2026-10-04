import MarkdownIt from "markdown-it";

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

export function editorLink(config, extensionURL) {
  const link = new URL(config.editorURL);
  link.searchParams.set("extension", extensionURL);
  return link.href;
}

function page(config, title, body, example) {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)} · ${h(config.name)}</title><meta name="description" content="发现适用于 Blockdia 的精选扩展，拓展你的创作方式。">
<link rel="icon" href="${h(url(config, "assets/icon.svg"))}" type="image/svg+xml"><link rel="stylesheet" href="${h(url(config, "assets/style.css"))}">
<script src="${h(url(config, "assets/gallery.js"))}" defer></script></head><body>
<a class="skip" href="#main">跳到内容</a><header class="site-header"><a class="brand" href="${h(config.siteURL)}"><img src="${h(url(config, "assets/icon.svg"))}" width="32" height="32" alt=""><span>Blockdia <span class="brand-divider">/</span> 扩展库</span></a><a class="editor-link" href="${h(config.editorURL)}">打开编辑器 <span aria-hidden="true">↗</span></a></header>
${example ? '<div class="preview-note">开发模板预览 · 不会进入正式构建</div>' : ""}
<main id="main">${body}</main><footer><span>为每一种创作，带来更多可能。</span><span>Blockdia · <a href="${h(url(config, "attribution.html"))}">来源与许可</a></span></footer></body></html>\n`;
}

export function renderGallery(config, extensions, example) {
  const cards = extensions
    .map((extension) => {
      const translated = extension.nameTranslations[config.displayLocale];
      const name = translated || extension.name;
      const description =
        extension.descriptionTranslations[config.displayLocale] ||
        extension.description;
      return `<article class="card" data-search="${h([name, extension.name, description, extension.description, ...extension.tags].join(" ").toLocaleLowerCase())}">
<a class="cover-link" href="${h(extension.docsURI)}" tabindex="-1" aria-hidden="true"><img class="cover" src="${h(url(config, extension.image))}" alt="" width="600" height="300" loading="lazy"></a>
<div class="card-body"><div class="card-eyebrow">${h(extension.tags.join(" · ") || "扩展")}</div><h2><a href="${h(extension.docsURI)}">${h(name)}</a></h2><p class="description">${h(description)}</p><p class="byline">${h([...extension.original, ...extension.by].map((person) => person.name).join(" · "))}</p>
<div class="card-actions"><a class="button" href="${h(editorLink(config, extension.extensionURL))}">添加到编辑器 <span aria-hidden="true">↗</span></a><a href="${h(extension.docsURI)}">使用说明</a></div></div></article>`;
    })
    .join("\n");
  return page(
    config,
    "发现更多创作方式",
    `<section class="hero"><div class="eyebrow">BLOCKDIA EXTENSIONS</div><h1>让想法，多一种表达。</h1><p>为文字赋予动感，让镜头参与创作。<br>发现适合你的扩展，从一个新积木开始。</p></section>
<section class="collection" aria-label="扩展目录"><div class="collection-header"><div><h2>探索扩展</h2><p id="result-count" role="status">${extensions.length} 个扩展</p></div><label class="search"><span class="sr-only">搜索扩展</span><input id="search" type="search" placeholder="搜索名称或功能…" autocomplete="off"></label></div>
${extensions.length ? `<div class="cards">${cards}</div><p class="empty" id="no-results" hidden>没有找到匹配的扩展，试试其他关键词。</p>` : '<div class="empty"><h2>扩展正在准备中</h2><p>新的创作工具将从这里开始。</p></div>'}</section>`,
    example,
  );
}

export function renderExtension(config, extension, markdown, example) {
  const name =
    extension.nameTranslations[config.displayLocale] || extension.name;
  const tokens = md.parse(markdown || "暂无详细说明。", {});
  // The page already has its own title; omit the package README's leading H1.
  if (tokens[0]?.type === "heading_open" && tokens[0].tag === "h1") {
    const end = tokens.findIndex((token) => token.type === "heading_close");
    tokens.splice(0, end + 1);
  }
  const bodyHTML = md.renderer.render(tokens, md.options, {});
  return page(
    config,
    name,
    `<div class="doc-heading"><a href="${h(config.siteURL)}">← 所有扩展</a><h1>${h(name)}</h1><p>${h(extension.descriptionTranslations[config.displayLocale] || extension.description)}</p><a class="button" href="${h(editorLink(config, extension.extensionURL))}">添加到编辑器 ↗</a> <a class="source-link" href="${h(extension.extensionURL)}">查看扩展脚本</a></div><article class="prose">${bodyHTML}</article><aside class="source-note">版本 ${h(extension.version)} · ${h(extension.license)}<br>作者：${h([...extension.original, ...extension.by].map((person) => person.name).join(" · "))}<br><a href="${h(url(config, `source/${extension.slug}/extension.json`))}">来源记录</a> · <a href="${h(url(config, "attribution.html"))}">许可信息</a></aside>`,
    example,
  );
}

export function renderAttribution(config, extensions, example) {
  const entries = extensions
    .map(
      (extension) =>
        `<section><h2>${h(extension.nameTranslations[config.displayLocale] || extension.name)}</h2><p>${h(extension.license)} · ${h([...extension.original, ...extension.by].map((person) => person.name).join(" · "))}</p><ul>${extension.licenseFiles.map((file) => `<li><a href="${h(url(config, `source/${extension.slug}/${file}`))}">${h(file)}</a></li>`).join("")}</ul>${extension.origin.type === "upstream" ? `<p>上游：<a href="${h(`${extension.origin.repository}/blob/${extension.origin.revision}/${extension.origin.path}`)}">固定版本源码</a></p>` : ""}</section>`,
    )
    .join("");
  return page(
    config,
    "来源与许可",
    `<article class="prose attribution"><h1>来源与许可</h1><p>本站由 Blockdia 维护。扩展的原作者、许可证和来源独立保留；兼容 Scratch Lab 实验不代表本站由 Scratch 团队发布。</p>${entries}<h2>网站与构建工具</h2><p>Blockdia 原创网站与构建代码采用 GPL-3.0-only。构建时复用了 TurboWarp 的三个静态解析工具。</p><p><a href="${h(url(config, "LICENSE"))}">GPLv3 全文</a> · <a href="${h(url(config, "UPSTREAM.md"))}">复用与修改说明</a></p></article>`,
    example,
  );
}
