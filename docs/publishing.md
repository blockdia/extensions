# 发布与编辑器接入

## 配置与构建

`gallery.config.json` 是唯一站点配置入口：

- `siteURL`：部署根地址，必须以 `/` 结尾，可包含子路径。
- `editorURL`：添加扩展时打开的编辑器入口。
- `siteLocales`：发布的网站语言；各语言独立生成静态页面。
- `defaultLocale`：无可用语言偏好时的默认网站语言。
- `extensionLocales`：允许维护的扩展语言，与网站语言独立。

网站提供 `/zh-cn/` 和 `/en/`，旧文档地址继续作为中立入口。详见 [网站多语言](i18n.md)。根 `404.html` 使用默认语言，开发服务器可按语言前缀返回本地化 404；普通静态主机是否支持按目录使用不同 404 页面，取决于托管配置。

修改配置后运行 `npm run check`。发布目录为整个 `dist/`，包含 `_headers` 和保留的静态主机兼容标记 `.nojekyll`。不要发布仓库根目录、node_modules、原始 packages 或依赖缓存。

构建会把 `website/_headers` 复制到 `dist/_headers`，并将它的哈希记录在 `build-manifest.json`。Cloudflare Pages 会将其中的规则应用于静态响应：

- `Access-Control-Allow-Origin: *`：允许编辑器、文档和论坛跨域读取公开脚本、目录、图片及 scratchblocks JSON，不用于带凭据的请求。
- `Cache-Control: public, max-age=0, must-revalidate`：允许存储响应，但复用前必须重新验证，避免稳定 URL 长期使用旧脚本或旧目录。
- `X-Content-Type-Options: nosniff` 与 `Referrer-Policy: no-referrer`：与开发服务器保持相同的基础响应策略。

开发服务器仍使用 `no-store`；它不解析 Cloudflare 的 `_headers`。其他静态主机需要配置等效响应头。部署后必须检查 JS/JSON/SVG 的 Content-Type，并从编辑器域名验证获取目录、加载 JS 与图片。

保持 `lab/text.js`、`lab/face-sensing.js` 和 `lab/video-sprites.js` 路径稳定。扩展更新会影响所有引用这些 URL 的旧项目；本地 manifest.version 目前用于记录，不是项目版本锁定。

## Cloudflare Pages

使用 Cloudflare Pages 的 Git 集成连接 GitHub，由 Cloudflare 在构建检查通过后自动发布。仓库只保留 `.github/workflows/check.yml`，在 push/PR 时运行完整检查；不再提供 GitHub Pages 发布工作流，也不需要为 GitHub 配置 Cloudflare 部署 Token。

首次设置：

1. 将完整仓库推送至 GitHub，在 Cloudflare 的 Workers & Pages 中创建 **Pages** 项目并连接该仓库。
2. 选择用于正式发布的生产分支，按下表填写构建配置。
3. 在生产和预览环境均设置下表中的环境变量，然后部署。
4. 在 Pages 项目的自定义域名设置中添加 `extensions.blockdia.com`，按界面指引配置 DNS。
5. 完成下文的线上验证后，再单独处理 GUI 目录接入。

| 配置项                             | 值                                         |
| ---------------------------------- | ------------------------------------------ |
| Framework preset                   | None                                       |
| Root directory                     | 仓库根目录（留空）                         |
| Build command                      | `npm ci --ignore-scripts && npm run check` |
| Build output directory             | `dist`                                     |
| 环境变量 `NODE_VERSION`            | `24`（仓库 `.nvmrc` 也指定 24）            |
| 环境变量 `SKIP_DEPENDENCY_INSTALL` | `1`                                        |

跳过 Cloudflare 自动安装后，由 `npm ci` 按锁文件安装依赖。`npm run check` 包含格式检查、清单验证、测试和正式构建；任一步骤失败都不会发布。Cloudflare 不等待另一个 GitHub Check，因此这里必须运行完整检查，不能仅填写 `npm run build`。

首次或无依赖缓存的构建会从锁定地址下载 Face Sensing 的八个依赖并校验 SHA-256。Cloudflare 构建环境需要能够访问这些地址；不要使用 `--offline`。模型最终内嵌到扩展脚本中，运行时不依赖这些 CDN。

`siteURL` 必须与正式地址一致，目前是 `https://extensions.blockdia.com/`。预览站的样式、脚本、图片、语言切换和说明页都使用当前域名，并保留 `siteURL` 的部署子路径。目录里的绝对 URL、复制地址和“添加到编辑器”仍使用正式地址。测试预览版扩展时，可在详情页复制“查看扩展脚本”的链接，在编辑器中手动加载。要让全部生成链接指向独立预览站，可在预览分支修改 `gallery.config.json`，不要合并该临时地址到生产分支。

不要同时启用另一套 Actions 自动上传，以免同一提交重复发布。将来需要人工审批或复用构建 artifact 时，可以关闭 Pages 的自动构建，再用 Actions 和 Wrangler 上传；当前不需要这套流程。

参考 Cloudflare 官方文档：[Git 集成](https://developers.cloudflare.com/pages/configuration/git-integration/)、[构建环境](https://developers.cloudflare.com/pages/configuration/build-image/)、[静态响应头](https://developers.cloudflare.com/pages/configuration/headers/)。

仓库配置不会自动创建云端项目、设置 DNS 或触发部署。应公开完整维护仓库作为 GPL 代码的对应源码来源，并在发布说明中给出地址。

## 接入现有 GUI

现有 GUI 的 `src/containers/extension-library.jsx` 还在读取 TurboWarp 的目录，并硬编码脚本、图标、文档和示例的上游地址。接入时应一起调整这些地址，避免“列表是自己的，加载的仍是上游”的混合状态。

本库沿用 `generated-metadata/extensions-v0.json` 的基本字段。建议 GUI 使用一个配置化的 gallery base URL，并优先读取元数据中的 `extensionURL`，文档优先读取当前语言的 `docsTranslations`，没有时使用 `docsURI`；旧字段可以作为兼容回退。封面路径在 `image` 字段中，相对于扩展站点根路径。

特别注意：

1. 现有 GUI 已默认信任 `https://extensions.blockdia.com/` 和 `http://localhost:8000/`，该域名只能托管已审核代码。
2. 内置 Face Sensing 卡片已经指向 Blockdia；动态列表过滤了重复 `faceSensing` 条目。本库保留其 ID 和路径，避免重复卡片。
3. VM 的 `tw-default-extension-urls.js` 仍有指向 TurboWarp 的回退地址；那是无 URL 项目的兼容机制，应另行测试后决定是否迁移。
4. 保存过的项目仍保留原扩展 URL。更换目录不会自动迁移这些项目，也不应静默把它们指向行为不同的实现。
5. `targets`、版本和哈希只是元数据，当前 GUI 不会自动按它们执行权限控制或校验。

本次没有修改 GUI/VM 默认地址，避免正式站点尚未上线时破坏现有扩展入口。可先用本地扩展 URL 或开发网站的“添加到编辑器”验证。

## 发布后与回滚

发布后检查三个脚本地址、目录 JSON、图片、详情页与许可文件；再从编辑器加载、保存并重新打开测试项目。确认托管平台的 HTTP 压缩生效，特别是 Face Sensing。

可以先检查正式站的响应头：

```sh
curl -I -H 'Origin: https://editor.blockdia.com' https://extensions.blockdia.com/lab/text.js
curl -I -H 'Origin: https://editor.blockdia.com' https://extensions.blockdia.com/generated-metadata/extensions-v0.json
```

两者应返回 200、对应的 JavaScript/JSON Content-Type，以及上面配置的 CORS 和缓存头。命令行检查不能替代浏览器中的跨域加载验证。若域名已有 Cache Rules 或 Browser Cache TTL 覆盖，应调整为尊重源站响应头，避免覆盖本项目的重新验证策略。

每次保留完整构建 artifact 和 `build-manifest.json`，发生问题时回滚整批产物。不要只回滚列表或某一份 JS，造成源码、翻译和依赖版本混用。

当前脚本 URL 可变，已统一使用可重新验证的缓存策略，不要为这些稳定 URL 设置永久 immutable。不可变历史版本发布尚未实现。
