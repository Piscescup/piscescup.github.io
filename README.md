# PiscesCup · 个人主页

面向开发者和玩家的双语开源项目站。使用原生 HTML、CSS、JavaScript 和 Node.js 静态生成，适用于 GitHub Pages。首页目前收录 3 个 Java 开发库和 9 个 Minecraft 项目，另有教程和工具入口。

## 首页

[首页](index.html) 使用纯色和真实项目中的代码、命令、快捷键做封面。点击封面或项目名可展开详情，点 GitHub 直达源码。没有 JavaScript 时，项目名仍然链接到完整项目页。

- 精选区支持左右箭头、键盘方向键和水平轻扫。手动翻页，无自动轮播。
- 按类别筛选后，精选和目录同时更新。画廊与列表共用同一组链接，筛选后保留项目原编号。
- 桌面使用右侧抽屉，手机使用底部面板。可按 Esc、点击遮罩或关闭按钮，手机也可下拉顶部把手。站内打开的详情支持浏览器后退。
- 页头可切换语言和主题。首页按 `Shift+T` 打开默认隐藏的显示设置，调节明暗和项目间距。移动端可以在网址加上 `?tweaks=1`。
- 本地预览可直达[模组列表](http://127.0.0.1:4173/?category=minecraft&view=list#projects)、[pcommon-lib 详情](http://127.0.0.1:4173/?show=pcommon-lib)或[英文深色封面](http://127.0.0.1:4173/?cover=linq-for-java&lang=en&theme=dark)。

### 维护入口

| 文件 | 用途 |
| --- | --- |
| `templates/home.html` | 首页骨架、全站导航和页脚 |
| `scripts/home.mjs` | 精选顺序、文字封面、画廊列宽、项目详情、截图与示例 |
| `css/styles.css`、`css/home.css` | 共享样式和首页版式 |
| `js/home.js`、`js/spring.js` | 筛选、详情、手势和可打断的临界阻尼弹簧，响应减少动态效果的系统设置 |
| `css/projects.css`、`css/catalog.css` | 完整项目页、目录、分类、标签、下载和 Javadoc |
| `css/tutorials.css`、`css/tools.css` | 教程和工具页面 |

## 页面结构

```text
index.html                     生成后的首页，源文件为 templates/home.html
projects/
  index.html                   项目目录（分类入口 + 全部项目）
  <slug>.html                  每个项目的介绍页，均由统一模板生成
categories/
  index.html  minecraft.html  general.html
tags/index.html                按标签浏览
downloads/<slug>.html          Mod 下载页（Modrinth / CurseForge）
javadoc/<slug>.html            Javadoc 导航页（版本查询由 js/javadoc.js 完成）
tutorials/
  index.html  chapter-00.html  教程首页与章节
404.html
css/  js/  assets/
data/                          项目、示例、教程清单
locales/                       中英文文案
templates/                     首页、项目、教程及工具模板
scripts/                       生成、检查、预览与构建脚本
```

`dist/` 是构建产物，不提交。

## 内容模型

项目清单位于 `data/projects.json`。下方只展示部分字段，完整结构可参考文件中的 `commons-lib` 条目。

```json
{
  "slug": "commons-lib",
  "name": "Commons Lib",
  "heading": "Commons Lib",
  "category": "general",
  "tags": ["java", "library"],
  "summaryKey": "commons-lib.summary",
  "eyebrowKey": "commons-lib.eyebrow",
  "leadKey": "commons-lib.lead",
  "overviewKey": "commons-lib.overview",
  "glyph": "{ commons }",
  "features": [{ "titleKey": "...", "descriptionKey": "..." }],
  "steps": [{ "titleKey": "...", "descriptionKey": "..." }],
  "facts": [{ "labelKey": "project.runtime", "value": "Java 21" }],
  "sections": [],
  "sourceLinks": [{ "url": "https://...", "labelKey": "..." }],
  "repository": "https://github.com/Piscescup/commons-lib",
  "javadoc": { "status": "available", "url": "https://javadoc.io/..." },
  "dependency": { "groupId": "io.github.piscescup", "artifactId": "commons-lib" }
}
```

- `heading` 是页面标题；`glyph` 是 Hero 右侧的等宽装饰。
- `features` / `steps` / `facts` 决定正文小节与右侧信息栏。
- `sections` 支持两种额外小节：`cards`（如 LINQ 的序列类型）与 `code`（如 MC Wiki 的命令示例）。
- `downloads` 存在即生成下载页（允许为空对象，此时页面显示“链接待补”）。
- `javadoc` 存在即生成 Javadoc 导航页；`dependency` 存在即渲染依赖配置组件并挂载复制脚本。

页面由 `templates/project.html` 与 `scripts/project-pages.mjs` 绘制。模板使用 `{{TOKEN}}` 占位符，脚本负责填充分节、面包屑、操作按钮、侧栏与脚本引用。新增项目可按以下步骤操作。

1. 在 `data/projects.json` 增加一条，并把用到的键写进 `locales/zh-CN.json` 与 `locales/en.json`；
2. 需要示例代码时，在 `examples/<slug>/` 放可独立编译的 Java 类，并在 `data/examples.json` 登记；
3. 可在两个语言文件中添加 `home.short.<slug>` 作为短介绍，在 `scripts/home.mjs` 的 `posters` 中选择排版。缺省时使用清单的摘要和 `glyph`。
4. 运行 `npm run generate`。首页、项目页、目录、分类、标签和下载页会一起更新。

## 中英文

中文直接写在 HTML 与 `zh-CN.json` 中，带有 `data-i18n` 标记的文字会在生成阶段被替换成对应语言；`js/i18n.js` 在浏览器里用 `querySelectorAll('[data-i18n]')` 切换语言，`?lang=en` 可直达英文。两份 `locales` 的键必须完全一致，`scripts/check-site.mjs` 会校验缺失键、残留中文和未翻译的可见文字。

代码、命令与项目名视为不翻译内容，模板生成时会加上 `translate="no"`。

## 教程区

教程首页为 `tutorials/index.html`。`Chapter 00 · 开发环境配置` 按 Minecraft 26.3、JDK 25、IntelliJ IDEA 2026.3 编写，资料核对日期为 2026-11-05。

- `data/tutorials.json`：章节顺序、标题键、正文状态与本页目录。
- `templates/tutorials/chapter-00.html`：章节正文模板。
- `locales/*.json`：以 `tutorial.`、`chapter00.` 开头的文案。
- `examples/tutorials/VocabularySparkModReferences.java`：作者示例源码，生成时嵌入正文并提供复制按钮。
- `data/tutorials/*.references.json`：参考文献；正文用 `data-cite="来源ID"` 标注，生成时统一编号并生成返回链接。
- `scripts/tutorials.mjs`、`scripts/tutorial-references.mjs`：教程页与引用渲染。

新增章节时，扩展清单、增加正文模板与双语文案，把状态从 `content-pending` 改为 `published` 并配置真实锚点即可；目录与检查会跟随清单更新。

## 本地预览与检查

需要 Node.js 18 或更新版本，无第三方依赖。

```sh
npm run dev        # 生成站点并启动本地服务器（默认 http://localhost:4173）
npm run generate   # 只重新生成页面
npm run check      # 单元测试 + 全站检查（资源、内链、锚点、翻译、页面数量）
npm run build      # 生成 + 检查 + 输出 dist/
```

`npm run check` 会检查以下内容。

- 画廊分栏、筛选数量、项目链接、详情内容和弹簧在中断时的行为。
- 每个页面的标题层级、语言标记、描述、语言切换按钮与 `hreflang`；
- 所有本地链接与锚点存在，外链带 `rel="noopener"`；
- 每个 `data-i18n` 键在两种语言中都存在，英文版不残留中文；
- 项目页、目录、分类、标签、下载页与 Javadoc 页的数量与项目清单一致；
- 依赖组件、代码示例与教程引用的数量与源数据一致。

## GitHub Pages

仓库根目录已包含可直接发布的页面和 `.nojekyll`。把改动推送到 GitHub 后，在仓库 **Settings → Pages** 中选择 **Deploy from a branch**，分支选默认分支，目录选 **/(root)**。站点地址为 `https://piscescup.github.io/`。

## 内容来源

项目说明来自以下公开仓库的 README 和源码。

- [LINQ for Java](https://github.com/Piscescup/linq-for-java)
- [pcommon-lib](https://github.com/Piscescup/pcommon-lib)
- [Carpet GUI](https://github.com/Piscescup/carpet-gui)
- [MC Wiki](https://github.com/Piscescup/mc-wiki-mod)
- [More Advancements](https://github.com/Piscescup/More-Advancement-fabric-1.21.4)
- [Pisces Cup Easy](https://github.com/Piscescup/pisces-cup-easy-fabric-1.21.4)
- [Commons Lib](https://github.com/Piscescup/commons-lib)
- [TeamCraft](https://github.com/Piscescup/TeamCraft)
- [Clear F3](https://github.com/Piscescup/clear-f3)
- [Calc Commands](https://github.com/Piscescup/calc-commands)
- [PCMC Develop Lib](https://github.com/Piscescup/pcmc-dev-lib)
- [PC Develop Lib · V2](https://github.com/Piscescup/PiscesCup-Develop-Lib-Ver_2)

[个人头像](https://avatars.githubusercontent.com/u/108559501?v=4) 来自 GitHub。详情中的游戏截图分别来自 [Carpet GUI](https://github.com/Piscescup/carpet-gui/blob/main/docs/images/home_page.png)、[MC Wiki](https://github.com/Piscescup/mc-wiki-mod/blob/main/doc/images/en_us/pig_browser_wiki.png) 和 [Pisces Cup Easy](https://github.com/Piscescup/pisces-cup-easy-fabric-1.21.4/blob/master/docs/images/whitelist/add/success.png)。其他模组缺图时明确标注。未核实的发布链接不生成下载按钮。

首页的作品编排参考 [Pentagram](https://www.pentagram.com/)，完整项目页的信息组织参考 [Eclipse Collections](https://eclipse.dev/collections/index.html)。
