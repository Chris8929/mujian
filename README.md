# 幕间 · MuJian

> 好戏，这就开场。

「幕间」是一个多端影视聚合客户端：**macOS 原生（SwiftUI + AVPlayer）**、**Windows（Electron）**、**Android 手机 / Android TV（WebView + 原生 HTTP 桥）** 同源，界面统一为深色剧场风，主打三件事：**无广告、免登录、记录只存本机**。

本项目是个人自用的学习型重写：接口协议与后端服务均属于第三方，本项目只提供客户端实现，不提供任何片源、不搭建服务端、不收集任何用户数据。

---

## 功能

- **首页**：频道标签（推荐 / 短剧 /  Netflix / 电影 / 电视剧 / 动漫 / 综艺 / 高清韩剧 / 体育 …）+ 热门推荐 + 专题片单横滑（可点「更多」看全部）
- **频道页**：子分类 + 排序（最新 / 人气 / 评分 / 热搜）+ 无限加载
- **筛选**：频道 / 地区 / 年份 / 排序组合查找
- **搜索**：搜索历史、大家都在搜、热门频道；结果分页
- **详情**：海报、评分、标签、简介展开、导演/主演；多线路切换、选集、猜你喜欢换一批、本地收藏
- **电视版**：独立的 Android TV 应用（包名 `app.mujian.tv`，`LEANBACK_LAUNCHER` + 320×180 banner + 十尺大字号界面）；遥控器方向键做空间焦点导航（自动滚动到焦点），确定键点击 / 播放暂停，左右键快进快退 10 秒，返回键逐层退出；顶栏含「TV」标签，进入即全屏「看电视」界面（顶栏/底栏收起隐藏）：上下键换台、左右键换片源（备线）、菜单键/确定键调出频道菜单、返回键确认是否返回影视页；频道菜单左侧按分类展示自定义 M3U 信号源里的直播频道（同分类同名频道多条地址自动归并为备线），右侧小窗对焦点停留的频道约 0.8s 后自动静音预览；「⚙ 设置」可修改信号源、选择启动优先级（影视优先 / TV 优先）；
- **播放**：macOS AVPlayerView / Windows hls.js + `<video>` / Android 与 Android TV hls.js + `<video>`（分片经自定义 loader 走原生 HTTP 桥，避开 WebView 直连的 IPv6 超时）；
  自动从 HLS 主清单里**挑选 H.264（avc1）最高画质变体**，规避 macOS 与部分 WebView 无法解码 HEVC-in-TS 的问题；
  播放失败自动退其它清晰度、再退线路自带地址
- **我的**：观看历史、我的收藏（全部仅存本机 `localStorage` / `UserDefaults`，支持移出、清空）
- **已剔除**：开屏/横幅/暂停/详情页广告、登录注册与游客限制、VIP 点播筛选、游戏中心、独家大瓜等社区入口

## 目录结构

```
mujian/
├─ macos/               macOS 原生版（SwiftUI，无 Xcode 工程、无第三方依赖）
│   ├─ Sources/*.swift  界面 + 数据 + 播放器（HlsPicker 选路）
│   ├─ Resources/       Info.plist / AppIcon.icns / Logo.png
│   └─ build.sh         swiftc → dist/幕间.app → zip
├─ web/                 各端共享的 Web 客户端（Windows / Android / Android TV 的界面本体）
│   ├─ index.html  style.css  app.js
│   ├─ tv.css  tv.js    仅电视版生效：十尺样式 + 遥控器空间焦点导航（UA 含 MujianTV 时启用）
│   ├─ api.js           签名、多线路对冲、HLS 主清单选路
│   ├─ vendor/          hls.js、spark-md5（随仓库分发）
│   ├─ assets/logo.png
│   └─ config.example.js  → 复制为 config.js 填 appKey（已被 gitignore）
├─ windows/             Electron 壳
│   ├─ main.js          主进程：窗口 + HTTP 代发（Node https）
│   ├─ preload.js       contextBridge 暴露 mujianElectron.request / version
│   ├─ build.sh         下载 Electron 官方 win32-x64 → 组装 → resedit 改图标/版本 → zip
│   └─ tools/patch-exe.mjs  PE 资源改写（纯 JS，不需要 Wine）
├─ android/             Android 手机壳（Java，无 Gradle，包名 app.mujian.android）
│   ├─ src/…/MainActivity.java  WebView + AndroidBridge 异步 HTTP 桥
│   ├─ res/  AndroidManifest.xml
│   └─ build.sh         aapt2 + javac + d8 + zipalign + apksigner
├─ androidtv/           Android TV 壳（包名 app.mujian.tv，LEANBACK_LAUNCHER + banner）
│   ├─ src/…/tv/MainActivity.java  拦截遥控器方向/确定/媒体键 → __mujianRemote()，输入时按键直通输入法
│   ├─ res/drawable-xhdpi/banner.png  320×180 电视横幅
│   └─ build.sh         同手机版的工具链，产物 dist/幕间-2.4.0-android-tv.apk
├─ docs/关键信息-幕间.md  协议/签名/接口清单/版本记录
└─ .secrets/            本地密钥（被 gitignore，不入库）
```

## 工作原理（速览）

- **接口**：全部 `POST` JSON，公共参数 + 业务参数 + `sign`。
  `sign = md5(按 key 升序的 "k=v" 用 & 连接（跳过 sign 与空值） + "&appKey=" + appKey)`。
- **线路池**：后端无固定域名，内置 14 条候选线路；每次请求同时向最多 5 条（上次可用优先）发起，取最先成功者并记住。
  服务端 gzip 路径极慢（常 >20s 超时），三端统一带 `Accept-Encoding: identity`。
- **播放链路**：`vodInfo/index` → 选线路/剧集 → `epDetail(vodEpId)` 取可用清晰度 → `playUrl(epId, vodResolution)` 拿 `index.m3u8`
  → `preferH264` 解析主清单挑 `avc1` 最高画质变体 → 交给播放器（Windows / Android 用 hls.js，Android 的分片与密钥请求由 `AndroidBridgeLoader` 走原生桥；macOS 用 AVPlayer）。
- **appKey 不在仓库里**：源码与仓库均不含 appKey。构建时从本地 `.secrets/appkey.txt`（或环境变量 `MUJIAN_APPKEY`）读取，
  分别注入 macOS 产物的 Info.plist、Windows/Android 的 `web/config.js`。没有它三端都只能停在「无法连接到服务」，这是有意为之。

## 构建

### 0. 准备（所有平台通用）

```sh
git clone https://github.com/Chris8929/mujian.git && cd mujian
mkdir -p .secrets && printf '%s' '<你的appKey>' > .secrets/appkey.txt
```

### 1. macOS（macOS 13+ / arm64，Xcode 命令行工具）

```sh
cd macos && ./build.sh
# 产物：dist/幕间.app、dist/幕间-2.1.1-macOS-arm64.zip
cp -R ../dist/幕间.app /Applications/ && open /Applications/幕间.app
```

### 2. Windows（x64）

```sh
cd windows && ./build.sh
# 产物：dist/幕间-2.1.1-windows-x64.zip（解压后双击 幕间.exe）
```

- 脚本可在 macOS/Linux/Windows 上直接出 Windows 包：拉取 Electron 官方 `win32-x64` 预编译包，把 `electron.exe` 改名 `幕间.exe`，
  配置写入 `resources/app`，再用纯 JS 的 `resedit` 改 PE 图标与版本信息，最后用 Python `zipfile` 打包（UTF-8 文件名）。
- 开发调试：`cd windows && npm i && npx electron .`（本机沙盒里跑可加 `--no-sandbox`）。

### 3. Android（API 24+，无需 Gradle / Android Studio 工程）

需要：JDK 17+、Android SDK（`build-tools` 与 `platforms/android-34`）。

```sh
cd android && ./build.sh
# 产物：dist/幕间-2.1.1-android.apk
adb install -r ../dist/幕间-2.1.1-android.apk
```

- 首次运行会在 `.secrets/` 生成自用签名 keystore（`android.keystore` 与口令 `android.pass`），换机器请保留或重新生成（重签需卸载旧包）。
- 构建全靠 Android SDK 命令行工具：`aapt2 compile/link → javac → d8 → zip classes.dex → zipalign → apksigner`。

### 4. Android TV（API 24+，独立电视版）

```sh
cd androidtv && ./build.sh
# 产物：dist/幕间-2.4.0-android-tv.apk（与手机版包名不同，可同时安装；共用同一套签名证书）
adb install -r ../dist/幕间-2.4.0-android-tv.apk
```

- 视觉：参照 Apple HIG / tvOS 深色界面的十尺 UI —— 深色底 + 圆角分组面板 + 胶囊分段导航 + 半透明材质顶栏（旧内核自动回退实色）；焦点卡片放大 1.055 倍并带青色光环；启动固定进首页。
- 焦点：`web/tv.js` 的焦点引擎给每个控件算语义键（`data-act/g/v/t/i/id` 等），视图重绘（选标签、换频道、排序）后按语义键把焦点还原到同一个控件；顶栏「首页 / 筛选 / 搜索 / 我的」焦点一到就自动切页，不用再按确定，且在顶栏内左右移动只走顶栏控件。
- 筛选页：左右两列，左栏为「频道 / 类型 / 地区 / 年份 / 排序」标签面板（标题与标签加大加粗，类型已命名并纳入查询条件 `channelChildTypeId`），「类型 / 地区 / 年份 / 排序」每组标题旁有「收起 / 展开」按钮且默认全部收起（只保留当前选中标签以腾出列表空间）；右栏显示过滤后的影片网格并在右上角提供整栏「收起 / 展开筛选」；选择标签只刷新右栏结果，左栏原位不动、不跳滚动、焦点留在原标签；遥控器按「下」可经过分组「收起 / 展开」按钮，按「上」按 y 轴最近直接落到上一行标签、不跳回该按钮。
- 首页：电视版去掉「推荐 / 短剧 / …」整排频道标签，首屏直接是热门推荐与专题；焦点环用 `box-shadow` 并沿用控件自身圆角，胶囊按钮、圆形关闭、集数方块各与自身形状一致。
- 上下导航：按 y 轴距离优先选离当前位置最近的下一行标签，同一水平带内再按横向最近定落点，且优先在同一区域容器（筛选左栏 / 结果区 / 顶栏等）内移动。
- 焦点过渡：封面光环由独立层淡入、海报 0.3s 弹簧缓动；仅焦点越出安全区时平滑滚动，同排换封面页面不跳动。
- 顶栏可达：滚动按 72px 固定顶栏安全区（上方留 98px）计算，焦点内容不被顶栏压住；从内容区按「上」回到顶栏当前栏目按钮，不会误切页。
- 性能：单次按键复用几何读数、先读后写避免强制重排、四栏目持久 DOM（切页只切显示、海报不重载）、焦点动画 .16–.20s；网络优先单路打已验证线路，350ms 未果再对冲。
- 「我的」页：从顶栏「我的」按「下」落「观看历史 / 我的收藏」选中标签，不会默认落到右侧「清空历史」；标签行内按「左 / 右」只在该行按钮间移动。
- TV 观看态（2.4.0）：顶栏末尾「TV」标签（仅电视 UA 渲染），进入 TV 栏目即全屏「看电视」界面（`html.tv-watching` 隐藏顶栏 / 底栏 / 页面），上次观看的频道优先、否则第一个频道；观看中上 / 下键换台（当前分类筛选内循环，无筛选则全部频道）、左 / 右键更换片源（备线循环），切换时左上角显示频道 / 备线提示条约 2.8 秒自动淡出；确定键或菜单键调出频道菜单，返回键弹出「返回影视页？」确认框（默认焦点「继续观看」，再次按返回取消；确认后停止播放回影视首页并保留上次频道）；原生层新增 `KEYCODE_MENU` → `menu`、`KEYCODE_CHANNEL_UP/DOWN` → `up/down`。逻辑在独立文件 `web/tvsource.js`（仅 UA 含 `MujianTV` 生效）。
- 频道菜单与预览小窗：左侧为分类条（全部分类 + `group-title` 分类）与频道网格（当前频道标「播放中」），右侧为 16:9 静音预览窗；焦点停在频道卡片约 0.8 秒后自动起预览（M3U 多备线依次尝试、单路 9 秒看门狗、全部失败提示「该频道暂无可用预览信号」不循环重试），预览期间主播放器暂停释放解码器；确定键全屏播放该频道并关闭菜单，菜单 / 返回键关闭菜单恢复原频道播放；菜单顶栏有「↻ 刷新信号源 / ⚙ 设置 / 影视首页」。
- 信号源：默认 `https://cdn.jsdelivr.net/gh/mzky/checklist@master/itvlist.m3u`，可在设置中改为任意 M3U 地址（存 `localStorage` `mujian.tv.source`）；解析 `#EXTINF` 的 `tvg-name/group-title/tvg-logo` 与 `#EXTGRP`，过滤「更新时间」占位行与 example.com 测试地址；`cdn.jsdelivr.net` 不可达时自动并发尝试 `gcore/testingcf/fastly.jsdelivr.net` 镜像；刷新失败但已有频道时保留旧列表继续观看并提示失败原因。
- 「设置」弹层：可从频道菜单顶栏「⚙ 设置」打开（层级在频道菜单与观看画面之上）；TV 分类下含「自定义信号源」（输入框 + 保存并刷新 + 恢复默认）、「启动优先级」下拉（`影视优先 / TV优先`，自绘按钮 + 菜单，不依赖原生 select）、「清除上次频道」「关闭」；弹层打开时背景锁定不随焦点滚动；打开弹层不会自动弹出软键盘（输入框只有按确定才真正获取 DOM 焦点并调起输入法），方向键可直接在弹层内导航。
- 焦点边界：频道菜单内左侧网格只在菜单内导航，行尾 / 边角停在原地或转入相邻分类，不会跳到顶栏或菜单头部按钮（回顶栏请按「上」到分类条再按「上」）。
- 启动优先级（`mujian.tv.priority`，旧开关 `mujian.tv.resume` 自动迁移）：`影视优先` 每次启动停在影视首页；`TV优先` 启动后直接进入全屏观看并播放上次关闭前的频道（`mujian.tv.lastChannel` 记录名称/分类/地址，找不到同频道时按记录的地址兜底；没有上次记录则播放第一个频道）。
- TV 直播播放：用 WebView 原生 XHR 的 hls.js（不经 `AndroidBridgeLoader`，避免旧内核大分片 base64 注入卡顿）；画面还没起来时网络类错误（分片/码率 10 秒超时或加载失败）立即切下一条备线，25 秒看门狗兜底；全部备线失败显示错误页并把焦点落到「重试」（另提供「切换备线」「频道列表」）；`<video>` 用透明占位 poster 去掉 Android WebView 首帧前默认的大播放图标。
- 频道网格内左右移动不跨进顶栏；内容区左右移动不进入顶栏（回顶栏请按「上」）。
- 详情弹层：影片详情打开时焦点只在弹层 `.sheet` 内滚动，底层页面滚动位置被锁定并监听回弹，不再跟着焦点下移。
- 播放器顶栏：加顶部渐变遮罩，亮色画面上标题与「返回」仍清晰可读。
- 播放器里焦点在画面上时确定键暂停/继续、左右键 ±10 秒；输入框按确定才进入编辑态并调起系统输入法，返回键先退出编辑态。
- 输入框：方向键可以正常路过（焦点落在输入框上时方向键仍归遥控导航）；按确定才进入编辑态、调起系统输入法并把按键直通给输入法（`setKeyPassthrough`），返回键先退出编辑态，再返回走页面返回。输入法可见时返回键会被输入法自己消费，因此原生层在编辑期间轮询输入法可见性（API 30+ 用 `WindowInsets.Type.ime()`；旧系统先看可见显示区被顶掉的高度（未 adjustResize 的全屏电视盒子也能识别），再看内容视图是否被压矮），一旦收起即回调页面 `imeclosed` 退出编辑态、恢复遥控导航；退到后台或从桌面重进应用时原生层收起输入法并解除直通。
- 老内核兼容：已在 Android 8.0 电视盒子（系统 WebView 62）实测可用。`tv.css` 末尾有旧内核兼容层（flex `gap`→margin、`aspect-ratio`→padding 占位 + 绝对定位图片、`inset` 拆成四边）；`api.js` 多线路对冲只采纳 `result:true` 的响应，避免服务端对并发请求回的「请求非法: 重复请求」抢答。
- 定位为侧载安装（`adb install` 或 U 盘 + 文件管理器）；上架 Google Play TV 需另做审核适配。

## 调试挂钩

| 平台 | 方式 |
| --- | --- |
| macOS | 直接运行二进制并传环境变量：`MUJIAN_SECTION=home\|filter\|search\|mine`、`MUJIAN_CHANNEL=<id>`、`MUJIAN_QUERY=<词>`、`MUJIAN_OPEN_VOD=<vodId>`、`MUJIAN_PLAY=<vodId>`、`MUJIAN_TOPIC=1` |
| Windows / Web | 启动参数/地址 hash：`MUJIAN_HASH="play=513267"`、`#vod=<vodId>`、`#section=mine`（Electron 主进程读取环境变量并写入 hash） |

## 版本记录

| 版本 | 日期 | 说明 |
| --- | --- | --- |
| 2.4.0 | 2026-12-28 | 电视版 TV 观看体验重做：进入 TV 即全屏「看电视」（顶栏/底栏收起隐藏），上下换台、左右换片源、菜单键/确定键调出频道菜单、返回键确认是否返回影视页；频道菜单右侧新增静音实时预览小窗（焦点停留约 0.8s 起播、主画面暂停释放解码、多备线依次尝试）；修复预览全备线失败循环；透明 poster 去除 WebView 默认大播放图标 | 模拟器全量验证通过；真机盒子（Android 8.0）中途掉线，完成部分（进入即观看 / 菜单预览 / 上下换台 / OSD）通过 |
| 2.3.9 | 2026-12-28 | 焦点导航与切页性能优化（几何缓存、去强制重排、持久 DOM、收紧动画） | 真机探针验证 |
| 2.3.11 | 2026-12-28 | 电视版新增 TV 标签与直播频道页（自定义 M3U 信号源、按分类展示、同名多地址归并备线、镜像回退、单路分片超时 10s 立即切备线 + 25s 看门狗）；右上角「设置」弹层：修改信号源（默认 jsdelivr 清单）、启动优先级下拉（影视优先 / TV优先）、清除上次频道；修复详情弹层打开时底层页面随焦点滚动；修复旧系统输入法可见性误判/返回键被输入法吞掉导致编辑态卡死；修复打开设置自动弹键盘、频道网格边缘焦点跳顶栏/页头；播放器顶栏加渐变遮罩 | 模拟器 + 真机盒子（Android 8.0）验证通过 |
| 2.3.10 | 2026-12-28 | goodHost 单路优先 + 350ms 对冲 | 真机验证通过 |
| 2.3.7 | 2026-12-28 | 修复固定顶栏遮挡与无法上移回顶栏：按顶栏安全区自算平滑滚动、顶栏放宽重叠判定并加兜底 | 真机验证通过 |
| 2.3.8 | 2026-12-28 | 内容区按「上」回顶栏统一落当前栏目按钮，避免误切页 | 真机验证通过 |
| 2.3.6 | 2026-12-28 | 封面焦点过渡优化（光环淡入 + 弹簧缓动 + 按需平滑滚动，同排换封面零滚动） | 真机验证通过 |
| 2.3.5 | 2026-12-28 | 「我的」页顶栏下移改落「观看历史 / 我的收藏」而非「清空历史」；左右移动同区域优先，不被顶栏或卡片吸走 | 真机验证通过 |
| 2.3.4 | 2026-12-28 | 电视版筛选分组默认全部收起；上移不再跳回分组收起按钮，按 y 轴最近落上一行标签；下移仍可经过收起按钮展开/收起 | 真机验证通过 |
| 2.3.3 | 2026-12-28 | 电视版上下方向改为取 y 轴上离当前位置最近的下一行标签（同水平带按横向最近），优先同区域内移动，不因横向偏移跳过更近的下一行；真机逐行验证通过 |
| 2.3.2 | 2026-12-28 | 电视版筛选左栏「类型/地区/年份/排序」标题旁各增「收起/展开」按钮，折叠后只显示当前选中标签；组内按上键直达收起按钮；折叠不触发查询、不影响右栏结果 |
| 2.3.1 | 2026-12-28 | 电视版：首页去掉「推荐/短剧/…」整排频道标签；焦点环随控件自身形状（胶囊/圆形/方块）；筛选左栏标题字体加大加粗；右栏新增「收起/展开筛选」；选择筛选标签只刷新右栏结果，左栏不重建不跳动；左栏内导航只滚左栏自身不滚整页 |
| 2.3.0 | 2026-12-28 | 电视版 UI 按 Apple HIG 重做（深色分组面板、胶囊分段导航、焦点放大）；启动固定回首页；首页去掉「发现 / 无广告」标题并整体上移；筛选页改左右两列（左标签、右影片），类型分组命名并生效，选中标签后焦点保留在原标签；顶栏栏目焦点一到自动切页 |
| 2.2.0 | 2026-12-28 | 新增 Android TV 独立电视版（`app.mujian.tv`，遥控器焦点导航 + 十尺界面 + 电视 banner）；Web 客户端增加 `tv.js` / `tv.css`（仅电视 UA 生效），手机 / Windows / macOS 行为不变；真机电视盒子（Android 8 / WebView 62）实测通过，补旧内核兼容层与对冲请求判定修正 |
| 2.1.1 | 2026-12-28 | 多端打包：应用内 Logo 换带「幕间」字标满版版；代码旧命名统一 `mujian`（存储键自动迁移）；新增 Windows（Electron 37）与 Android（WebView + 原生桥）实现 |
| 2.1.0 | 2026-12-27 | 更名「幕间」，新绘品牌图标（幕布 + 光柱 + 「幕间」字标），Bundle ID 改为 `app.mujian.mac` 并迁移旧偏好 |
| 2.0.1 | 2026-12-27 | 修复播放只有声音没画面：主清单锁定 H.264/avc1 一路，避开 macOS 无法解码的 HEVC-in-TS |
| 2.0.0 | 2026-12-27 | macOS 原生首位版本：SwiftUI 重写，去广告 / 登录 / 游戏中心 / 独家大瓜 |

更详细的协议、接口清单、状态与限制见 [docs/关键信息-幕间.md](docs/关键信息-幕间.md)。

## 免责声明

- 本项目**仅供个人学习、研究与技术交流**，不得用于任何商业用途。
- 本项目不含任何影视内容，不托管、不代理、不分发任何视频流；所有内容与接口均来自第三方，其合法性、准确性、可用性由第三方负责。
- 请于下载/构建后 24 小时内删除；因使用本项目产生的任何法律与版权责任由使用者自行承担。
- 若相关权利方认为本项目侵犯其权益，请提出，将立即移除相关代码。
- 本项目与任何内容提供方、Electron / hls.js / Android 等开源项目无隶属或背书关系。

## 许可

代码以 [MIT License](LICENSE) 开源；`web/vendor/` 下的 hls.js（Apache-2.0）与 spark-md5（MIT）版权归各自作者所有。
