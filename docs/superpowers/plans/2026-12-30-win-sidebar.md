# Windows 侧栏版（2.2.0）实现计划

> 给执行者的说明：按任务逐条做，每步有可检查的结果。设计依据 `docs/superpowers/specs/2026-12-30-win-sidebar-design.md`（先读它）。

**目标：** Windows（Electron 壳）播放时左侧固定播放器、右侧 372px「边看边找」栏（推荐 / 频道 / 搜索 / 侧栏详情 / 换片），并同步 2.6.1 窄窗自适应。

**架构：** `web/app.js` 顶部 `WIN_SIDE = !!window.mujianElectron && !IS_TV` → `html.win-side`；播放中再加 `html.win-side.side-playing`。样式全部在新文件 `web/side.css`（选择器以 `html.win-side` 开头）。侧栏状态独立在 `SB` 对象，不写 `S.detail / S.search / S.channel`。Android / TV / 普通浏览器零变化。

**技术栈：** vanilla JS（IIFE，ES5 语法风格）+ CSS + Electron 37 壳。

**规格：** `docs/superpowers/specs/2026-12-30-win-sidebar-design.md`

## 全局约束

- 所有新逻辑只在 `WIN_SIDE` 为真时进入；`AND_LITE`、`IS_TV` 分支不动。
- 不写 `S.detail / S.search / S.channel / S.topic`；侧栏只用 `SB`。
- 版本号 2.2.0（package.json / preload.js / build.sh / patch-exe.mjs，PE 四段 2,2,0,6）；产物 `dist/幕间-2.2.0-windows-x64.zip`。
- 中文文案与设计逐字一致：「边看边找」「点影片看详情，播放即换片」「搜影片、演员…」「热门推荐」「‹ 返回列表」「换片」「播放 第N集」「已经到底啦」「没有找到相关影片，换个关键词试试」「该线路暂无剧集，换一条线路试试」「暂时没有可用播放源，请稍后再试」。

## 审查重点（最可能出问题的输入）

1. 播放中点顶栏「首页」（当前栏目就是首页）→ 必须停播并回首页原位置（不能卡在播放态）。
2. 播放中点顶栏「筛选/搜索/我的」或提交顶栏搜索 → 停播 + 切栏目 + 页面滚到顶（不能被 `closePlayer` 的 rAF 恢复旧滚动覆盖）。
3. `#sbSearch` 聚焦时按 Esc → 只清空搜索/失焦，不退出播放；其它位置 Esc → 退出播放回原栏目。
4. 右栏换片后左「返回」→ 回进入播放前的原栏目与原滚动位置，且不重开详情浮层。
5. 侧栏加载慢/失败：切换 tab/子分类/排序/搜索后旧响应回来不能覆盖新视图（每类请求带序号）。
6. 进入播放后 `#detailHost` 不能残留 `.sheet-mask` 遮罩。

---

### Task 1: `web/app.js` — WIN_SIDE 开关与整合点

**文件：** 修改 `web/app.js`

- [ ] 顶部（`AND_LITE` 之后）加 `WIN_SIDE = !!(window.mujianElectron) && !IS_TV;` 并 `document.documentElement.classList.add('win-side')`。
- [ ] `cardHtml(v, extra, act)`：第三个参数作为 `data-act`（默认 `'card'`）。
- [ ] 抽出 `toggleFavorite(v)`（已收藏→移除+toast「已取消收藏」返回 false；否则 push+toast「已收藏」返回 true；都 `save(KEY.favorites, S.favorites)`）；`case 'detail-fav'` 改为 `toggleFavorite(S.detail.data); renderDetailHost();`。
- [ ] `openPlayer`：`S.player = {...}` 之后、`renderPlayerHost()` 之前 `if (WIN_SIDE) sbEnterPlayback();`。
- [ ] `closePlayer`：记录 `wasSide = WIN_SIDE && document.documentElement.classList.contains('side-playing')`；`WIN_SIDE` 时 `sbTeardown()`；`wasSide` 时移除 `side-playing`、`renderDetailHost()`、`requestAnimationFrame` 里按 `SB.scrollTok` 令牌 `window.scrollTo(0, SB.mainScroll)`。
- [ ] `go(section)`：在 home 提前返回之前 `if (WIN_SIDE && S.player) closePlayer()`；非提前返回分支再 `sbCancelScroll()`。
- [ ] `submitSearch`：`if (!kw) return;` 之后 `if (WIN_SIDE && S.player) { closePlayer(); sbCancelScroll(); }`。
- [ ] `renderDetailHost`：WIN_SIDE 且 `side-playing` 时直接 `host.innerHTML=''` 返回。
- [ ] `renderPlayerHost`：`if (WIN_SIDE) { html.win-side.side-playing 类; host.innerHTML = sbPlayerHtml(p); updatePlayerStatus(); sbPaint(); return; }`。
- [ ] `playerPanelHtml`：选集容器 `class="chips ep-chips"`（去掉内联 nowrap/overflow 样式）。
- [ ] keydown Escape：`e.key==='Escape'` 后先 `if (WIN_SIDE && e.target && e.target.id === 'sbSearch') return;`。

### Task 2: `web/app.js` — 侧栏 `SB` 代码块与点击委托

**文件：** 修改 `web/app.js`（新代码块放在 `tpTeardown`/`__mujianTvPlayerBack` 之后、`tvPlayerHtml` 之前）

**接口（产给 Task 1 调用）：**
- `SB` 状态对象 + `sbResetAll() / sbTeardown() / sbEnterPlayback() / sbCancelScroll()`
- `sbPlayerHtml(p) -> string`（`.sw-root > .sw-left > .player(现有结构) + aside#sideBrowse.sw-right`）
- `sbPaint()`（保存旧 key 滚动 → 渲染 `sbRender()` → 恢复新 key 滚动 → `sbAfterRender()` 绑定滚动/输入）
- `sbRender()` = detail 态 `sbDetailHtml()` / 列表态 `sbHeaderHtml() + (active? sbSearchHtml() : sbTabsHtml()+sbListHtml())`
- `sbOpenDetail(vodId, cover)`、`sbPlay(v, lineIdx, epIdx)`、`sbBackList()`、`sbSubmitSearch(raw)`、`sbFetchSearch(reset)`、`sbClearSearch()`、`sbLoadChannel(cid, reset)`、`sbLoadMoreIfNeeded()`
- 滚动 key：detail → `'detail'`；搜索 → `'search:'+keyword`；列表 → `'list:'+tab`；`el.__skey` 记当前 DOM 对应 key。
- 每类请求序号在 `SB.reqSeq`（`ch<cid>`、`search`、`detail`），过期响应丢弃。

**点击委托新增 act：**
`sb-card`→`sbOpenDetail(id, cov)`；`sb-tab`；`sb-child`；`sb-sort`；`sb-more`（加载更多/失败重试）；`sb-retry-ch`；`sb-search-more`；`sb-retry-search`；`sb-clear`；`sb-back`；`sb-detail-retry`；`sb-intro`；`sb-fav`→`toggleFavorite(SB.detail.data); sbPaint();`；`sb-line`（`lineIdx=i, epIdx=0` + paint）；`sb-ep`（`epIdx=i` 后立即 `sbPlay(SB.detail.data, lineIdx, i)`）；`sb-go`→`sbPlay(SB.detail.data, lineIdx, epIdx)`。

- [ ] 写入代码块与 15 个 case。
- [ ] `node --check web/app.js` 通过。

### Task 3: 样式与页面

**文件：** 新建 `web/side.css`；修改 `web/index.html`（`<link rel="stylesheet" href="side.css">`）；修改 `web/style.css`（`.player-panel .ep-chips { flex-wrap: nowrap; overflow-x: auto; }`）。

- [ ] `html.win-side.side-playing` 分栏布局（body flex column、`#view/#tabbar` 隐藏、`#overlay/#playerHost/.sw-root` flex、`.sw-left .player` static、`.player-head` static 独立标题行、`.sw-right` 372px 滚动、`.sb-head` sticky）。
- [ ] 右栏：`.sb-*` 全套（头部/搜索/胶囊/3 列 `.sb-grid`/详情/选集网格/主按钮/状态）。
- [ ] 窄窗：`html.win-side .row-scroll` 自适应网格换行；`.chips.scroll` 折行；`.player-panel .ep-chips` 折行 + `max-height:128px; overflow-y:auto`；≤1140px 收窄搜索框与导航内边距。

### Task 4: 版本号 2.2.0

**文件：** `windows/package.json`、`windows/preload.js`、`windows/build.sh`、`windows/tools/patch-exe.mjs`（FileVersion/ProductVersion `2.2.0`，`setFileVersion(2,2,0,6)` / `setProductVersion(2,2,0,6)`）。

### Task 5: 验证（本机 Electron 壳 + CDP）

- [ ] `windows/node_modules/.bin/electron windows --no-sandbox --disable-gpu --remote-debugging-port=9334`（`web/config.js` 已有 appKey）。
- [ ] 非播放不回归（首页/筛选/搜索/我的、详情浮层、专题、收藏）。
- [ ] 进入播放：`.sw-root`、`html.win-side.side-playing`、`S.detail` 清空、`#detailHost` 空、左播放器起播、右栏推荐。
- [ ] 右栏：推荐→侧栏详情（左不断播）→切线路→点集换片→右栏回列表；频道 tab/子分类/排序/加载更多；搜索/空结果/清空；收藏进「我的」。
- [ ] 返回与导航（审查重点 1–4）；窄窗 1000×680 布局（审查重点 5）；截图核对。
- [ ] `windows/build.sh` 产出 `dist/幕间-2.2.0-windows-x64.zip`，检查 PE 版本与 zip 内 `web/side.css`。

### Task 6: 文档与提交

- [ ] `README.md`、`docs/关键信息-幕间.md`（Windows 2.2.0、新节、验证条、版本记录）；资料库《关键信息》覆盖同步。
- [ ] 本地 commit（不推 GitHub），追加 `.workbuddy/memory` 日志。
