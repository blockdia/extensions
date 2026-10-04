# Blockdia 扩展库

只收录明确选中的扩展，独立维护翻译、文档和发布。当前收录 TurboWarp `lab` 目录中的三个兼容实现：

| 扩展                     | ID             | 稳定加载路径           |
| ------------------------ | -------------- | ---------------------- |
| 动态文字                 | `text`         | `lab/text.js`          |
| 面部感知（Face Sensing） | `faceSensing`  | `lab/face-sensing.js`  |
| 视频角色                 | `videoSprites` | `lab/video-sprites.js` |

这三项不是 Scratch 官方发布的代码；来源、原作者及各自许可证见 [UPSTREAM.md](UPSTREAM.md)。上游后来新增的 Lab 扩展不会自动进入本库。

## 本地开始

需要 Node.js 24（见 `.nvmrc`）。在本仓库目录运行：

```sh
npm ci
npm run dev
```

打开 <http://localhost:8000/>，保持这个终端运行。入口按语言偏好选择页面，也可以直接访问 `/zh-cn/` 或 `/en/`。第一次请求会下载并校验 Face Sensing 的八个固定依赖；之后使用本机缓存。修改内容后刷新网页；修改构建工具后重启开发服务器。

与本地 Blockdia 编辑器联调：

```sh
EDITOR_URL=http://localhost:8601/editor.html npm run dev
```

页面中的“添加到编辑器”会指向这个地址。端口 8000 固定，因为现有 GUI 默认只对 `http://localhost:8000/` 开启开发扩展的非沙盒信任；不要替换为 127.0.0.1。

## 常用命令

```sh
npm run validate         # 清单、来源、源码语法、翻译、依赖锁；不联网、不执行扩展
npm test                 # 构建边界、翻译、依赖完整性、HTTP 和模板运行测试
npm run build            # 生成 dist/；缺失的依赖会联网下载并检查 SHA-256
npm run build -- --offline # 仅使用已通过哈希校验的缓存
npm run check            # 格式、验证、测试和构建
npm run dev:example      # 附加预览开发模板，不加入正式产物
```

默认构建地址来自 [gallery.config.json](gallery.config.json)。构建输出是静态文件，无数据库和常驻后端。`dist/` 和 `.cache/` 不提交。

正式部署使用 Cloudflare Pages 连接 GitHub 自动构建，发布整个 `dist/`。构建会复制 `website/_headers`，配置跨域读取与缓存重新验证；GitHub Actions 只负责检查。首次部署的构建命令、环境变量和域名设置见 [发布与编辑器接入](docs/publishing.md#cloudflare-pages)。

构建还会为动态文字和视频角色生成 `dist/scratchblocks/lab/*.json`，可直接传入 scratchblocks-plus 的 `registerExtension()`，供文档或论坛渲染中英文积木。Face Sensing 已内置于 scratchblocks-plus，不重复生成。生成规则、浏览器和服务端示例见 [积木元数据](docs/scratchblocks.md)。

## 怎样组织代码

```text
catalog.json                  唯一发布白名单
gallery.config.json           站点、编辑器 URL 和维护语言
packages/lab/<扩展>/           选中的源码、独立翻译、文档、许可与依赖锁
templates/basic/              原创开发示例，生产构建不包含
scripts/lib/                  Blockdia 构建、校验、依赖处理、页面和服务逻辑
vendor/turbowarp/              原样保留的三个上游解析工具
website/                      Blockdia 原创样式（含深色模式）、搜索与分类筛选、复制链接、语言字典与通用图标
test/                         验证关键发布边界
docs/                         中文维护文档
```

## 阅读顺序

1. [复用与原创边界](UPSTREAM.md)：哪些来自上游，哪些由我们维护。
2. [架构与数据流](docs/architecture.md)：从文件到编辑器加载的过程。
3. [收录、翻译与升级](docs/maintenance.md)：日常维护步骤和故障定位。
4. [网站多语言](docs/i18n.md)：语言选择、网站词条、文档回退与新增语言。
5. [发布与编辑器接入](docs/publishing.md)：部署产物、URL、缓存和回滚。
6. [设计取舍与后续建议](docs/design-decisions.md)：已经改进的部分和还未实现的方向。

## 当前验证边界

自动校验不等于人工安全审核，也不证明所有浏览器、摄像头和 Blockdia 目标类型兼容。三个 Lab 扩展依赖 VM/renderer 内部接口，当前只声明角色目标；容器、组件和非标准舞台尺寸需单独验证。具体人工验证记录见 [验证记录](docs/validation.md)。

本仓库提供独立扩展库，尚未修改 GUI 的默认目录地址或 VM 的默认回退 URL，也未执行线上部署。

## 许可

原创站点、构建工具及文档采用 GPL-3.0-only；上游扩展、模型和库保留各自许可证。开发模板 JS 为 MIT。详见 [LICENSE](LICENSE)、[UPSTREAM.md](UPSTREAM.md) 和各扩展 `NOTICE.md`。
