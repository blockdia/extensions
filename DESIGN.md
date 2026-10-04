---
version: alpha
name: Blockdia Extensions
description: 为积木创作者提供便于浏览、查阅和添加的扩展目录。
colors:
  ground: "#f7f8f3"
  surface: "#fffefa"
  ink: "#203b31"
  muted: "#56665b"
  action: "#284f40"
  action-hover: "#35664e"
  border: "#dce3d8"
  control-border: "#7d8f81"
  soft: "#e9efe5"
  notice: "#f5e6ba"
typography:
  display:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
    fontSize: 36px
    fontWeight: 650
    letterSpacing: -0.6px
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
    fontSize: 16px
    lineHeight: 1.6
  code:
    fontFamily: 'ui-monospace, "SFMono-Regular", Consolas, monospace'
rounded:
  control: 6px
  note: 8px
  card: 12px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 36px
  section: 48px
components:
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: 11px 14px
---

## Overview

这是用于挑选积木扩展的工具目录。用户需要先看到扩展名称、功能、作者和添加入口，随后按需查看说明。

采用用户选定的“紧凑扩展目录”方向，继承现有绿色标识、浅色背景、系统字体与真实扩展封面。扩展封面承担视觉辨识；页面本身保持安静、清楚。按既有设计体系做局部调整，不新增字体、组件库或装饰资产。

## Colors

颜色全部映射到 `website/style.css` 的 `--color-*` 变量。ground 用于页面，surface 用于卡片与输入框，ink/muted 区分文字层级，action 只服务主要操作和焦点。border 分隔内容，control-border 标识输入框等交互边界。soft 用于来源信息与空结果，notice 用于开发预览和翻译回退。

不按语言或页面更换颜色，也不为每张扩展卡片发明强调色。封面是内容，可以保留各自原有配色。

## Typography

沿用系统 UI 字体，以保证中文、英文和混排阅读一致，不为追求差异添加展示字体。主标题桌面 36px、手机 28px；目录标题 18px；卡片标题 21px；说明正文 16px；卡片描述 14px；作者与分类 12px。字号和间距负责层级，不使用全大写眉题、单词染色或装饰性等宽小字。等宽字体只用于文档代码。

## Layout

页面最大宽度 1180px，桌面两侧至少 32px，手机 18px。共享页头桌面高 80px，窄屏分两行，语言和编辑器入口保留可点击空间。

目录从简短的功能介绍直接进入搜索工具栏和扩展网格。桌面三列、中屏两列、620px 及以下一列；这是可增长的真实条目目录，不是三个功能卖点。2:1 封面与名称相邻，作者在操作之前，卡片内不再加入无功能的横线。

说明页使用正文与来源信息两栏，960px 及以下回到单栏。正文最长 780px；宽表格只在自身区域滚动。许可页、404 和无脚本语言选择页复用同一页头、页尾与字体。

## Elevation & Depth

无卡片悬浮阴影和位置动画。卡片 hover/focus-within 加深边框；文字链接保留下划线，按钮改变背景。仅在未请求减少动态效果时使用 120ms 颜色过渡。

## Shapes

输入框与按钮 6px，提示区域 8px，含封面的扩展卡片 12px。圆角依照元素用途区分，不全部套用同一种胶囊或大圆角。

## Components

- `scripts/lib/render.js` 的 `page()` 统一生成页头、语言入口和页尾。
- 输入、主要操作及主要导航至少 44px 高，所有交互元素有可见键盘焦点。
- 小型 SVG 图标只表达搜索、返回、跳转编辑器这些明确行为；隐藏于辅助技术，名称由文本提供。
- 分类使用朴素列表，作者使用明确的本地化标签。真实作者、版本、来源和许可保留完整。
- 搜索继续使用原有名称、描述及中英文标签索引；实时数量与空结果使用原有交互契约。

## Do's and Don'ts

- 保留用户选定的现有绿色、真实封面和紧凑目录方向。
- 新页面复用现有 token 和共享渲染函数；新增 token 先更新本文件。
- 保留 `gallery.config.json` 中各服务的独立地址、语言路由及添加扩展参数。
- 不使用大幅口号区、重复英文眉题、装饰性编号、单词强调色或无意义的箭头字符。
- 不为消除扫描器误报损害语言语义、来源署名或无脚本可用性。
- 不引入奶油色配赤陶色、黑底荧光色、报纸式密集分栏等替代模板。
