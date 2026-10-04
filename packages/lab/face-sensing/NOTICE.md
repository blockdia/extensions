# 面部感知：来源与许可

- 运行代码：TurboWarp/extensions，commit `fe82589bc3da47207ec6085f984145edae928820`，`extensions/lab/face-sensing.js`，作者 GarboMuffin，MPL-2.0。内嵌积木图标署名 man-o-valor，原注释保留。
- `cover.svg`：来自同版本 `images/lab/face-sensing.svg`；按上游图库的 GPLv3 许可保留。上游图片归属表未单列该文件，不臆造具体作者。
- 模型与运行库：MediaPipe Face Detection `0.4.1646425229`、TensorFlow.js core/backend-webgl `4.22.0`、TurboWarp 的 tensorflow-models-face-detection `1.0.3-tw1`。采用 Apache-2.0，原始依赖字节及其中的版权注释完整内嵌。八个资源的 URL、MIME 和 SHA-256 从同版本上游锁文件选取，见 `dependencies.json`。
- Blockdia 编写：本地清单、中文翻译、使用文档、构建期依赖内嵌工具；采用 GPL-3.0-only。
- 运行代码没有改写；构建产物替换 `Scratch.external.importModule/blob` 并注入翻译。

许可证全文随本目录的 `licenses/` 提供。
