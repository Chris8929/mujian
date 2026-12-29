# macOS 播放小窗（边播边逛）设计

日期：2026-12-29 ｜ 适用：`macos/`（SwiftUI 原生版，主版本「幕间」）｜ 版本：macOS 2.6.2（与侧栏版同号）

## 1. 现状与问题

- 播放时 `PlayerView` 是 `ContentView` 最上层的全屏黑底浮层，盖住侧栏与列表，只能点左上角「返回」。
- 点「返回」只把 `app.player` 置 nil，`app.detailVod` 仍在，底下还盖着详情弹层，要再关一次才能回到列表——播放中无法浏览其他影片，且要退两次。

## 2. 目标

播放时可以不离开当前播放：播放画面缩成 App 内可拖动小窗，主界面恢复可滚动 / 筛选 / 搜索 / 打开其他影片详情，点另一部影片直接切换播放，无需先返回。

## 3. 非目标

- 不做多部影片同时播放、不做独立系统窗口（只用 App 内浮窗 + 保留 AVPlayerView 自带画中画按钮）。
- 不动 Windows / Android / Android TV / Web 端，不改解析与选线逻辑。

## 4. 方案取舍

| 方案 | 结论 | 理由 |
| --- | --- | --- |
| 小窗边播边逛（采用） | App 内浮动迷你播放器，同实例切换布局不断播 | 符合「边播边找片」；改动集中在 `PlayerView` 与 `AppState`，不碰解析链路 |
| 播放/列表左右分栏 | 否 | 播放画面被迫变小且常驻占屏，窗口窄时拥挤 |
| 只修返回路径 | 否 | 仍不能在播放时浏览 |

## 5. 设计

### 5.1 状态（`AppState` / `Store.swift`）

- 新增 `@Published var playerMini: Bool = false`：false 全屏，true 小窗。
- 新增 `@Published var miniOrigin: CGPoint? = nil`：小窗左上角在窗口内的坐标，nil 表示默认位置（内容区右下角留 24pt 边距）。
- `startPlay(...)`：`detailVod = nil`（启动播放即收起详情）；`playerMini` 保持当前值（全屏点的播放仍全屏；小窗里点另一部仍小窗续播）；`player = PlaySession(...)`。
- `player = nil` 时把 `playerMini` 复位为 false。

### 5.2 播放器两种形态（`PlayerView.swift`）

同一个 `PlayerView` 实例、同一个 `AVPlayer`，只按 `app.playerMini` 改用不同布局，切换时视图不销毁、不断播：

- **全屏**：保持现状（黑色背景 + 顶栏 + 画面 + 线路/选集面板）。顶栏右侧新增「小窗」按钮（`pip.enter`）→ `app.playerMini = true`。
- **小窗**：
  - 尺寸：宽为窗口宽的 34%，钳制在 320–460pt，画面 16:9；整体约 宽 ×（高 × 9/16 + 32pt 控制条）。
  - 外观：圆角 12、细描边、投影，控制条高 34pt：拖动柄 + 播放/暂停（约 22pt 圆钮）+ 影片名单行截断 +「放大」（`pip.exit` 回全屏）+「关闭」（`xmark` 停播并销毁）。**小窗内 `AVPlayerView.controlsStyle = .none`**，不使用原生悬浮进度条（小尺寸下会占掉近半小窗）；点击画面切换播放/暂停。
  - 进度条（2.6.2 新增）：叠在画面底部的细进度条——轨道 3pt 高、贯穿小窗全宽（轨道底色白 32%，已播部分 `Theme.accent`），视觉上方加 22pt 渐变遮罩保证亮画面下也看得清；命中区为整条 22pt 高。点击任意位置跳转、按住左右拖动实时跳转（`PlayerModel.seek(toFraction:)`，`AVPlayer.seek` 精确到零容差）；拖动时显示 9pt 圆形滑块，并在条上方居中弹出 `当前时间 / 总时长` 时间气泡；松手后跟随实际播放进度。进度由 `PlayerModel` 用 `addPeriodicTimeObserver`（0.25s，主队列）驱动 `currentTime` / `duration`，`stop()` 时移除观察者。
  - 拖动：按住控制条或画面（进度条区域除外）拖动窗口，位置钳制在窗口内并写回 `app.miniOrigin`；窗口缩放时重新钳制。进度条作为画面层的 overlay 单独接管手势，不会带动窗口。
  - 层级：位于 `DetailOverlay` / `TopicSheet` 之上、`Toast` 之下；小窗自身以外的区域不拦截点击，主界面可正常操作。
  - 小窗内点击画面播放/暂停由本控件接管，不走 AVPlayerView 自带控制条。

### 5.3 切换播放与返回

- `ContentView` 中 `PlayerView(session:)` 加 `.id(session.id)`：在小窗里点另一部影片「立即播放/选线路/选集」时，`PlaySession` 换新、`PlayerModel` 重建并解析新片，`playerMini` 仍是 true，小窗直接换片续播，不跳回全屏。
- 全屏「返回」：`app.player = nil`，因 `startPlay` 已清 `detailVod`，一步直接回到列表（修复原来要退两次的问题）。
- 小窗「关闭」：同 `app.player = nil`；小窗「放大」：`app.playerMini = false`。
- 详情里点遮罩/关闭：只收详情，不影响小窗播放。

### 5.4 系统画中画

`PlayerSurface` 的 `AVPlayerView` 设 `allowsPictureInPicturePlayback = true`，保留系统画中画按钮；不做额外接管。

## 6. 涉及文件

- `macos/Sources/Store.swift`：`playerMini`、`miniOrigin`、`startPlay` 清理 `detailVod`、`player=nil` 复位。
- `macos/Sources/ContentView.swift`：`PlayerView` 加 `.id(session.id)`，小窗时不再整窗遮挡（由 `PlayerView` 自适应）。
- `macos/Sources/PlayerView.swift`：全屏/小窗两套布局、拖动与位置钳制、顶栏「小窗」按钮、小窗控制条。
- `macos/Resources/Info.plist` / `macos/build.sh`：版本升到 2.2.0。
- 文档：`README.md`、`docs/关键信息-幕间.md`（macOS 段与版本记录）。

## 7. 验证

- `macos/build.sh` 重出 `dist/幕间.app` 并安装 `/Applications/幕间.app`。
- 实机（本机窗口）验证：播放 → 切小窗不断播；拖动、边界钳制、窗口缩放；小窗时滚首页 / 切筛选 / 搜索 / 开另一部详情 → 「立即播放」小窗直接换片；全屏返回一步回列表；放大回全屏；关闭停播；系统 PiP 按钮可用；原有详情、选集、我的、历史回归。

## 8. 留给实现的决定

- 小窗默认尺寸与圆角/阴影具体数值按现有主题微调。
- 拖动用 SwiftUI `DragGesture` 实现，不引入 `NSWindow`。
- 不持久化小窗位置到磁盘（重启回默认位置）。
