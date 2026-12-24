# Logbook · 灵魂旅途日志

> 一段「我为什么会成为现在的我」的记录。这里不放技能栈、不堆项目经历——只把真正影响过我的人与作品郑重地留下：读过的书、看过的电影、玩过的游戏、听过的音乐。

技术只是手段：维护 `src/config/*.json` 里的「链接清单」，系统自动抓取元数据、下载并压缩封面，生成静态站点展示这些数字足迹。

## 核心特性

- **数据驱动**：内容由 `src/config/*.json` 的 URL 列表驱动，抓取脚本生成 `src/content/_generated/*.json`。
- **智能主题**：从壁纸采样主色调，动态调整全站配色（见 `src/lib/theme.ts`）。
- **配置与展示分离**：集合展示配置集中在 `src/lib/collections.ts`，与底层数据解耦。
- **静态生成**：构建期产出纯 HTML/CSS/JS，无运行时服务端依赖；主题色与标签切换由客户端 JS 增强。
- **一键同步**：GitHub Actions 手动触发抓取并提交数据，触发 Cloudflare Pages 重新部署。

## 技术架构

| 层 | 选型 |
| --- | --- |
| 框架 | Astro 4.x（SSG） |
| 数据抓取 | Node.js + Puppeteer（豆瓣反爬挑战解算）+ Cheerio（HTML 解析）+ Steam / MusicBrainz 开放 API |
| 图片处理 | Sharp（下载封面 → WebP，质量 80） |
| 自动化 | GitHub Actions（`manual-fetcher.yml`，手动 `workflow_dispatch`） |
| 部署 | Cloudflare Pages（监听 `main` 分支） |

## 项目结构

```
hohouman/
├── .github/workflows/
│   └── manual-fetcher.yml        # 手动触发：抓取 → 提交数据 → 推送（触发部署）
├── scripts/                       # 数据抓取管线（Node.js，非 Astro 构建的一环）
│   ├── fetch-metadata.js          # 入口：读配置 → 逐个抓取 → 写 _generated/*.json
│   └── lib/
│       ├── paths.js               # 目录常量 + 自动发现 config 文件（排除 profile.json）
│       ├── url.js                 # URL → {platform, id, type, url} 解析规则（MATCHERS）
│       ├── refresh.js             # 数据完整性判据 + 是否需要仅重试图片
│       ├── image.js               # 下载封面并转 WebP（含豆瓣防盗链 Referer）
│       ├── util.js                # delay / 带抖动的指数退避 backoff
│       ├── constants.js           # 浏览器 UA（豆瓣/图片下载）+ API UA（MusicBrainz 应用标识）
│       └── providers/
│           ├── steam.js           # Steam 商店 API
│           ├── douban.js          # 豆瓣页面加载 + 反爬挑战解算
│           ├── douban-parse.js    # 豆瓣 HTML 解析（Cheerio，纯函数）
│           └── musicbrainz.js     # MusicBrainz + Cover Art Archive
├── src/
│   ├── config/                    # 💡 日常维护区
│   │   ├── profile.json           # 个人信息：头像、简介、社交、壁纸
│   │   ├── games.json             # Steam 游戏链接（URL 数组）
│   │   ├── movies.json            # 豆瓣电影链接
│   │   ├── books.json             # 豆瓣图书链接
│   │   └── albums.json            # 豆瓣音乐 / MusicBrainz 专辑链接
│   ├── content/
│   │   ├── posts/other.md         # “其他”页面的 Markdown 正文
│   │   └── _generated/            # ⛔ 自动生成，勿手改
│   │       └── games.json  movies.json  books.json  albums.json
│   ├── pages/
│   │   ├── index.astro            # 首页（全屏英雄区 + 内容切换标签页）
│   │   ├── [collection].astro     # 集合独立页（按集合 key 动态生成）
│   │   └── other.astro            # “其他”页
│   ├── layouts/Layout.astro       # 全局布局（主题色提取 + 导航 + 玻璃框架）
│   ├── styles/global.css          # 全局样式（设计令牌 + .glass-panel 工具类）
│   ├── components/
│   │   ├── EntryCard.astro        # 条目卡片（游戏/电影/书/专辑共用）
│   │   └── Footer.astro
│   ├── lib/
│   │   ├── collections.ts         # 领域数据模型 + 集合展示配置 + 渲染辅助
│   │   └── theme.ts               # 主题色采样（canvas 平均色）+ 滚动淡出
│   └── utils/
│       ├── format.ts              # asText / hasValue（字段→展示字符串）
│       └── profile.ts             # 链接归一化 + 社交图标映射
├── public/generated/              # ⛔ 生成的 WebP 封面（勿手改）
├── astro.config.mjs
├── package.json
└── README.md                      # GitHub 个人主页展示文档（与本文件不同）
```

> 本文件描述项目**真实**结构与维护要点；根目录 `README.md` 仅用于 GitHub 个人主页。

## 快速开始

前置条件：Node.js 18.17.1+（推荐 20+；GitHub Actions 用 24）、npm、Git。

```bash
git clone <你的仓库地址>
cd <仓库名>
npm install
```

1. **编辑个人信息**：`src/config/profile.json`（`name` / `bio` / `avatar` / `wallpaper` / `social.*` / `links[]` / `copyright`）。`wallpaper` 决定全站主题色。
2. **添加内容链接**：在对应配置文件里追加 URL（每行一个）。

| 集合 | 配置文件 | 支持的链接来源 |
| --- | --- | --- |
| 游戏 games | `src/config/games.json` | `store.steampowered.com/app/<id>` |
| 电影 movies | `src/config/movies.json` | `movie.douban.com/subject/<id>` |
| 图书 books | `src/config/books.json` | `book.douban.com/subject/<id>` |
| 专辑 albums | `src/config/albums.json` | `music.douban.com/subject/<id>`、`musicbrainz.org/release/<id>` |

3. **运行抓取**（首次必须）：

```bash
npm run fetch-data        # = node ./scripts/fetch-metadata.js
```

脚本会：读配置 → 调 Steam API / Puppeteer 抓豆瓣 / MusicBrainz API → 下载封面转 WebP → 写 `src/content/_generated/*.json` 与 `public/generated/*.webp`。

4. **本地预览 / 构建**：

```bash
npm run dev               # http://localhost:4321
npm run build             # 输出 dist/
npm run preview           # 预览生产构建
npm run check             # Astro 类型检查（astro check）
```

## 数据流向与格式

```
用户编辑 src/config/*.json
   ↓
scripts/fetch-metadata.js + scripts/lib/*
   ↓
src/content/_generated/*.json   (结构化元数据)
public/generated/*.webp         (压缩封面)
   ↓
src/pages/[collection].astro + src/lib/collections.ts  (读取并渲染)
   ↓
dist/  →  Cloudflare Pages
```

生成文件是条目数组（以游戏为例）：

```json
[
  {
    "id": "264710",
    "title": "Subnautica",
    "developer": ["Unknown Worlds Entertainment"],
    "publisher": ["Unknown Worlds Entertainment"],
    "releaseDate": "Jan 23, 2018",
    "description": "...",
    "coverUrl": "https://cdn.akamai.steamstatic.com/.../header.jpg",
    "posterUrl": "https://cdn.akamai.steamstatic.com/steam/apps/264710/library_600x900.jpg",
    "localCoverPath": "/generated/game_264710_cover.webp",
    "localPosterPath": "/generated/game_264710_poster.webp",
    "type": "game",
    "platform": "steam",
    "url": "https://store.steampowered.com/app/264710/"
  }
]
```

- `coverUrl`/`posterUrl` 为远程地址；`localCoverPath`/`localPosterPath` 为本地 WebP 相对路径。
- 不同集合只填充对应语义字段（电影→`director`、书→`author`/`publisher`、专辑→`artist`），不会塞入无关的 `[]` 占位。
- 渲染层 `EntryCard.astro` 通过 `collections.ts` 的 `metaFields` / `coverKeys`（受 `FieldKey` 类型约束）决定展示哪些字段，由 `getFirstValue()` 统一读取——改 provider 输出字段名时 TypeScript 会提示同步调整。

## 分叉后：如何改成你自己的

站点默认还是原作者的内容、域名与接口标识。按下面清单改完，它就真正属于你。**优先级从高到低。**

### 必改（不改会有明显问题）

| 改什么 | 文件 | 说明 |
| --- | --- | --- |
| 站点域名 | `astro.config.mjs` | 把 `site: 'https://houman.top'` 改成你的域名，影响 canonical / 绝对链接。 |
| API 联系方式 | `scripts/lib/constants.js` | `API_USER_AGENT` 里的 `https://houman.top` 改成你的网址或邮箱。**MusicBrainz 明确要求请求带应用标识 + 联系方式**，不改成自己的可能被限流或违规。 |
| 个人资料 | `src/config/profile.json` | `name` / `bio` / `avatar` / `wallpaper` / `social.*` / `links[]` / `copyright` 全部换成你的。 |
| 内容清单 | `src/config/games.json` · `movies.json` · `books.json` · `albums.json` | 换成你自己的链接；暂时用不上的集合把数组清空 `[]` 即可（页面会显示空状态/占位，不会报错）。 |

### 推荐改

| 改什么 | 文件 | 说明 |
| --- | --- | --- |
| 仓库首页文档 | 根目录 `README.md` | GitHub 个人主页展示用的，改成你的介绍。 |
| 包信息 | `package.json` | `name` 以及（可选）`repository` 字段。 |
| 浏览器图标 | `favicon.ico` | 换成你自己的图标（直接覆盖文件即可）。 |
| “其他”页正文 | `src/content/posts/other.md` | 标准 Markdown，已适配深色玻璃卡片。 |

## 自定义指南

- **集合文案**：`src/lib/collections.ts` 里每个集合的 `navLabel` / `titleEn` / `subtitle` / `panelDesc` / `chips` / `emptyText`，以及 `OTHER_SECTION` 与 `fallbackItems` 占位文案。
- **配色**：`src/styles/global.css` 的 `:root` 设计令牌、`.glass-panel` 工具类。主题色默认从 `profile.json` 的 `wallpaper` 采样；要强制指定，编辑 `--theme-color` / `--theme-color-rgb`，并在 `Layout.astro` 的 `<script>` 中跳过 `initTheme()`。
- **新增社交图标**：`profile.json` 的 `social` 加字段（空字符串不显示）；`src/utils/profile.ts` 的 `ICON_PATHS` 加对应 SVG path（缺失则回退 `default`）。
- **增删集合**：新增 `src/config/<key>.json` 会被 `listConfigFiles()` 自动发现并抓取；还需在 `collections.ts` 的 `collections` 增加同名展示配置，`collectionList` 自动派生，路由 `[collection].astro` 按 key 自动生成。删除则反向操作，生成数据中已移除的链接会在下轮抓取自动清理。
- **新增平台**：在 `scripts/lib/url.js` 的 `MATCHERS` 加解析规则，在 `scripts/lib/providers/` 加抓取器并接入 `fetch-metadata.js` 的 `fetchByPlatform()`，最后按上面的集合配置注册展示。
- **“其他”页面**：编辑 `src/content/posts/other.md`；所有页面共用 `Layout.astro`，无需手写新页面。

## 部署与自动化

- **GitHub Actions（手动触发）**：仓库 → Actions → “Manual Logbook Data Fetcher” → Run workflow。流程：克隆 → `npm ci` → 跑抓取脚本 → 若有变更则提交 `Auto-update logbook data` 并推送 `main`。若想定时抓取，给 `.github/workflows/manual-fetcher.yml` 加 `on.schedule` 的 cron 即可（注意 Puppeteer 在 Actions 环境依赖已就绪）。
- **Cloudflare Pages**（推荐）：连接 Git 仓库，Build command `npm run build`，输出目录 `dist`，Node 版本 20+，推 `main` 自动部署。Vercel / Netlify / 自托管同理（自托管可用 `npx serve dist`）。
- **本地手动**：`npm run fetch-data` 后自行 `git add . && git commit && git push`。

## 维护者须知

1. **配置与展示两侧 key 保持一致**：新增 `src/config/<x>.json` 会被自动发现并抓取；渲染侧在 `collections.ts` 增加同名配置即可（`collectionList` 自动派生）。
2. **完整性判据按 `平台:类型` 区分必需与可选**：`scripts/lib/refresh.js` 的 `COMPLETENESS_RULES` 用 `meta`（必需元数据）与 `images`（必需本地图片）描述完整性，可选图片（如 Steam 的 `localPosterPath`）不列入 `images`——部分 Steam app 没有 `library_600x900.jpg`，若视为必需会导致每轮重复抓取或反复下载 404 图片。
3. **不要手动改 `_generated/` 与 `public/generated/`**：二者均由 `npm run fetch-data` 生成，提交它们但不要手改；手改会在下次抓取被覆盖或产生不一致。
4. **改完抓取脚本要验证**：`npm run build` / `npm run check` **不会执行** `scripts/` 下的 Node 脚本（纯 JS，不接入 Astro 类型检查）。改了 `scripts/` 后至少跑 `node --check scripts/...` 做语法校验；涉及抓取逻辑则用 `npm run fetch-data` 实跑并核对 `_generated/*.json`。豆瓣 HTML 解析在 `douban-parse.js`（纯函数，可独立构造 HTML 测试），只有 SHA-512 挑战解算留在 `page.evaluate()` 中。

## 故障排除

- **豆瓣抓取失败**：确认 Puppeteer 已装（`devDependencies`）；脚本内置 SHA-512 挑战解算与正则兜底，失败时看控制台日志。
- **Steam / MusicBrainz 返回空**：链接需完整且 id 可访问。
- **图片不显示**：重新 `npm run fetch-data`；检查 `public/generated/` 是否有 `.webp`，`_generated/*.json` 中 `localCoverPath` 是否正确。
- **主题色不匹配壁纸**：跨域图片 CORS 受限时会回退默认色；换允许 CORS 的壁纸或手动指定 `--theme-color`。
- **本地抓取超时**：Node 20 内置 `fetch` 不读取 `HTTPS_PROXY` 环境变量；若处于代理网络，需为 `fetch` 配置代理（如 `undici.ProxyAgent`）。GitHub Actions 直连环境无此问题。

## AI Agent 速查

供 AI 助手（Copilot / Cursor / CodeBuddy 等）操作本项目时参考。**严格依据本文件描述的真实结构，不要凭空假设文件。**

| 用户意图 | 操作 |
| --- | --- |
| 添加一个新游戏/电影/书/专辑 | 在对应 `src/config/<key>.json` 追加 URL → `npm run fetch-data` → 验证 `_generated/<key>.json` 与 `public/generated/*.webp` → 提交 |
| 修改个人信息 | 改 `src/config/profile.json`（立即生效，无需跑脚本）→ `npm run dev` 预览 |
| 修改样式 | 改 `src/styles/global.css`（`:root` 令牌、`.glass-panel` 工具类、各组件区块）→ `npm run dev` |
| 修改某集合展示字段 | 改 `src/lib/collections.ts` 对应集合的 `metaFields` / `coverKeys`（`FieldKey` 须匹配 provider 输出）→ `npm run check` |
| 新增内容类型（动漫/漫画） | ① 建 `src/config/<x>.json`；② 若新平台，在 `scripts/lib/url.js` 的 `MATCHERS` 加规则并在 `providers/` 加抓取器、接入 `fetchByPlatform()`；③ 在 `collections.ts` 加展示配置（`collectionList` 自动派生）；④ `npm run fetch-data` |
| 修复滚动/标签页交互 | `src/pages/index.astro` 的 `<script>`（`hero-scroll-link` / `getBoundingClientRect` 计算） |

命令速查：

```bash
npm run dev          # 开发服务器
npm run build        # 生产构建 → dist/
npm run preview      # 预览生产构建
npm run check        # Astro 类型检查（改了 src/ 后必跑）
npm run fetch-data   # 运行抓取脚本（改了 config 后必跑）
node --check scripts/lib/xxx.js   # 改了 scripts/ 后做语法校验（构建不会覆盖）
```

- ✅ 改 `src/config/*.json` 后立即 `npm run fetch-data`；改 `src/` 后跑 `npm run check`；命名约定为配置小写 `.json`、图片 `public/generated/{type}_{id}_{cover|poster}.webp`。
- ❌ 不要手改 `_generated/` 与 `public/generated/`；不要把可能 404 的可选图片列入 `COMPLETENESS_RULES.images`；不要硬编码数据；不要直接改 `dist/`。
- **Q: 如何本地测试 GitHub Actions？** 用 [act](https://github.com/nektos/act)：`act workflow_dispatch`（注意 Puppeteer 在容器内需要系统依赖）。
- **Q: 如何提升豆瓣抓取成功率？** 增大 Puppeteer 超时；调整 `solveChallenge()` 难度参数；降低频率（脚本已对实际网络请求做 1s 控频）；必要时用代理 IP。
- **Q: 为什么刷新后某些条目消失了？** 检查 `getDoubanData` 是否因反爬/挑战失败返回 `null`，或 `douban-parse.js` 的选择器是否需要适配豆瓣改版；也可能是对应链接已从配置中删除。

## 致谢

- [Astro](https://astro.build/) · [Sharp](https://sharp.pixelplumbing.com/) · [Puppeteer](https://pptr.dev/) · [Cheerio](https://cheerio.js.org/) · [Cloudflare Pages](https://pages.cloudflare.com/)
