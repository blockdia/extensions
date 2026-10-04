# 收录、翻译与升级

## 添加原创扩展

在仓库根目录执行：

```sh
mkdir -p packages/blockdia
cp -R templates/basic packages/blockdia/my-extension
```

然后完成这些修改：

1. 修改 `extension.js` 的头部信息和 `getInfo().id`，再修改 `extension.json.id`，三处必须一致。ID 只用字母数字，且不能与已有扩展或内置扩展冲突。
2. 更新源码行为、中文翻译、封面、中英文使用文档和许可证。模板中的 Blockdia 作者不是代替实际作者署名的占位许可；请填写真实作者。
3. `extension.json` 中的文件路径都相对该扩展包。需要发布的额外文件放进 `assets`；不要依赖目录扫描。
4. 在 `catalog.json.extensions` 增加 `blockdia/my-extension`。只有这一步才使它成为正式产物。
5. 执行 `npm run check`，用本地编辑器验证，然后通过 PR 收录。

`npm run dev:example` 仅附加开发模板。`npm run build` 不接受 example 参数，不会因预览过模板而把模板发布出去。

扩展默认同时生成用于文档和论坛的 scratchblocks-plus JSON。`getInfo()` 中用于渲染的字段必须符合 [静态提取规则](scratchblocks.md)；不需要生成（例如已被 scratchblocks-plus 内置支持）的扩展，可在包清单设置 `"scratchblocks": false`。

## 挑选上游扩展

先阅读代码与许可证，再把所需文件移入独立包；不要复制上游整个目录树。

```json
{
  "origin": {
    "type": "upstream",
    "repository": "https://github.com/TurboWarp/extensions",
    "revision": "完整的40位commit",
    "path": "extensions/author/example.js",
    "modifications": ["用一句话描述本地源码改动；无改动时为空数组"]
  }
}
```

保留文件头中的作者和许可，添加 NOTICE.md 说明图片、模型、代码分别来自哪里。所需许可证文件必须列入 `licenseFiles`。原仓库有许可证不等于可以只带一个 SPDX 字符串发布。

当前三个 Lab 扩展的 JS 原样保留。修改翻译、文档或清单不需要伪装成上游代码修改；如果修改 JS，则更新 `origin.modifications` 并记录行为差异。

## 翻译维护

网站界面、文档和扩展运行翻译独立维护，具体规则见 [网站多语言](i18n.md)。新增网站语言不会自动接受该语言的积木翻译。

英文保留源码默认文案；中文只在包内 `locales` 编辑。现在维护 `en` 和 `zh-cn`，新增语言需先修改 `gallery.config.json.extensionLocales`。

- 积木里的 `[PART]` 等参数标记逐字保留，包括出现次数。
- 菜单显示文本可以翻译，菜单内部 value 不随翻译改变。
- 同一个概念统一术语。Face Sensing 使用“面部感知”，避免误解成识别身份。
- 运行 `npm run validate`：缺翻译、过期 ID、空白文案或占位符不一致会失败。
- 源码增加、删除或重命名文案后，同步翻译文件。不要通过删除整个语言来绕过缺词检查。

字体名称等上游没有通过 `Scratch.translate` 暴露的文本不会被自动翻译。需要改动时单独评审源码改动。

## 更新与回归

每次只升级指定扩展。固定新 commit，查看原基线与新基线之间的该文件差异；记录本地改动；检查新的依赖和许可；提高本地版本号；重做翻译检查和编辑器运行验证。

至少验证：加载、积木显示与菜单、关键行为、停止/重启、保存后重新打开、多个扩展共同加载、拒绝权限、适用目标类型。自动检查不能替代对非沙盒代码的人工审核。

Lab 特别需要关注：动态文字和视频角色都修改 renderer/克隆相关行为，联合使用必须检查；面部感知的坐标转换沿用固定 480×360 画面假设，非标准尺寸需实测。容器/组件涉及的兼容问题不要隐藏在通用翻译更新中。

## 依赖锁与缓存

依赖必须显式写为 `Scratch.external.importModule("固定URL")` 或 `Scratch.external.blob("固定URL")`，并在该扩展的锁文件中记录 `sha256` 和 `contentType`。其他 API 会报错，按需实现和测试后再使用。

哈希应来自可信的已审核基线，或你实际检查过的固定版本内容。不要在哈希失败后直接把错误提示中的新哈希填进去。

首次构建联网，之后可 `npm run build -- --offline`。哈希不匹配时先检查对应缓存文件和上游来源；确认是缓存损坏后，仅删除该 SHA 对应的缓存文件再下载。依赖缓存不入 Git。

## 常见问题

| 现象                      | 定位入口                                                              |
| ------------------------- | --------------------------------------------------------------------- |
| 扩展有源码但目录没有显示  | `catalog.json` 是否显式列出 slug                                      |
| 目录能打开但 JS 404       | 构建产物是否完整发布，URL 是否保留 slug                               |
| `Scratch.external` 不存在 | 错把原始源码当成构建产物加载，应使用开发服务器或 dist                 |
| 中文没有出现              | 翻译文件是否声明、ID 是否与源码一致、编辑器 locale 是否为 zh-cn       |
| 开发服务器 503            | 终端中的构建错误；不会自动回退旧产物                                  |
| 摄像头无画面              | 浏览器权限、HTTPS/localhost、摄像头可用性；不要把权限拒绝当作加载成功 |
| Face Sensing 初始化失败   | WebGL/WASM SIMD 支持，模型初始化错误，浏览器控制台                    |

## 下架与旧项目

从 catalog 移除扩展会同时移除其脚本，下一次整批发布后旧项目 URL 会失效。目前尚未实现“从目录隐藏但继续提供历史脚本”的弃用机制。因此不要把临时隐藏需求直接当作删除，先制定历史资源保留方案。紧急安全下架则应明确接受旧项目无法加载的结果。
