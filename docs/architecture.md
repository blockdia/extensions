# 架构与数据流

## 先理解三个角色

- 扩展库仓库：维护源码、收录范围、翻译、说明与来源记录。
- 静态网站：提供目录 JSON、脚本、说明和许可证下载。
- Blockdia 编辑器：读取目录后调用已有的 `extensionManager.loadExtensionURL` 执行扩展。本库不重新实现扩展 VM。

```text
catalog.json + gallery.config.json
              ↓ loadCatalog
白名单里的 packages/<namespace>/<name>/extension.json
              ↓ inspectSource / validateTranslations / validateDependencies / generateScratchblocks
已验证的扩展包（未执行 JS）
              ↓ bundleDependencies / injectTranslations
可直接加载的脚本 + 目录 JSON + 积木渲染 JSON + 文档页面 + 来源和许可
              ↓ exportBuild
dist/ → 静态主机 → 编辑器按 URL 加载
```

## 发布单位：一个扩展包

每个扩展包在一个目录中维护。`catalog.json` 只列 `namespace/name`，是正式构建的唯一入口。`extension.json` 声明需要读取的文件，既不递归复制整个包，也不扫描其他扩展。目录里临时放置草稿不会被发布；正式清单里缺文件则直接失败。

`loadCatalog` 还检查字段拼写、重复 ID、头部/运行时/清单 ID 一致、来源 commit、许可证字段、路径与符号链接。它静态解析源码，不执行扩展。对上游语法不兼容时，显式调整解析器或源码并记录原因，不跳过校验。

`targets` 目前是我们声明的适用目标，写入元数据供后续 GUI 使用，**还不是运行时强制限制**。已有 GUI 不会自动按该字段隐藏积木。

## 翻译

网站由 `loadSiteLocales` 校验独立词典，再由 `buildGallery` 为每个 `siteLocales` 生成静态页面。脚本只构建一次，文档按包清单的语言映射读取；语言策略和维护入口见 [网站多语言](i18n.md)。

英文原文保留在扩展源码里。两个独立 JSON 管理：

- `metadataTranslations`：名称、简介。
- `runtimeTranslations`：积木、菜单和扩展内文案。

`parse-extension-translations` 沿用 TurboWarp 的 ID 规则。显式 ID 原样使用，没有 ID 时为 `_` 加英文原文。`validateTranslations` 要求被提供的语言完整覆盖所有静态提取的 ID，拒绝未知 ID 和 `[ARG]` / `{arg}` 简单占位符变化。方括号参数和 scratchblocks 共用 VM 的匹配规则，包括 `[字符串]` 等非英文参数名。翻译可以调整参数顺序，但要保留每个参数的名称和出现次数。完全不提供某种语言时保留英文回退。

这不是完整 ICU MessageFormat 校验器。需要复数、嵌套插值或动态文案的扩展，必须先扩展解析能力并增加对应测试；不能假定基础占位符检查覆盖所有语法。

## Face Sensing 依赖

当前 VM 提供 `Scratch.external`。为保证离线可用，构建器会将直接调用的 `Scratch.external.importModule` 和 `Scratch.external.blob` 替换为本地数据。使用解构、别名或动态属性访问可能导致依赖漏打包，因此静态检查会拒绝这些写法。具体步骤如下。

1. 从被选中的扩展读取独立 `dependencies.json`。
2. 要求 URL 固定到具体 npm 版本或完整 Git commit。
3. 从 `.cache/dependencies/<sha256>` 读取，或下载缺失内容。
4. 对缓存和下载内容都验证 SHA-256；不自动接受变化后的哈希。
5. 将字节内嵌到 JS，生成 Blob 和动态 import。模块 import 完成后回收对应 Blob URL。

开发与生产使用同一条依赖处理路径。没有自动同步全量锁文件，也没有运行时 CDN 模型下载。此版本用 Base64，结构简单但 Face Sensing 脚本约 9.5 MB（未做 HTTP 压缩）；后续优化见设计文档。

## 输出契约

| 路径                                    | 用途                                                                        |
| --------------------------------------- | --------------------------------------------------------------------------- |
| `generated-metadata/extensions-v0.json` | 沿用 TurboWarp 编辑器目录字段，同时附带版本、哈希、来源、targets 和完整 URL |
| `lab/*.js`                              | 保持兼容的扩展加载路径                                                      |
| `scratchblocks/<slug>.json`             | 可直接注册到 scratchblocks-plus 的积木元数据；包清单可显式关闭              |
| `lab/*.html`、`lab/*/index.html`        | 保留旧地址，作为按偏好选择语言的入口                                        |
| `<locale>/`、`<locale>/lab/*.html`      | 本地化首页、说明、许可和 404 页面                                           |
| `images/`、`assets/`                    | 明确声明的封面与站点资源                                                    |
| `resources/<slug>/`                     | manifest.assets 显式声明的附加文件                                          |
| `source/<slug>/`                        | 包内声明的源码、翻译、清单、文档与许可文件                                  |
| `build-manifest.json`                   | 扩展来源、源码/脚本哈希、其他输出文件大小和哈希（不自我引用）               |

`exportBuild` 只在全部构建成功后替换已知的 `dist/`。它会移除旧构建里的过期文件，但这不是文件系统级原子部署；线上应让托管平台整批切换 artifact，不边写边对外服务。

积木元数据由 `scripts/lib/scratchblocks.js` 静态提取，纳入目录校验。目录条目的 `scratchblocksURL` 指向生成的 JSON；Face Sensing 通过 `scratchblocks: false` 排除。转换边界和使用方式见 [积木元数据](scratchblocks.md)。

## 开发服务

`createGalleryServer` 仅服务内存中的构建产物，不能浏览仓库文件。源码变更使构建缓存失效，下一次请求触发重建；失败返回 503，不悄悄返回旧版。开发响应禁止缓存并允许跨域获取，保证编辑器能读取目录和脚本。
