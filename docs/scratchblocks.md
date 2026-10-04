# 用于文档和论坛的积木元数据

构建时从扩展的 `getInfo()` 和 `locales/runtime.json` 静态提取积木信息，输出可直接传入 scratchblocks-plus `registerExtension()` 的 JSON。使用方只读取 JSON，无须执行扩展 JS，也不会启动摄像头、加载模型或运行积木。

## 生成与获取

```sh
npm run validate          # 同时检查元数据能否静态提取；不联网
npm run build -- --offline # 依赖已缓存时，生成完整 dist/
```

正式构建目前生成：

| 文件                                        | 扩展 ID        | 积木数量 |
| ------------------------------------------- | -------------- | -------- |
| `dist/scratchblocks/lab/text.json`          | `text`         | 30       |
| `dist/scratchblocks/lab/video-sprites.json` | `videoSprites` | 5        |

Face Sensing 已由 scratchblocks-plus 内置支持，包清单设置了 `"scratchblocks": false`，不重复生成或注册。这个开关只控制渲染元数据，扩展脚本、说明页和普通目录条目仍会发布。其他扩展默认生成，开发模板仅在 `npm run dev:example` 中生成。

部署后，上表去掉 `dist/` 就是相对于站点根目录的地址。`generated-metadata/extensions-v0.json` 中可生成的条目带有绝对地址 `scratchblocksURL`，没有生成的条目省略该字段。`build-manifest.json` 记录这些 JSON 的大小和 SHA-256。

扩展 ID 和 opcode 保持原样，例如 `text.setText`；无需修改保存的扩展或积木代码。图标名称由扩展 ID 确定性编码成字母，避免跨扩展重名。

## 浏览器加载

以下示例适用于支持 JSON 模块的构建环境。先运行 `npm run dev`，再让文档或论坛的前端读取本地元数据；部署后把 `galleryBase` 改成扩展站点根地址。

```js
import scratchblocks from "scratchblocks-plus";
import zhCN from "scratchblocks-plus/locales/zh-cn.json" with { type: "json" };

const galleryBase = "http://localhost:8000/";
const response = await fetch(
  new URL("scratchblocks/lab/text.json", galleryBase),
);
if (!response.ok)
  throw new Error(`Metadata request failed: ${response.status}`);

scratchblocks.loadLanguages({ "zh-cn": zhCN });
scratchblocks.registerExtension(await response.json());

const doc = scratchblocks.parse("显示文字 [你好！]", { languages: ["zh-cn"] });
const svg = scratchblocks.render(doc, { style: "scratch3" });
document.querySelector("#blocks").append(svg);
```

同一个 scratchblocks-plus 实例中，每个扩展只注册一次。论坛应在初始化或首次需要该扩展时缓存加载 Promise，之后重复渲染帖子即可。按目录批量加载时，只处理带有 `scratchblocksURL` 的条目。跨域加载需要线上静态主机允许 CORS；开发服务器已支持，Cloudflare Pages 由构建产物中的 `_headers` 配置。

中文扩展文本虽然包含在 JSON 中，仍需加载 scratchblocks-plus 的中文语言包。普通英文文本可以直接解析，例如 `show text [Hello!]`。同一个扩展的多个 opcode 可能拥有相同文本（例如兼容菜单与可接受报告积木的菜单版本）；文本渲染不能据此唯一反推原始 opcode。

## 服务端渲染

安装 scratchblocks-plus 及其 Node SSR 所需的 DOM/Canvas 依赖后，可以读取同一份产物：

```js
import fs from "node:fs/promises";
import {
  registerExtension,
  renderToSVGString,
} from "scratchblocks-plus/node-ssr";

const metadata = JSON.parse(
  await fs.readFile("dist/scratchblocks/lab/text.json", "utf8"),
);
registerExtension(metadata);
const svg = renderToSVGString("show text [Hello!]", { style: "scratch3" });
await fs.writeFile("text-example.svg", svg);
```

服务端渲染中文时，还应给 Canvas 后端注册可用的中文字体，并通过渲染选项 `fontFamily` 指定同一字体。默认字体缺少中文时，文本测量与 SVG 实际显示可能不一致，造成裁切；本地已验证注册中文字体后可正常输出。浏览器使用其正常字体回退机制。

## 转换范围

- 读取积木英文文本、opcode、输入类型、形状、终止标记、循环箭头、扩展颜色和积木图标，并按 runtime 翻译生成其他语言。
- 将 `[ARG]` 按英文文本中的顺序转换为 `%1`、`%2` 等。翻译可以调整参数顺序，但每个参数必须恰好出现一次，最多九个。
- 支持命令、报告、布尔、帽子、单分支条件和循环积木；终止命令转换为 cap，终止循环转换为 c-block cap。
- 保留 `hideFromPalette` 隐藏的积木及条件展开列表中的两侧定义，跳过分隔线、按钮和标签。重复 opcode 会报错，不会任取一侧。
- 菜单依据 `acceptReporters` 转换输入类型；静态选项与动态回调都不执行、不枚举。文档作者仍需写入示例输入或下拉文本，例如 `[rainbow v]`。菜单选项翻译和默认值不属于此 JSON 的契约。
- 颜色以扩展级颜色为准，缺省值与 VM/Blockly 对齐。scratchblocks-plus 的高对比度和轮廓样式使用其默认派生样式；这不是对扩展自定义 Blockly 样式的完整复刻。

解析器只支持明确的静态语法：直接返回的对象、静态 `const`、Scratch 类型常量、`Scratch.translate()`、模板字符串及图标使用的 `encodeURIComponent()`。不执行 `getInfo()`，也不模拟扩展运行环境。元数据常量应直接声明且不再修改；不要依赖运行时对对象或数组的后续变更。

动态计算积木文本、循环拼装列表、多分支/多行积木、XML、矩阵或行内图片参数等需要先扩展转换器。遇到不支持的必要字段，`validate` 和构建会报出扩展 ID 与源码位置。不能将任意第三方 JS 视作都能自动转换；确实不发布渲染元数据的扩展可在包清单显式设置 `"scratchblocks": false`。
