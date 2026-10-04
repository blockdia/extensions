# 上游复用与原创边界

本仓库由 Blockdia 维护，采用“少量固定版本引入 + 独立构建”的方式。不是对 TurboWarp 全量扩展库的自动镜像，也不是 Scratch 官方扩展库。

## 直接复用的代码

上游仓库：https://github.com/TurboWarp/extensions

固定基线：`fe82589bc3da47207ec6085f984145edae928820`。

| 本地路径                                           | 上游路径                                      | 修改     | 许可             |
| -------------------------------------------------- | --------------------------------------------- | -------- | ---------------- |
| `vendor/turbowarp/parse-extension-metadata.js`     | `development/parse-extension-metadata.js`     | 原样复制 | GPL-3.0-only     |
| `vendor/turbowarp/parse-extension-translations.js` | `development/parse-extension-translations.js` | 原样复制 | GPL-3.0-only     |
| `vendor/turbowarp/evaluate-ast.js`                 | `development/evaluate-ast.js`                 | 原样复制 | GPL-3.0-only     |
| `packages/lab/text/extension.js`                   | `extensions/lab/text.js`                      | 原样复制 | MIT AND LGPL-3.0 |
| `packages/lab/face-sensing/extension.js`           | `extensions/lab/face-sensing.js`              | 原样复制 | MPL-2.0          |
| `packages/lab/video-sprites/extension.js`          | `extensions/lab/video-sprites.js`             | 原样复制 | MPL-2.0          |
| `packages/lab/text/cover.svg`                      | `images/lab/text.svg`                         | 原样复制 | GPLv3            |
| `packages/lab/face-sensing/cover.svg`              | `images/lab/face-sensing.svg`                 | 原样复制 | GPLv3            |

版权和作者归属依上游 README、源码头部、图片归属表及每个扩展的 NOTICE.md 保留。构建产物会提供扩展源码、来源记录和许可证下载。

Face Sensing 的 `dependencies.json` 仅选择上游锁文件中该扩展使用的八个资源，保留原 URL、版本和 SHA-256。依赖并非 Blockdia 原创，详见该扩展 NOTICE.md。

## Blockdia 自己的实现

- `scripts/lib/catalog.js`：清单白名单、包内显式文件声明、路径/符号链接检查、重复 ID 和来源检查。
- `scripts/lib/source.js`：在复用解析器外增加 ID 一致性、翻译完整性、占位符一致性、冲突 ID 和内联翻译限制。
- `scripts/lib/dependencies.js`：每扩展锁文件、按需下载、哈希校验、离线构建、两个 Scratch.external API 的依赖内嵌。
- `scripts/lib/build.js`：静态产物、兼容目录 JSON、源码与许可证分发、产物哈希清单。
- `scripts/lib/render.js`、`website/`：新的中英文扩展库网站、搜索、详情页、语言切换、移动端布局和通用图标。
- `scripts/lib/server.js`、`scripts/dev.js`：只服务构建产物的开发服务器、失败关闭和开发模板预览。
- `scripts/lib/i18n.js`：网站词条契约、字典校验、文档语言回退；未引入上游全量网站翻译或同步工具。
- 本地扩展清单、网站中英文文案、扩展中文翻译、中英文使用说明、维护文档、测试、CI 配置。
- `templates/basic/`：Blockdia 原创开发示例，JS 采用 MIT。

原创网站、构建工具、文档与翻译采用 GPL-3.0-only。扩展和第三方依赖继续遵循各自许可证，不统一改写其许可。

## 兼容约定与设计参考

`Scratch.extensions.register`、`getInfo`、`Scratch.translate`、`extensions-v0.json` 是沿用现有编辑器生态的接口。静态发布和构建期处理依赖的思路参考 TurboWarp；本库没有复制其完整 builder、主页模板、依赖管理器或压缩器。

没有引入全量扩展、全量翻译、Transifex 自动同步、自动发现发布、上游投稿机器人、全量示例库、桌面端打包或私有服务配置。

Lab 的三个扩展是 TurboWarp 对 Scratch Lab 实验的兼容实现。Animated Text 源码明确注明它并非基于 Scratch Lab 源码；Video Sprites 也注明了与 Scratch Lab 不同的 CPU 渲染实现。

## 更新规则

只按需移植选定文件。每次升级记录新的完整 commit，查看源码差异，复核许可证和依赖哈希，重新检查翻译与运行行为，再更新各扩展 origin。不要把上游整库覆盖进来；上游后来新增的 Lab 扩展也需要显式收录。
