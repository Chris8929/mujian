# Windows 版「侧栏版」同步设计

日期：2026-12-30 ｜ 适用：`windows/`（Electron 壳）+ `web/`（共享前端，仅 `html.win-side` 生效）｜ 目标版本：Windows 2.2.0

## 1. 目标

把 macOS 2.6.0–2.6.2 的「侧栏版」体验同步到 Windows 版：**播放时左侧固定播放器、右侧常驻「边看边找」栏**（推荐 / 频道 / 搜索 / 侧栏详情 / 直接换片），不离开播放也能一直找片换片；同时把 2.6.1 的窄窗口自适应修复（横向裁切、横滚条滚不动）落到 Windows 界面。不做小窗（用户已选：只做侧栏版）。

## 2. 现状与差距

- **macOS 2.6.x（Swift 原生，无代码可复用）**：
  - 2.6.0 拆同号变体「幕间·侧栏版」：左侧 86pt 图标导航；播放中左 `PlayerView` 停靠 + 右 372pt `BrowseSidebarView`（推荐/频道/搜索/侧栏详情 `SidebarDetailView`），点海报进侧栏详情，点集数/播放替换左侧会话并回列表；顶栏返回结束播放；无播放时与主版一致。
  - 2.6.1：去掉横向 `ScrollView`，卡片墙改自适应网格，标签 / 线路 / 选集条折行，选集超 128pt 纵向滚。
  - 2.6.2：小窗进度条（只属小窗版，**本次不同步**）。
- **Windows 2.1.1（Electron 37 + `web/`，与 Android 手机 / Android TV 共用同一套 `web/`）**：
  - 顶栏 `#topbar`（品牌 + 搜索框 + 导航：首页 / 筛选 / 搜索 / 我的），`#view` 内四个持久 `sec-pane`，`#overlay` 内 `#detailHost`（`.sheet-mask > .sheet` 详情浮层）与 `#playerHost`。
  - 桌面播放器（`renderPlayerHost` 非 AND_LITE / 非 TV 分支）：`<div class="player">` 全屏 `position:fixed` 覆盖整窗：`.player-head`（返回 + `#playerTitle/#playerSub`）+ `.player-stage`（`<video controls>` + `#playerStatus`）+ `.player-panel`（线路 / 清晰度 / 选集 chips，选集内联 `flex-wrap:nowrap;overflow-x:auto` 横滚）。
  - 播放入口：卡片 → `openDetail`（全局 `S.detail`）→ 「立即播放 / 选集」→ `openPlayer`；关闭播放 → 回到详情浮层（`renderDetailHost`）。
  - 横向滚动点：首页专题片单 `.row-scroll`（12 张横滚裁切）、首页频道条 / 频道页子分类 / 排序条 `.chips.scroll`、播放器选集条 nowrap。`.grid` 本身已是 `auto-fill minmax()` 自适应。
  - 平台门控先例：`AND_LITE`（`Api.platform==='android'` 且非 TV → `html.and-lite`）、`IS_TV`（UA `MujianTV` → `html.tv`）；Electron 以 `window.mujianElectron`（preload 暴露 `version/request`）识别。

## 3. 方案取舍

| 方案 | 结论 | 理由 |
| --- | --- | --- |
| 只做侧栏版（采用） | Windows 单包，播放即进入左右分栏 + 2.6.1 窄窗修复 | 用户选定；直接对应 mac「侧栏版」价值（同屏边看边找），改动集中在 `web/` 的 Windows 专属分支与 `windows/` 版本号 |
| 侧栏 + 小窗全对齐 mac | 否 | 小窗（可拖动浮窗 + 2.6.2 进度条）另需一套窗口状态与手势，工作量约双倍；Windows 已有系统画中画可兜底 |
| 只同步 bug 修复 | 否 | 用户明确要侧栏版 |

## 4. 设计

### 4.1 生效范围与开关

- `web/app.js` 顶部新增：`var WIN_SIDE = !!(window.mujianElectron) && !IS_TV;` → `document.documentElement.classList.add('win-side')`。仅在 Electron 桌面壳（Windows 包）生效；Android 手机、Android TV、普通浏览器均不触发（DOM/CSS/行为零变化）。
- 播放时再切 `html.win-side.side-playing`（由 `renderPlayerHost` / `closePlayer` 增删）。
- 新样式放 **新文件 `web/side.css`**（`index.html` 加一行 `<link>`；所有选择器以 `html.win-side` 开头，其它端加载无副作用）。
- 侧栏逻辑写在 `web/app.js` 内（同 TV 播放器 `tp*` 的做法，直接访问 `S`、`Api`、`cardHtml`、`openPlayer` 等内部函数），状态对象 `SB` 与 `sb*` 函数前缀。

### 4.2 播放中布局

顶栏保留在顶部（Windows 现有风格）；下方左右分栏：左播放器自适应，右栏固定 **372px**（与 mac 相同）。

```
┌────────────────────────────────────────────────────────────────────┐
│ 幕间  [搜索影片…]                      首页  筛选  搜索  我的        │  ← 保留原顶栏
├──────────────────────────────────────────────┬─────────────────────┤
│ ‹ 返回  片名  第03集 · 超清                   │ 边看边找             │
│ ┌──────────────────────────────────────────┐ │ [搜索想看的影片…]    │
│ │                                          │ │ (推荐)(电影)(剧集)… │
│ │            播放画面 <video controls>      │ │ ┌───┐┌───┐┌───┐   │
│ │                                          │ │ │海报││海报││海报│   │
│ └──────────────────────────────────────────┘ │ └───┘└───┘└───┘   │
│ 线路   [一起看APP][WJ][…]  （折行）            │ ┌───┐┌───┐┌───┐   │
│ 清晰度 [超清][标清]                           │ │海报││海报││海报│   │
│ 选集   [01][02][03][04]…（折行，纵向滚）       │ └───┘└───┘└───┘   │
│                                              │ …滚到底自动加载更多 │
└──────────────────────────────────────────────┴─────────────────────┘
```

DOM/布局要点：

- `renderPlayerHost()` 在 `WIN_SIDE && p` 时输出：`.sw-root > (.sw-left > 现有 .player 结构) + (aside#sideBrowse.sw-right > sbRender 结果)`，写入 `#playerHost`。
- `html.win-side.side-playing`：`html,body{height:100%;overflow:hidden}`；`body{display:flex;flex-direction:column}`；`#topbar{flex:0 0 auto}`；`#view,#tabbar{display:none}`；`#overlay{flex:1 1 auto;min-height:0;display:flex}`；`#detailHost,#topicHost{display:none}`；`#playerHost{flex:1;min-width:0;display:flex}`；`.sw-root{flex:1;min-width:0;min-height:0;display:flex}`；`.player` 改 `position:static;flex:1;min-height:0`。
- 左栏 `.sw-left{flex:1 1 auto;min-width:0;display:flex;flex-direction:column}`；右栏 `.sw-right{flex:0 0 372px;width:372px;min-height:0;overflow-y:auto;border-left:1px solid var(--stroke);background:var(--bg-soft);display:flex;flex-direction:column}`。
- 左栏内：`.player-head` 原为 `position:absolute` 悬浮在画面上；win-side 下改 **`position:static` 独立标题行**（`flex:0 0 auto`，底色 `#0b1526`、底边线，返回 + 片名 + `#playerSub` 集数·清晰度），不覆盖画面；`.player-stage` 自适应（`video` 保持 `width/height 100%` + 原生 controls + `#playerStatus` 加载/错误覆盖层）；`.player-panel` 保留在左栏底部（`max-height:40vh;overflow-y:auto`），线路/清晰度 chips 折行，选集改 `.ep-chips`（见 4.6）。
- 顶栏 `#topSearch`、导航、品牌保持原功能。

### 4.3 进入与退出播放（主流程整合）

- `openPlayer(lineIdx, epIdx)`（主详情点「立即播放 / 选集 / 线路」入口）保持创建 `S.player` 不变；新增 WIN_SIDE 收尾：记录主列表滚动位置 `SB.mainScroll = window.scrollY`；清空全局详情（`S.detail.vodId=0; S.detail.data=null; S.detail.cover=''`）并 `renderDetailHost()` 清掉 `#detailHost` 里的 `.sheet-mask` DOM（否则退出分栏后会残留在主界面上）；重置右栏到「推荐」列表；`renderPlayerHost()` 渲染分栏并加 `side-playing`。
- `closePlayer()`：现有清理（`recordHistory`、`destroyHls`、清 `#playerHost`）+ WIN_SIDE：移除 `side-playing`、`sbTeardown()`、`renderDetailHost()` 防御性清空详情 DOM、`requestAnimationFrame` 后 `window.scrollTo(0, SB.mainScroll)` 恢复主列表滚动位置（`side-playing` 下 `#view` 隐藏 + `body overflow:hidden` 会把窗口滚动钳为 0，必须恢复）。因此 `player-back` 的 `closePlayer(); renderDetailHost();` 在 WIN_SIDE 下自然回到主界面原栏目（详情已清空）——对齐 mac「播放开始即收起详情、返回一步回列表」。
- 顶栏导航（`go(section)`，含首页/筛选/搜索/我的）与顶栏搜索提交（`submitSearch` / `M.searchTop`）：WIN_SIDE 且 `S.player` 时先 `closePlayer()` 再切栏目——对齐 mac 侧栏版「播放中点导航 = 结束播放并切栏目」。**`go()` 的停播钩子放在最前**（在 `if (S.section === 'home' && section === 'home') { render(); return; }` 提前返回之前），否则播放中点「首页」不会停播。
- 左侧「返回」按钮 / Esc / `M.back()`：WIN_SIDE 且 `S.player` → 直接 `closePlayer()`（回主界面原栏目），与 ESC 现有 `if (S.player) { closePlayer(); renderDetailHost(); }` 一致；右栏自身的详情/搜索返回由右栏控件负责（4.4），不占 Esc。
- `renderDetailHost()`：WIN_SIDE 下 `side-playing` 时不渲染（`S.detail` 已清空，自然为空；再加防御判断）。

### 4.4 右侧「边看边找」栏（`#sideBrowse`）

状态对象 `SB`（独立于全局 `S.detail / S.search / S.channel`，互不干扰）：

```
SB = {
  view: 'list' | 'detail',
  tab: 0,                       // 0 = 推荐；>0 = channelId
  channel: {},                  // cid -> { inited, loading, loadingMore, children, childId, sort, items, nextVal, hasNext, error }
  search: { active, field, keyword, items, pageNo, hasNext, loading, loadingMore, error },
  detail: { vodId, data, loading, error, lineIdx, epIdx, introOpen },
  scroll: {},                   // 'list:tab' / 'search:kw' / 'detail' -> scrollTop
  reqSeq: {}                    // 每类请求序号，过期响应丢弃
}
```

**列表态（`view='list'`）**
- 顶部：标题「边看边找」+ 搜索输入框 `#sbSearch`（placeholder「搜索想看的影片…」；回车 → 搜索；输入框清空或点清空 ✕ → 退出搜索回推荐）。
  - 提交搜索时调 `addSearchHistory(kw)` 写入共享搜索历史（顶栏 / 搜索页可见）；侧栏自身状态与结果仍独立在 `SB.search`。
  - `#sbSearch` 聚焦时按 Esc 由输入框自己消费并 `stopPropagation`：搜索激活则清空并退出搜索回列表；未激活且为空则仅 blur——不直接停播。其它位置按 Esc 才走停播。
- 分类 chips（可折行）：`推荐`（`tab=0`）+ `S.channels` 各频道名（`tab=channelId`）。
- 推荐：`S.hot.hotVodList`（启动已加载）3 列海报网格（`sbCardHtml` = `cardHtml(v, undefined, 'sb-card')`）。
- 频道：复用现有频道数据接口（`Api.childList`、`Api.queryNow(conds, sort, nextVal, 21)`，字段与 `loadChannel` 一致）：子分类 chips（全部 + 子频道）+ 排序 chips（最新/人气/评分/热搜）+ 3 列网格 + 触底自动加载更多（`#sideBrowse` scroll 距底 < 120px 且 `hasNext && !loadingMore`）+ 底部「加载更多」按钮兜底；每类请求带序号防串台。
- 空/加载/错误态复用 `loadingHtml` / `errorHtml`（重试 act：`sb-retry-ch`）。

**搜索态（`S.search.active`）**
- 独立于 `S.search`：`Api.search(keyword, pageNo, 21)` 分页；`#sideBrowse` 顶部输入框显示关键词；结果 3 列网格 + 触底加载更多；无结果「没有找到相关影片」；清空输入回列表态。

**侧栏详情（`view='detail'`）**
- 点海报/搜索结果 → `sbOpenDetail(vodId, cover)`：`Api.vodDetail(vodId)`（带序号防过期）；**不写 `S.detail`**，不遮左播放。
- 布局（紧凑单栏，跟 mac `SidebarDetailView` 对齐）：
  - 顶行 `‹ 返回列表` 按钮（回列表并恢复进入前的滚动位置）；
  - 海报 + 片名 + 评分/年份/地区/更集 + 收藏按钮（复用抽出的 `toggleFavorite(v)`，写 `S.favorites` 同主详情格式；按钮文字随状态切换）；
  - 简介 4 行截断 + 「展开/收起」（`introrOpen`）；
  - 线路 chips（`sb-line`，切换 `detail.lineIdx` 并重置 `epIdx=0`）；
  - 选集网格 `.ep-grid`（`sb-ep`，选中项高亮）；
  - 主按钮「播放 第N集」（`sb-go`，取当前 `lineIdx/epIdx`）；
  - 无剧集时禁用并提示「该线路暂无剧集」。
- 点任意集 / 主按钮 → `sbPlay()`：换片（4.5），**右栏自动回列表态**（保留原 tab / 已加载 items / 滚动记录）。

**换片 `sbPlay(v, lineIdx, epIdx)`**（`v` 为侧栏详情 `vodDetail` 数据）
- 校验线路有 `epList`；构造与 `openPlayer` 同形的 `S.player`：`{ vod: { vodId, vodName, coverImg, score, remark, flags }, lines: v.playerList, lineIdx, epIdx, status:'正在解析播放地址…', error:null, refIdx:0, token:++playToken }`。
- 若已有 `S.player`：先 `recordHistory(old.vod)`、`destroyHls()`（不断 `side-playing` 类，直接替换会话）。
- `SB.view='list'`、清 `SB.detail` → `renderPlayerHost()` 重建 `.sw-root`（新 `<video>`，右栏按 SB 重新渲染）→ `resolveAndPlay()`。

### 4.5 收藏与状态复用

- 从 `detail-fav` 抽 `toggleFavorite(v)`：已收藏 → 移除并 toast「已取消收藏」；未收藏 → 按现有字段拼装 push 并 toast「已收藏」；`save(KEY.favorites)`；返回最新是否已收藏。主详情与侧栏详情共用。
- 侧栏所有状态只在 `SB`；`S.detail / S.search / S.channel / S.topic` 不被侧栏写入。

### 4.6 2.6.1 窄窗口自适应（仅 `html.win-side`）

- 首页专题片单：`html.win-side .row-scroll` 变自适应网格（`display:grid; grid-template-columns:repeat(auto-fill,minmax(118px,1fr))`，≥900px 宽 `minmax(148px,1fr)`；`.row-scroll .card{flex:initial;min-width:0}`）——12 张卡片自动换行，不再横向裁切。
- 频道条 / 子分类 / 排序条：`html.win-side .chips.scroll { flex-wrap: wrap; overflow-x: visible; }`——全部折行可见（与 mac 2.6.1 一致）。
- 播放器选集：`playerPanelHtml` 的选集 chips 改用类 `ep-chips`（去掉内联 nowrap/overflow）：默认样式保持原 nowrap 横滚不动其他端；`html.win-side .player-panel .ep-chips { flex-wrap: wrap; max-height: 128px; overflow-y: auto; overflow-x: hidden; }`（对齐 mac 选集超 128pt 纵向滚）。
- 侧栏网格 `.sb-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px 10px }`（固定 3 列，与 mac 一致）。
- 顶栏窄窗（1000px 最小宽）：≤1120px 时收窄搜索框 `max-width`、收紧导航按钮内边距，避免挤压换行；右栏固定 372，左区自适应（video `object-fit:contain` 自然黑边）。

### 4.7 版本与打包（Windows 2.2.0）

- `windows/package.json` version `2.2.0`；`windows/preload.js` 默认 version `2.2.0`；`windows/build.sh` `VERSION="2.2.0"`；`windows/tools/patch-exe.mjs` FileVersion/ProductVersion `2.2.0`、四段 `2,2,0,6`。
- 产物：`dist/幕间-2.2.0-windows-x64.zip`（构建命令不变，appKey 只注入产物内 `web/config.js`）。
- 界面版本号：我的页读 `mujianElectron.version` → `v2.2.0`。

## 5. 我的决定（可直接纠正）

1. **单包不拆变体**：Windows 只有一个界面；播放即进入侧栏分栏，无播放时与现版一致（不另出「侧栏版」第二个 zip）。
2. **保留 Windows 顶栏**（不改 86px 左侧图标导航）：顶栏导航、搜索框仍是全局入口；播放中点导航/搜索提交 = 结束播放并切过去（对齐 mac 侧栏版左导航语义）。
3. **右栏固定 372px**（与 mac 相同），左播放器自适应；窗口最小 1000×680 不变。
4. **返回语义**：左栏「返回」/ Esc（不在 `#sbSearch` 内时）/ `M.back()` 一律结束播放回主界面原栏目（不回详情，并恢复主列表滚动位置）；右栏详情自带「‹ 返回列表」、搜索靠清空退出（`#sbSearch` 内 Esc 只清空搜索）。每次重新进入播放右栏回「推荐」。
5. **左栏标题行独立占位**：`.player-head` 在 `win-side` 下改静态行（不悬浮画面）；侧栏搜索提交写入共享搜索历史。
6. **不写 `S.detail`**：播放即收起详情浮层，详情数据只在 `SB.detail`。
7. **小窗、2.6.2 进度条、左侧 86px 图标导航、系统 PiP 本次不做**；Android / TV 行为不变。

## 6. 涉及文件

- `web/app.js`：`WIN_SIDE` 与 `win-side` 类；`cardHtml` 增加可选 `act` 参数；`toggleFavorite` 抽出；`openPlayer` / `closePlayer` / `go` / `submitSearch` / `M.back` / `renderPlayerHost` / `playerPanelHtml` / 点击委托与 Esc 分支的 WIN_SIDE 整合；新增 `SB` 与 `sb*` 侧栏代码块（渲染、请求、触底加载、换片、事件）。
- `web/side.css`（新增）：`html.win-side` 分栏布局、右栏样式、窄窗自适应覆盖、`@keyframes`。
- `web/index.html`：引入 `side.css`。
- `windows/package.json`、`windows/preload.js`、`windows/build.sh`、`windows/tools/patch-exe.mjs`：版本 2.2.0。
- 文档：`README.md`、`docs/关键信息-幕间.md`（Windows 2.2.0、6.x 新节、版本记录、验证条）；资料库《关键信息》同步。

## 7. 非目标

- 不做小窗 / 进度条 / 独立系统窗口 / 系统 PiP；不做多片同时播放；不改解析、选线、签名与接口；不改 Android / Android TV / macOS 代码与 `tv.js` / `tv.css` / `tvsource.js`；不动 `#view` 的持久分栏结构（播放时仅隐藏）。

## 8. 验证

本机 macOS 用 `windows/node_modules/.bin/electron` 跑 Electron 壳（`--no-sandbox --disable-gpu`，临时写入被 gitignore 的 `web/config.js` 取自 `.secrets/appkey.txt`），CDP 远程调试取 DOM 断言 + 截图；真机 Windows 未测照实写。

1. **非播放不回归**：首页 / 筛选 / 搜索 / 我的、详情浮层、专题、收藏、历史与改前一致。
2. **进入播放**：卡片 → 详情 → 立即播放（及选集/线路入口）→ `.sw-root` 出现、`html.win-side.side-playing`、详情清空、左播放器（返回/片名/集数·清晰度/画面/线路·清晰度·选集）起播；右栏显示「边看边找」推荐 3 列网格。
3. **右栏推荐换片**：点海报 → 侧栏详情（左播放不断）→ 切线路 → 点第 N 集 → 左侧解析并播放新片、右栏回列表（tab/滚动保持）。
4. **右栏频道**：切频道 chip → 子分类/排序 → 网格与触底加载更多；加载失败重试路径可触发。
5. **右栏搜索**：输入回车 → 结果网格 → 点结果进侧栏详情 → 换片；清空输入回列表；无结果文案。
6. **返回与导航**：左「返回」、Esc、`M.back()` 均结束播放回原栏目（不重开详情）；播放中点顶栏「筛选/搜索/我的/首页」= 结束播放并切栏目；顶栏搜索提交同；播放中右栏换片后左「返回」仍回进入播放前的栏目。
7. **收藏**：侧栏详情收藏/取消写入 `S.favorites`，「我的」页可见。
8. **窄窗 1000×680**：首页专题片单完整换行不裁；频道条/子分类/排序条折行；播放器选集条折行且纵向可滚；侧栏 372 不溢出，左播放器 16:9 完整。
9. **隔离**：`AND_LITE` / `IS_TV` 分支未触发；`node --check web/app.js` 通过；`windows/build.sh` 重出 `dist/幕间-2.2.0-windows-x64.zip`，PE FileVersion 2.2.0。
