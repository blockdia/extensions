# 文本示例

这是开发模板，不在正式扩展目录中。它提供一个返回文本的积木：

```text
连接 [LEFT] 和 [RIGHT]
```

输入 `Hello, ` 和 `Blockdia!`，结果为 `Hello, Blockdia!`。

## 行为与兼容性

- 数字等输入通过 `Scratch.Cast.toString` 转为文本。
- 不访问网络、页面或 VM 内部对象。
- 模板声明支持角色和舞台；这不是对其他目标类型的兼容保证。
- 使用扩展的项目需要支持 URL 扩展的编辑器。

## 翻译

英文原文在源码中，简体中文在包根目录的 `locales/runtime.json` 中维护。
