# macOS「暮见·侧栏版」设计（同号变体）

日期：2026-12-29 ｜ 适用：`macos/` ｜ 版本：2.6.0（与主版本「暮见」同号）

## 1. 目标

主版本用「小窗边播边逛」；另出一个独立安装的同号变体「暮见·侧栏版」，采用**播放 / 找片左右分栏**：窗口左侧固定播放画面，右侧常驻「边看边找」栏，播放时也能一直浏览、搜索、看其他影片详情并直接换片，全程不离开播放。

## 2. 形态

- 无播放时与主版本完全一致：左侧导航（86pt）+ 首页 / 筛选 / 搜索 / 我的；详情弹层照旧。
- 播放中（`app.player != nil`）：
  - 左：`PlayerView` 停靠在主区域（顶栏含返回、片名/线路/集数、「右侧可边看边找」提示、收起选集；画面 + 线路/选集面板）。点击「返回」结束播放回到原栏目。
  - 右：`BrowseSidebarView` 固定 372pt，背景 `Theme.bgSoft`。
- 左侧导航保留；播放中点击导航项 = 结束播放并切到该栏目。
- 侧栏底部与「我的」页显示「侧栏版」标识，窗口标题与 App 名均为「暮见·侧栏版」。

## 3. 右侧「边看边找」栏

- 顶部：标题 + 搜索框（回车搜索，清空退出搜索）。
- 列表态：
  - 分类 chips：「推荐」（`app.hotVods`，3 列海报）+ `app.channels` 各频道（复用 `ChannelModel`：子分类 + 排序 + 无限滚动，3 列海报）。
  - 搜索结果：`SidebarSearchModel` 独立分页（不使用全局 `SearchModel`，不干扰搜索页）。
  - 点任意海报 → 进入侧栏详情。
- 侧栏详情 `SidebarDetailView`（不遮挡左侧播放）：
  - 返回列表、海报、片名、评分/年份/地区/更集、收藏、4 行简介；
  - 线路 chips、选集网格（≤1 集时单个「立即播放」）、「播放 第 N 集」主按钮；
  - 点任意集 / 播放按钮：`app.startPlay(...)` 替换左侧会话（`PlayerView` 以 `.id(session.id)` 重建 `PlayerModel` 解析新片），右栏自动回到列表。

## 4. 实现要点

- 同一份源码、同一次 `swiftc` 编译；`macos/build.sh` 以 Info.plist 区分两个 bundle：
  - `暮见.app`：`CFBundleIdentifier=app.mujian.mac`、可执行 `MuJian`、`MujianVariant=mini`。
  - `暮见·侧栏版.app`：`CFBundleIdentifier=app.mujian.mac.sidebar`、可执行 `MuJianSidebar`、`MujianVariant=sidebar`。
- `AppInfo.variant / isSidebar` 控制 `ContentView` 与 `PlayerView` 分支；`AppInfo.defaults` 让侧栏版与主版本共用 `app.mujian.mac` 的用户偏好域（历史 / 收藏 / 搜索历史互通）。
- 主版本的 `playerMini` / `miniOrigin` 逻辑在侧栏版不参与布局。
- 侧栏详情不写入 `app.detailVod`，所以不会出现全窗口详情遮罩盖住播放器的情况。

## 5. 涉及文件

- `macos/Sources/SidebarBrowse.swift`（新增）：`BrowseSidebarView`、`SidebarDetailView`、`SidebarChannelGrid`、`SidebarSearchModel`。
- `macos/Sources/ContentView.swift`：就绪态按变体切分栏布局；导航点击在侧栏版播放中先停播；侧栏版版本标识。
- `macos/Sources/PlayerView.swift`：侧栏版停靠布局；小窗版紧凑控制条（`controlsStyle = .none`、点击画面播放/暂停、播放/暂停按钮）。
- `macos/Sources/Store.swift`：`playerMini` / `miniOrigin`、`startPlay` 自动收起详情。
- `macos/Sources/MineView.swift`：`AppInfo.variant / isSidebar / defaults` 与文案；`App.swift` 窗口标题；`Resources/Info.plist`、`build.sh` 双产物。

## 6. 验证

- 主版本：全屏 → 小窗（不断播、无大进度条）、悬停无原生控件、拖动、点画面暂停/播放、小窗下点其他影片详情并「立即播放」换片、放大回全屏、全屏返回一步回列表。
- 侧栏版：启动即左侧停靠 + 右侧推荐网格；点海报进侧栏详情；点选集/播放左侧立刻换片且右栏回到列表；切分类加载子分类/排序/网格；返回退出播放回首页；左导航播放中点按会停播并切栏目。
