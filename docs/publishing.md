# 发布与编辑器接入

## 配置与构建

`gallery.config.json` 是唯一站点配置入口：

- `siteURL`：部署根地址，必须以 `/` 结尾，可包含子路径。
- `editorURL`：添加扩展时打开的编辑器入口。
- `siteLocales`：发布的网站语言；各语言独立生成静态页面。
- `defaultLocale`：无可用语言偏好时的默认网站语言。
- `extensionLocales`：允许维护的扩展语言，与网站语言独立。

网站提供 `/zh-cn/` 和 `/en/`，旧文档地址继续作为中立入口。详见 [网站多语言](i18n.md)。根 `404.html` 使用默认语言，开发服务器可按语言前缀返回本地化 404；普通静态主机是否支持按目录使用不同 404 页面，取决于托管配置。

修改配置后运行 `npm run check`。发布目录为整个 `dist/`，包含 `.nojekyll`。不要发布仓库根目录、node_modules、原始 packages 或依赖缓存。

静态主机需要正确返回 JS/JSON/SVG 的 Content-Type，并为目录 JSON 和跨域可用资源配置 CORS。开发服务器已经提供这些头，但开发头不会自动变成线上配置。部署后必须从编辑器域名验证获取目录、加载 JS 与图片。

保持 `lab/text.js`、`lab/face-sensing.js` 和 `lab/video-sprites.js` 路径稳定。扩展更新会影响所有引用这些 URL 的旧项目；本地 manifest.version 目前用于记录，不是项目版本锁定。

## GitHub Pages

仓库提供两个工作流：

- `check.yml`：push/PR 时安装锁定依赖并运行完整检查。
- `deploy-pages.yml`：仅手动触发，检查通过后发布完整 artifact。

部署前在仓库 Settings → Pages 选择 GitHub Actions，并配置对应域名。`siteURL` 要与实际部署地址一致。自定义域名在 Pages 设置中维护，本仓库不携带上游 CNAME。

本次实现没有创建 GitHub 仓库、配置 DNS 或触发部署。当前本地仓库未配置 remote；远端位置确定后，应公开完整维护仓库作为 GPL 代码的对应源码来源，并在发布说明中给出地址。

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

发布后检查三个脚本地址、目录 JSON、图片、详情页与许可文件；再从编辑器加载、保存并重新打开测试项目。启用托管平台的 HTTP 压缩，特别是 Face Sensing。

每次保留完整构建 artifact 和 `build-manifest.json`，发生问题时回滚整批产物。不要只回滚列表或某一份 JS，造成源码、翻译和依赖版本混用。

当前脚本 URL 可变，建议使用可重新验证的缓存策略或较短缓存，不要为这些稳定 URL 设置永久 immutable。不可变历史版本发布尚未实现。
