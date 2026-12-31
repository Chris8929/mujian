# 暮见 · MuJian

> 好戏，这就开场。

「暮见」是一个多端影视聚合客户端：**macOS 原生（SwiftUI + AVPlayer）**、**Windows（Electron）**、**Android 手机 / Android TV（WebView + 原生 HTTP 桥）**、**iOS / iPadOS（iPhone / iPad / iPhone Duo 折叠屏通用，WKWebView + 原生 HTTP 桥 + 系统原生 HLS 播放）** 同源，界面统一为深色剧场风，主打三件事：**无广告、免登录、记录只存本机**。

本项目是个人自用的学习型重写：接口协议与后端服务均属于第三方，本项目只提供客户端实现，不提供任何片源、不搭建服务端、不收集任何用户数据。

---

## 功能

- **首页**：频道标签（推荐 / 短剧 /  Netflix / 电影 / 电视剧 / 动漫 / 综艺 / 高清韩剧 / 体育 …）+ 热门推荐 + 专题片单横滑（可点「更多」看全部）
- **频道页**：子分类 + 排序（最新 / 人气 / 评分 / 热搜）+ 无限加载
- **筛选**：频道 / 地区 / 年份 / 排序组合查找（Android 手机版已精简，见下）
- **搜索**：搜索历史、大家都在搜、热门频道；结果分页（Android 手机版已精简，见下）
- **详情**：海报、评分、标签、简介展开、导演/主演；多线路切换、选集、猜你喜欢换一批、本地收藏
- **macOS 双版本（2.6.0）**：主版本「暮见」播放时可随时点顶栏「小窗」缩为右下角可拖动小窗，同一播放器不断播；小窗只有播放/暂停、标题、放大、关闭，点击画面切换播放/暂停；小窗期间主界面可正常滚动、筛选、搜索、看其他影片详情，点「立即播放 / 选集」直接在小窗换片续播；开始播放自动收起详情、全屏「返回」一步回列表。同号变体「暮见·侧栏版」左侧固定播放画面、右侧「边看边找」栏（热门推荐 / 频道分类 / 搜索 + 侧栏内影片详情、线路与选集），同屏一直可见，点播放即换片；两个应用同源码同版本号 2.6.0，独立 Bundle ID 可同时安装，共用本地历史 / 收藏
- **macOS 2.7.2（修复偶发「请求非法: 重复请求」）**：多线路对冲每次尝试单独生成 `requestId` 并重新签名，避免服务端把并发请求判重；只采纳信封 `result:true` 的响应，业务失败继续等其他线路；全部线路都回判重时自动换新 requestId 重试，仍失败提示「服务繁忙，请稍后重试」。`web/api.js` 与 `macos/Sources/Api.swift` 同步修复
- **macOS 2.7.1（最大化收起底部面板 + 窗口置顶）**：客户端内「最大化」时自动收起底部「数据源 · 剧集」面板（侧栏TV版同步收起底部备线面板），退出最大化恢复原状态；影视 / 电视播放顶栏新增「置顶 / 已置顶」，菜单「窗口置顶」或 ⇧⌘T 可切换，三变体均可用（仅本次运行生效）
- **macOS 侧栏TV版 + 客户端内最大化（2.7.0）**：新增第三个同号变体「暮见·侧栏TV版」（Bundle ID `app.mujian.mac.sidebartv`，可执行 `MuJianSidebarTV`，可与主版本 / 侧栏版同时安装）：侧栏版全部能力 + 电视直播，左侧导航在「搜索」与「我的」之间新增「电视」；电视首页内置 54 个央卫视高清频道（央视频道 / 卫视频道 / 少儿频道，台标随包本地加载），支持分类、收藏、最近观看、频道搜索；播放页（左侧固定直播画面）支持多备线自动切换（22s 看门狗、播放失败自动换下一条并记住可用线路）、上一台 / 下一台循环换台、收藏；右侧 372pt「换台」面板点选即切。侧栏版与侧栏TV版播放时顶栏新增「最大化 / 还原」：客户端窗口内铺满播放，收起左侧导航与右侧面板（窗口尺寸不变、播放不中断），再点或按 Esc 恢复。菜单 ⌘4 直达电视（仅侧栏 TV 版）
- **电视版**：独立的 Android TV 应用（包名 `app.mujian.tv`，`LEANBACK_LAUNCHER` + 320×180 banner + 十尺大字号界面）；遥控器方向键做空间焦点导航（自动滚动到焦点），确定键点击 / 播放暂停，左右键快进快退 10 秒，返回键逐层退出；顶栏含「TV」标签，进入即全屏「看电视」界面（顶栏/底栏收起隐藏）：上下键换台、左右键换片源（备线）、菜单键/确定键调出频道菜单、返回键确认是否返回影视页；频道菜单左侧按分类展示自定义 M3U 信号源里的直播频道（同分类同名频道多条地址自动归并为备线），右侧小窗对焦点停留的频道约 0.8s 后自动静音预览；「⚙ 设置」可修改信号源、选择启动优先级（影视优先 / TV 优先）；
- **电视版增强（2.5.0）**：频道卡片长按确定键收藏 / 取消收藏（★ 置顶「收藏」分类），看过的频道自动进「◷ 最近」；菜单头「🔍 找台」支持按频道名实时搜索；观看态数字键 0–9 直接选台（1.5 秒自动跳台 + OSD）；起播后「不报错但一直缓冲」的二次看门狗（以解码帧数是否推进为准，连续 15 秒无画面推进自动切下一条备线）；设置支持多个信号源切换、导入本地 M3U 文件（≤2MB，缓存到本机）、可选 XMLTV EPG 节目单地址、设置备份导出 / 恢复（应用私有目录，无需存储权限）、播放诊断（当前线路 / 分辨率 / 最近错误事件）；EPG 仅在打开频道菜单或节目单时按需加载，不常驻轮询、不影响影视播放
- **macOS 小窗进度条（2.6.2）**：小窗版小窗底部新增细进度条（3pt 轨道，可点击跳转、可按住拖动），拖动时显示时间气泡；不改变小窗紧凑外观，不恢复原生大控制条
- **macOS 窄窗口自适应（2.6.1）**：首页推荐 / 专题片单、筛选、搜索、我的、精选详情里的影片墙从「横向滚动条 + 固定 140pt 卡片」改为自适应列网格，窗口变窄自动减列换行、卡片随列宽伸缩，窗口最小 1060 宽也不会把右侧卡片裁在窗口外；频道标签、侧栏版分类标签、播放器线路与选集条改为自动折行（选集超过 128pt 后纵向滚动），不再依赖横向滚轮；普通鼠标滚轮即可纵向滚到所有内容
- **电视版修复（2.5.1）**：频道菜单里正在预览某个频道时，把焦点移到菜单栏点进「设置 / 节目单 / 找台 / 播放诊断」，按返回键焦点回到刚才那个按钮（不再跳回正在播放/预览的频道卡片）；「找台」搜索退出回「🔍 找台」按钮；设置里再开「播放诊断」时返回先关诊断、焦点回「播放诊断」按钮，再返回回「⚙ 设置」按钮
- **电视版修复（2.6.2）**：点影片进详情不再弹两次——原来详情数据到达渲染后，「猜你喜欢」接口返回又整体重建详情弹层（入场动画重播、焦点与推荐一起重置）；现在推荐只局部刷新详情里的「猜你喜欢」区块，推荐到达和「换一批」都不再动弹层、焦点与滚动位置
- **电视版详情加载提示（2.6.1）**：电视版点卡片加载影片信息不再弹居中加载对话框，首页保持可看，只在屏幕右下角出现半透明胶囊「加载影片信息」+ 三颗依次点亮跳动的圆点（动态省略号，1.2s 循环）；数据到位后提示消失、详情正常弹出且焦点直接落「立即播放」；加载中按返回立即取消提示（焦点留在原卡片），过期响应不会迟弹详情
- **电视版点播播放器（2.6.0）**：点开影片进入播放即整屏只留视频（HUD 默认隐藏），解析 / 缓冲 / 切换 / 重缓冲 / 错误态的背景换成当前影片的展示图（铺满、轻模糊压暗 + 暗角，起播后淡出）；按确定键呼出控制层——正中暂停 / 播放圆钮、上方片名与「集数 · 清晰度」、下方「数据源 / 清晰度 / 选集」三个胶囊，选中项弹出底部面板（线路列表、清晰度档位、按集网格，高亮当前项）切换后自动续播并刷新标签；暂停时控制层常驻，播放中 5 秒无操作自动收起并回主画面；暂停钮按「上」或返回键都能回到主画面，返回逐层：面板 → 控制层 → 主画面 → 退出播放；媒体键直接播放 / 暂停并提示，主画面左右键仍可快进快退 10 秒；方向焦点导航按 AOSP FocusFinder / Leanback 思路重写（同区域优先、光束投影优先、行尾停住不越行、跨行按几何就近）
- **Windows 侧栏版（2.2.0）**：播放时改为左右分栏——保留顶栏，左侧固定播放器（‹ 返回 + 片名 + 集数 · 清晰度、画面与原生控件、底部线路 / 清晰度 / 选集条折行），右侧 372px「边看边找」栏常驻：推荐 3 列海报、频道（子分类 + 排序 + 触底自动加载更多 / 加载更多按钮）、独立搜索框（结果分页、清空即退出搜索、回车写入共享搜索历史），点海报进侧栏详情（不遮挡左侧播放，含简介展开、线路、选集、收藏），点任意集或「播放 第N集」左侧立即换片、右栏自动回列表；开始播放自动收起详情浮层，左「返回」/ Esc / 顶栏导航或搜索提交结束播放并回原栏目（恢复主列表滚动位置）；同步 mac 2.6.1 窄窗修复（首页专题片单改自适应换行网格、频道 / 子分类 / 排序标签条折行、播放器选集条折行 + 纵向滚、1000×680 不裁切）。仅 Electron 壳生效（`html.win-side`，样式独立 `web/side.css`），Android / Android TV / 浏览器不受影响；不做小窗与进度条
- **安卓手机版精简（2.1.2）**：Android 手机版去掉「筛选」「搜索」两个独立页面及底栏入口（与首页频道 / 子分类 / 排序标签功能重复），底部只留「首页 / 我的」两栏；首页顶部频道标签、频道子分类、排序标签条在选中刷新后保持原来的横向滚动位置（加载中也保留标签条、不再弹回最左端）。仅 `app.mujian.android` 生效，Windows、Android TV 与 macOS 版不受影响
- **安卓手机版顶栏搜索下拉（2.1.3）**：保留顶栏搜索框，点击弹出下拉显示搜索历史（最多 16 条、重复搜索置顶，可清空），输入时按关键字过滤历史；点历史项、回车或「搜索」直接出结果（结果页不再有独立输入区，带「‹ 返回」）；返回键先收下拉、再回来源页（首页或「我的」）。底栏仍只有「首页 / 我的」，筛选 / 搜索独立页仍不提供；仅 `app.mujian.android` 生效
- **安卓手机版直通播放与全屏播放器（2.1.4）**：手机版取消详情页——点任意卡片（首页 / 搜索 / 我的历史）不展示详情介绍，直接用排位第一的视频源和第一档清晰度起播（加载中可返回取消）；点一次画面出现 HUD：片名与集数·清晰度在左上、暂停/播放大圆钮在视频正中、底部胶囊显示「线路 / 清晰度 / 选集 / 全屏」，不操作 1 秒全部隐藏；竖屏点胶囊弹出「视频源与清晰度」面板可切换线路、清晰度与选集（有多个时）；横屏自动沉浸式全屏（隐藏状态栏 / 导航栏、铺进刘海区），竖屏点「全屏」自动切横屏，横屏点「竖屏」回竖屏；返回键依次关面板 → 退全屏 → 结束播放。仅 `app.mujian.android` 生效
- **安卓手机版「我的」头部（2.1.5）**：暮见图标在左，标题「好戏，这就开场」、平台 / 版本标签与「无广告 · 免登录 · 记录仅存本机」描述排在图标右侧并按宽度自动换行（此前整块折到图标下方、图标右侧大片空白）；仅 `app.mujian.android` 生效
- **安卓手机版缓冲背景与竖屏锁定（2.1.6）**：加载 / 缓冲界面（点卡片后的加载遮罩、解析地址、起播缓冲、播放中重缓冲）背景改为当前影片的展示图（铺满、轻模糊压暗），不再是一整片灰黑底，开始播放后淡出；应用界面（首页 / 我的 / 搜索结果）锁定竖屏不随陀螺仪转动，播放器打开期间跟随传感器——横持手机自动横屏沉浸全屏（即使系统关闭了自动旋转），退出播放回到竖屏锁定。仅 `app.mujian.android` 生效
- **安卓版 / iOS 版「检查更新」（2.1.6 增补）**：两个手机版共用的「我的」页版本标签旁新增「检查更新」按钮（`data-act="check-update"`，仅 `html.and-lite` 的 Android / iOS 显示）。手动点选后经原生 HTTP 桥拉取 GitHub Releases（`https://api.github.com/repos/Chris8929/mujian/releases?per_page=30`），按安装包命名挑出本平台比当前版本新的最高版本——Android 认 `Mujian-<版本>-android.apk`、iOS 认 `Mujian-<版本>-ios-unsigned.ipa`（`pickUpdate()` 只比前 3 段数字版本号），无更新 toast「已是最新版本 v2.1.6」并在按钮上保留「已是最新 v2.1.6」；有更新则按钮变为高亮「发现新版本 v2.1.7」并弹出更新卡片（版本号、当前版本、安装包大小、发布日期、Release 更新说明）：**Android** 点「下载并安装」→ 应用内下载 apk（弹窗进度条 + 百分比 + 已下载 / 总大小，后台线程写 `.part` 临时文件完成后改名，失败自动重试最多 3 次）→ 未授予「安装未知应用」时自动跳到系统授权页并提示「授权后返回点击继续安装」→ 授权后点「继续安装」（或下载完成自动）经应用自带的 `UpdateProvider`（`content://app.mujian.android.update/<apk>`）调起系统安装器「更新」；**iOS** 无法自装 ipa，点「前往下载」调 `mujianIOS.openUrl` 用 Safari 打开 GitHub 发布页下载（弹窗底部有说明）；更新弹窗在 iPhone Duo 半折时自动收进单侧半屏（竖带在左半屏 / 横带在上半屏）不压折痕。**启动后台自动检查（2.1.6 增补）**：`enterApp()` 进入主界面 1.5s 后（`UPD.auto` 只跑一次）调用 `checkUpdate(false)` 静默拉取 GitHub Releases，不弹窗不 toast；无更新/失败只静默改变按钮状态，有更新时 `UPD.phase='available'`、`UPD.dot=true`，底部「我的」页签图标右上角亮起高亮绿点（`#tabDot.tab-dot.on`，8px 圆点 `#35e07c` + 绿色光晕 + 1.6s 呼吸脉动，`pointer-events:none` 不挡点击；样式在 `style.css`；标签结构在 `index.html` 的「我的」按钮内）；用户点进「我的」页签（`go('mine')` / `render()` 检测到 `S.section==='mine'`）绿点自动熄灭，同时「我的」页里的按钮已高亮「发现新版本 vX」，点它打开更新弹窗继续下载 / 前往下载
- **iOS 版（iPhone / iPad / iPhone Duo 通用，2.1.6）**：界面与 Android 手机版同一套「无详情页、直通播放」精简 Web 客户端（`html.and-lite.ios`，底栏两栏「首页 / 我的」，顶栏搜索保留下拉历史），原生壳为 UIKit + WKWebView（无 Xcode 工程、无第三方依赖），本地资源走自定义协议 `mujian://localhost/`、接口请求走 `window.mujianIOS.request` 原生桥（URLSession，绕开 CORS）；视频交给系统原生 HLS/AVPlayer 直接播放（不走 hls.js/MSE）：点卡片直接起播第一条可播线路，点画面出 HUD（片名+集数·清晰度左上、暂停钮正中、线路 / 清晰度 / 选集 / 全屏胶囊），1 秒自动隐藏，面板切线路 / 清晰度 / 选集后原进度续播；iPhone 竖屏锁定，播放中跟随传感器——横持自动转横屏沉浸全屏、点「全屏 / 竖屏」切换、退出播放回首页恢复竖屏；iPad 适配窗口化多任务（`UIDeviceFamily [1,2]`、不强制旋转、安全区顶栏与底栏内边距、宽面板居中限宽 680），「全屏」交给系统视频全屏播放器（AVPlayerViewController 全屏，自带控制），退出全屏自动回到页面续播；iPhone Duo 折叠屏适配（iOS 27.1+）：原生用 `UIHingeInteraction` 检测铰链（检测到即置 `flexibleDevice`，不锁方向 / 不请求旋转、不隐藏系统状态栏），并把窗口几何、四边安全区、遮挡区（摄像头 / 竖向状态栏）、铰链状态与折叠平分带（保留区域）经 `window.mujianIOS.layout` + `mujianlayout` 事件推给页面；页面把它们写成 `html` 上的 CSS 变量（`--mj-st/sr/sb/sl`、`--mj-div-x/y/w/h`）与类（`html.duo`、`html.duo-fold-v` 竖折叠带 / `html.duo-fold-h` 横折叠带），布局只跟窗口尺寸走而不假设设备朝向：闭合外屏 / 展开 / 旋转时顶栏、搜索、网格、底栏、播放器 HUD 与面板都避让安全区与遮挡区；半折竖带（展开横屏左右对折）时页面内容自动排成左右两栏、中间留出折叠带宽（整块 section / 网格不跨折痕），顶栏与播放器 HUD / 面板 / 中央播放钮收进左半屏、底栏两钮各占一半屏；半折横带（展开竖屏上下对折）时顶栏 + 独立滚动内容 + 底栏（贴折痕上方）都在上半屏，播放器画面在上半屏、控制胶囊与选择面板在下半屏；「全屏」在 Duo 上与 iPad 同分支：交给系统视频全屏播放器（`webkitEnterFullscreen`），退出自动续播；「我的」平台标签显示 `macOS / Windows / Android / iOS / TV` 与版本 `v2.1.6`；包名 `app.mujian.ios`，支持 iOS / iPadOS 15.0 及以上（arm64）
- **播放**：macOS AVPlayerView / Windows hls.js + `<video>` / Android 与 Android TV hls.js + `<video>`（分片经自定义 loader 走原生 HTTP 桥，避开 WebView 直连的 IPv6 超时）；iOS 直接用 WKWebView 里 `<video>` 的原生 HLS（AVPlayer）播放 `master.m3u8`，`Accept-Encoding: identity`、UA `Dart/3.1 (dart:io)` 的接口请求与分片由原生桥 / 系统网络栈发出；
  自动从 HLS 主清单里**挑选 H.264（avc1）最高画质变体**，规避 macOS 与部分 WebView 无法解码 HEVC-in-TS 的问题；
  播放失败自动退其它清晰度、再退线路自带地址
- **我的**：观看历史、我的收藏（全部仅存本机 `localStorage` / `UserDefaults`，支持移出、清空）
- **已剔除**：开屏/横幅/暂停/详情页广告、登录注册与游客限制、VIP 点播筛选、游戏中心、独家大瓜等社区入口

## 目录结构

```
mujian/
├─ macos/               macOS 原生版（SwiftUI，无 Xcode 工程、无第三方依赖）
│   ├─ Sources/*.swift  界面 + 数据 + 播放器（HlsPicker 选路；SidebarBrowse 仅侧栏版启用；TvData/TvModel/TvView 仅侧栏TV版启用）
│   ├─ Resources/       Info.plist / AppIcon.icns / Logo.png / tvlogo（54 张频道台标）
│   └─ build.sh         swiftc 一次 → dist/暮见.app + 暮见·侧栏版.app + 暮见·侧栏TV版.app → 三个 zip
├─ scripts/             gen-update-json.py（更新清单）、gen-macos-tv-data.py（macOS 电视频道数据）
├─ web/                 各端共享的 Web 客户端（Windows / Android / Android TV 的界面本体）
│   ├─ index.html  style.css  app.js
│   ├─ tv.css  tv.js    仅电视版生效：十尺样式 + 遥控器空间焦点导航（UA 含 MujianTV 时启用）
│   ├─ side.css         仅 Windows 侧栏版生效：播放分栏 + 右栏「边看边找」+ 窄窗自适应（html.win-side）
│   ├─ ios.css          仅 iOS 版生效：安全区变量避让（含右侧 / 顶部竖向状态栏与遮挡区）、两栏 tabbar、iPad 宽面板居中、iPhone Duo 折叠带布局（html.ios / html.duo / duo-fold-v / duo-fold-h）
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
│   └─ build.sh         同手机版的工具链，产物 dist/暮见-2.6.2-android-tv.apk
├─ ios/                 iOS / iPadOS 壳（UIKit + WKWebView，无 Xcode 工程，包名 app.mujian.ios，可执行 MuJianIOS）
│   ├─ Sources/App.swift  AppDelegate/SceneDelegate + LocalFileHandler（mujian:// 本地资源）+ WebViewController（桥、方向、状态栏、自测钩子）
│   ├─ Resources/       Info.plist（UIDeviceFamily [1,2]、iPhone/iPad 方向）/ Assets.xcassets（AppIcon + 启动背景色）
│   └─ build.sh         swiftc → actool 图标 → 模拟器 .app + zip / 真机 arm64 未签名 .ipa
├─ docs/关键信息-暮见.md  协议/签名/接口清单/版本记录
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
# 产物（版本同号 2.7.2，独立 Bundle ID，可并存）：
#   dist/暮见.app              dist/暮见-2.7.2-macOS-arm64.zip            （小窗版）
#   dist/暮见·侧栏版.app       dist/暮见-侧栏版-2.7.2-macOS-arm64.zip     （侧栏版）
#   dist/暮见·侧栏TV版.app     dist/暮见-侧栏TV版-2.7.2-macOS-arm64.zip   （侧栏版 + 电视直播）
cp -R ../dist/暮见.app ../dist/暮见·侧栏版.app ../dist/暮见·侧栏TV版.app /Applications/
open /Applications/暮见.app
open /Applications/暮见·侧栏版.app
open /Applications/暮见·侧栏TV版.app
```

### 2. Windows（x64）

```sh
cd windows && ./build.sh
# 产物：dist/暮见-2.2.0-windows-x64.zip（解压后双击 暮见.exe）
```

- 脚本可在 macOS/Linux/Windows 上直接出 Windows 包：拉取 Electron 官方 `win32-x64` 预编译包，把 `electron.exe` 改名 `暮见.exe`，
  配置写入 `resources/app`，再用纯 JS 的 `resedit` 改 PE 图标与版本信息，最后用 Python `zipfile` 打包（UTF-8 文件名）。
- 开发调试：`cd windows && npm i && npx electron .`（本机沙盒里跑可加 `--no-sandbox`）。

### 3. Android（API 24+，无需 Gradle / Android Studio 工程）

需要：JDK 17+、Android SDK（`build-tools` 与 `platforms/android-34`）。

```sh
cd android && ./build.sh
# 产物：dist/暮见-2.1.6-android.apk
adb install -r ../dist/暮见-2.1.6-android.apk
```

- 首次运行会在 `.secrets/` 生成自用签名 keystore（`android.keystore` 与口令 `android.pass`），换机器请保留或重新生成（重签需卸载旧包）。
- 构建全靠 Android SDK 命令行工具：`aapt2 compile/link → javac → d8 → zip classes.dex → zipalign → apksigner`。

### 4. Android TV（API 24+，独立电视版）

```sh
cd androidtv && ./build.sh
# 产物：dist/暮见-2.6.2-android-tv.apk（与手机版包名不同，可同时安装；共用同一套签名证书）
adb install -r ../dist/暮见-2.6.2-android-tv.apk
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
- 启动坏频道自动兜底（2.4.1）：进入 TV / TV优先 启动续播的频道所有备线都连不上时，不再停在错误页——按环形距离由近到远自动切到「最近的好频道」（优先挑曾经播成功过且最近的频道，无记录则按距离逐个试下一个/上一个，最多 30 次），切换后左上角提示「原频道无信号 · 已自动切到最近的好频道」并把上次频道更新为好频道；手动换台/换片源到坏频道、或用户按过菜单/重试后仍按原样停在错误页（不自动跳台）；播成功过的频道记在 `localStorage` `mujian.tv.good`（最多 80 条）。
- 频道菜单与预览小窗：左侧为分类条（全部分类 + `group-title` 分类）与频道网格（当前频道标「播放中」），右侧为 16:9 静音预览窗；焦点停在频道卡片约 0.8 秒后自动起预览（M3U 多备线依次尝试、单路 9 秒看门狗、全部失败提示「该频道暂无可用预览信号」不循环重试），预览期间主播放器暂停释放解码器；确定键全屏播放该频道并关闭菜单，菜单 / 返回键关闭菜单恢复原频道播放；菜单顶栏有「↻ 刷新信号源 / ⚙ 设置 / 影视首页」。
- 信号源：**2.6.4 起默认使用内置高清信号源 `builtin://gitv`**（`tvsource.js` 内嵌 `BUILTIN_M3U`，54 个频道：央视频道 1–17 + 31 个卫视 + 卡酷 / 金鹰 / 嘉佳卡通；主线路为 `shangyan-livod-cdn.cmsrict.com/gitv_live/G_*` 直连 HLS，约 3–4 Mbps 1080P，每频道附 http 备用与 mytv 备线；不再依赖外网拉列表）；老版本默认源（mzky itvlist）自动迁移到内置源；设置里预设 4 个源（内置 / mytv-android 频道全 / vbskycn 地方台多 / Collect-IPTV 每 4 小时更新）可一键切换，也可改为任意 M3U 地址（存 `localStorage` `mujian.tv.source`）；解析 `#EXTINF` 的 `tvg-name/group-title/tvg-logo` 与 `#EXTGRP`，过滤「更新时间」占位行与 example.com 测试地址；`cdn.jsdelivr.net` 不可达时自动并发尝试 `gcore/testingcf/fastly.jsdelivr.net` 镜像；刷新失败但已有频道时保留旧列表继续观看并提示失败原因。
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
- 手机版应用内更新：`MainActivity` 的 `Bridge` 新增 `downloadUpdate(url, fileName, expectSize)` / `installUpdate()` / `openUrl(url)`；下载不用系统 DownloadManager（实测模拟器上对 GitHub CDN 易 `WAITING_TO_RETRY` 且拿不到进度），改由 `mujian-update` 后台线程 `HttpURLConnection` 流式下载到 `getExternalFilesDir(DIRECTORY_DOWNLOADS)/<name>.part` → 改名，每 ≥120ms 或进度变化回调 `window.__mujianUpdateProgress(pct, done, total)`，状态回调 `window.__mujianUpdateState(state, msg)`（`downloading / ready / installing / permission / failed`），连接 20s / 读取 30s 超时、最多 3 次尝试；安装前检查 `canRequestPackageInstalls()`，未授权先跳 `ACTION_MANAGE_UNKNOWN_APP_SOURCES`；已下载 apk 经独立文件 `UpdateProvider.java`（`ContentProvider.openFile`，`authorities=app.mujian.android.update`，`exported=false`）以 `content://` + `FLAG_GRANT_READ_URI_PERMISSION` 交给系统安装器；`AndroidManifest.xml` 增加 `REQUEST_INSTALL_PACKAGES` 权限与 provider 声明（不依赖 androidx）。

### 5. iOS / iPadOS（Xcode 命令行工具 + 模拟器运行时，iOS 15.0+ / arm64）

```sh
cd ios && ./build.sh            # 模拟器版 + 真机未签名版；也可 ./build.sh sim 或 ./build.sh device
# 产物：
#   dist/暮见.app                        模拟器版（xcrun simctl install <UDID> dist/暮见.app）
#   dist/暮见-2.1.6-ios-simulator.zip    模拟器版压缩包（Apple Silicon Mac 的 iOS 模拟器）
#   dist/暮见-2.1.6-ios-unsigned.ipa     真机未签名 ipa（arm64，需自签后安装）
xcrun simctl boot "iPhone 17" && open -a Simulator
xcrun simctl install booted ../dist/暮见.app && xcrun simctl launch booted app.mujian.ios
```

- 真机安装：ipa 未签名（仓库不含证书），用 AltStore / Sideloadly 等以自备 Apple ID 自签后安装；正式分发需在 Xcode 里配置自己的 Team 重签。
- 原生层只做五件事：① `WKURLSchemeHandler` 把 `mujian://localhost/*` 映射到包内 `www/`（共享 `../web`，MIME 表 + 防路径穿越）；② `window.mujianIOS`（`version` / `idiom: 'phone'|'pad'` / `layout` / `request(id, method, url, body)` / `setOrientation` / `setFullscreen` / `openUrl(url)`）经 `postMessage` 交给原生，URLSession（ephemeral、UA `Dart/3.1 (dart:io)`、`Accept-Encoding: identity`）发完以 base64 回传 `window.__mujianNativeResult`；③ 方向与全屏——iPhone 由 `AppDelegate.orientationMask` + iOS 16+ `requestGeometryUpdate` 实际旋转窗口（`sensor` 跟随传感器、`landscape` / `portrait` 锁定），状态栏随全屏显隐；iPad 不强制旋转（iPadOS 26+ 窗口可自由缩放 / 分屏），「全屏」用 `video.webkitEnterFullscreen()` 进系统视频全屏播放器；④ iPhone Duo 折叠屏（iOS 27.1+）：`UIHingeInteraction` 回调铰链状态 / 角度，首次检测到铰链即置 `AppDelegate.flexibleDevice`（`supportedInterfaceOrientationsFor` 返回 `.allButUpsideDown`、`setOrientation` 直接 return），`viewDidLayoutSubviews` / 铰链变化时把 `{ w, h, idiom, flex, hc, vc, scale, safe{t,l,b,r}, vbar, hinge{available,status,angle}, occl[], div[] }`（`UIView.reservedRegions(kind:options:[.includeInactive])` 的 `.occlusion` / `.division` 区域）经 `evaluateJavaScript("window.__mujianLayout(...)")` 推给页面，页面 `window.mujianIOS.layout` 更新并派发 `mujianlayout` 事件；`ios.css` 用这些变量排版（详见 docs 6.4.13「iPhone Duo 折叠屏适配」）；⑤ 应用内检查更新：拉取 GitHub Releases 走已有的原生 HTTP 桥（`Api.getText` → `mujianIOS.request`，iOS 上路径与接口请求相同）；「前往下载」经 `openUrl` 用 `UIApplication.shared.open` 在 Safari 打开 `https://` 发布页（iOS 沙箱不允许应用自装 ipa，故 iOS 版本只到「检查 → 打开发布页下载」）。
- `ios.css` 只做 iOS 需要的补丁：顶栏 / 页面 / 底栏 / 播放器 HUD 与面板四边内边距吃 CSS 变量 `--mj-safe-t/r/b/l`（原生推送的安全区 + 贴边遮挡区，未注入时回退 `env(safe-area-inset-*)`）、隐藏顶栏导航、底栏改两栏、≥700px 宽（iPad / Duo 展开）时播放面板居中限宽 680、触控目标加大；`html.duo` 下播放器与 iPad 同分支（不强制旋转、不隐藏状态栏、全屏走系统播放器）；`html.duo-fold-v`（半折竖带）内容双栏避让折痕 + 顶栏 / HUD / 面板收进左半屏 + 底栏两钮各占一半屏；`html.duo-fold-h`（半折横带）上半屏独立滚动内容 + 底栏贴折痕上方 + 播放器画面收上半屏、控件与面板在下半屏。
- 版本：`ios/build.sh` 的 `VERSION=2.1.6`；`APP_VERSION` 从 UA 末尾的 `MujianIOS/2.1.6` 读取，`Api.platform = 'ios'`。

## 调试挂钩

| 平台 | 方式 |
| --- | --- |
| macOS | 直接运行二进制并传环境变量：`MUJIAN_SECTION=home\|filter\|search\|mine`、`MUJIAN_CHANNEL=<id>`、`MUJIAN_QUERY=<词>`、`MUJIAN_OPEN_VOD=<vodId>`、`MUJIAN_PLAY=<vodId>`、`MUJIAN_MINI=1`（以小窗形态播放）、`MUJIAN_SIDEBAR_VOD=<vodId>`（侧栏版直接打开该片侧栏详情）、`MUJIAN_TOPIC=1`、`MUJIAN_SECTION=tv`（侧栏TV版进入电视）、`MUJIAN_TV_CHANNEL=<频道id或名>`（直接播放）、`MUJIAN_TV_FAV=id1,id2`（预置收藏）、`MUJIAN_THEATER=1`（直接进入客户端内最大化）、`MUJIAN_ONTOP=1`（启动即窗口置顶）、`MUJIAN_TV_DEBUG=1`（stderr 输出 `[tv]` 播放日志） |
| Windows / Web | 启动参数/地址 hash：`MUJIAN_HASH="play=513267"`、`#vod=<vodId>`、`#section=mine`（Electron 主进程读取环境变量并写入 hash） |
| iOS | 模拟器经 `xcrun simctl launch` 注入环境变量（进程内已存在才生效，日常零影响）：`MUJIAN_AUTOTEST=<js 文件>` 在页面加载完成后以 `(function(){…})();` 执行自测脚本；`MUJIAN_TEST_OUT=<jsonl 文件>` 脚本用 `window.webkit.messageHandlers.mujianTest.postMessage(obj)` 逐行写入 `check / stage / done`（`stage` 时自动 `simctl io screenshot`）；`MUJIAN_AUTOTEST_DELAY=<秒>` 延迟执行。页面 `history` 存本机 `localStorage`；Safari Web Inspector 可连（`isInspectable = true`） |

## 版本记录

| 版本 | 日期 | 说明 |
| --- | --- | --- |
| 全端同步修复「请求非法: 重复请求」（Windows 2.2.5 / Android 2.2.4 / 手机含TV 1.0.10 / Android TV 2.7.9 / iOS 2.2.4） | 2026-12-31 | 全部端换用同一份 `web/api.js`：对冲每次尝试新 requestId 重签、只采纳 `result:true`、全部判重自动重试；`web/app.js` 兜底 2.2.4；`web/changelog.js` / `ChangelogView.swift` 增各端 2.2.4 / 1.0.10 / 2.7.9 / 2.2.5 条目；产物 `dist/暮见-2.2.5-windows-x64.zip`、`暮见-2.2.4-android.apk`、`暮见-1.0.10-android-phone-tv.apk`、`暮见-2.7.9-android-tv.apk`、`暮见-2.2.4-ios-unsigned.ipa`、`暮见-2.2.4-ios-simulator.zip`；Release `v2.2.4-phone` / `v1.0.10-phonetv` / `v2.7.9-tv` / `v2.2.5-win`；`web/update.json` 刷新 | 各端构建通过；包内 `api.js` 与版本号 / versionCode 校验正确；`node --check` 通过 |
| macOS 2.7.2（修复偶发「请求非法: 重复请求」） | 2026-12-31 | 根因：对冲时同一份 body（同一 requestId）并发发往多条线路，服务端按 requestId 判重；macOS `Api.swift` 旧逻辑只看 HTTP 2xx 就采纳，判重响应抢答即报错。修复：`web/api.js` 与 `macos/Sources/Api.swift` 每次尝试单独生成 requestId 并重签、只采纳 `result===true`、优先保留非判重错误、全部判重时换新 requestId 自动重试（3 轮 / 260ms）、最终提示「服务繁忙，请稍后重试」。版本 2.7.2 / build 15，产物 `暮见-2.7.2-macOS-arm64.zip`、`暮见-侧栏版-2.7.2-macOS-arm64.zip`、`暮见-侧栏TV版-2.7.2-macOS-arm64.zip` | 编译通过；本机启动侧栏版首页数据加载正常。服务端判重路径未能本地复现（直连线路域名超时），靠代码逻辑对照确认 |
| macOS 2.7.1（最大化收起底部数据源 / 剧集 + 窗口置顶） | 2026-12-31 | `PlayerView` 监听 `app.theater`：进入最大化自动收起底部「数据源 · 剧集」面板（`panelBeforeTheater` 记录，退出恢复；以最大化启动也在 `onAppear` 收起）；`TvPlayerView` 最大化时不渲染底部备线面板。`AppState.alwaysOnTop` + `applyWindowLevel()` 切换主窗口 `.floating` / `.normal`，播放顶栏「置顶 / 已置顶」按钮、菜单「窗口置顶」⇧⌘T，三变体通用；`MUJIAN_ONTOP=1` 调试钩子；版本 2.7.1 / build 14，产物 `暮见-2.7.1-macOS-arm64.zip`、`暮见-侧栏版-2.7.1-macOS-arm64.zip`、`暮见-侧栏TV版-2.7.1-macOS-arm64.zip` | 实跑截图：侧栏版最大化 + 置顶（窗口 layer=3、底部面板收起、顶栏「已置顶 / 还原分栏 / 选集」）；侧栏TV版最大化 + 置顶（layer=3、底部备线面板收起）；普通侧栏版回归（layer=0、底部线路面板与「收起选集」保留、顶栏「置顶 / 最大化」、底部 v2.7.1）。按钮点击与 ⇧⌘T 未做合成操作验证 |
| macOS 侧栏TV版 + 客户端内最大化（macOS 2.7.0） | 2026-12-31 | 新增独立变体「暮见·侧栏TV版」（Bundle ID `app.mujian.mac.sidebartv`，可执行 `MuJianSidebarTV`，`MujianVariant=sidebar-tv`），`macos/build.sh` 一次编译产出三变体同号 2.7.0 / build 13；`AppSection` 新增 `tv`，左侧导航仅在 TV 变体于「搜索」与「我的」之间插入「电视」（⌘4）；`scripts/gen-macos-tv-data.py` 从 `web/tvsource.js` 的 `BUILTIN_M3U` / `LOCAL_LOGOS` 生成 `Sources/TvData.swift`（54 频道 / 121 地址 / 3 分类 / 本地台标 `Resources/tvlogo`）；新增 `TvModel.swift`（AVPlayer 直播、22s 看门狗、多备线自动切换 + 记忆可用备线 `mujian.tv.goodLine`、收藏 / 最近持久化）与 `TvView.swift`（电视首页频道网格 + 分类 / 搜索、播放页返回 / 收藏 / 上一台下一台 / 备线 chips / 错误重试换线、右侧 372pt「换台」面板）；影视与直播互斥。客户端内最大化：`AppState.theater`，`PlayerView` / `TvPlayerView` 顶栏「最大化 / 还原（分栏）」，最大化时收起左侧导航与右侧面板（宽度 0 + clipped，保留视图结构不中断播放），Esc / `onExitCommand` 或按钮还原，停播与切栏目自动退出。`web/changelog.js`、`ChangelogView.swift` 增 2.7.0 条目；产物 `mujian/dist/暮见-2.7.0-macOS-arm64.zip`、`暮见-侧栏版-2.7.0-macOS-arm64.zip`、`暮见-侧栏TV版-2.7.0-macOS-arm64.zip` | 本机实跑：侧栏导航顺序与「侧栏TV版 v2.7.0」、电视首页 54 频道 6 列网格与本地台标、★收藏 (2) / ◷最近 (3) 与星标；CCTV2 / CCTV3 主线路 https 起播并实拍出画、右侧换台当前频道 / 备线高亮；CCTV1 首测 12s 看门狗误切备线 2 出画（看门狗放宽 22s）；最大化截图（电视：侧栏与换台收起 / 顶栏「还原」/ 备线条保留；侧栏版影片：侧栏与边看边找收起 / 顶栏「还原分栏」/ 线路条保留）通过；普通侧栏版回归正常。未做合成点击验证换台 / 收藏 / 搜索按钮与 Esc 按键 |
| TV 2.7.8 实体电视进度条修复（Android TV） | 2026-12-31 | 实体电视（Android 8 / WebView 62）上 2.7.7 点播进度条不显示：绝对定位 `<button>` 不认 `left+right` 双向拉伸，宽度被收缩成 180px、轨道 0 宽；`web/tv.css` 给 `.tvp-prog` 显式 `width: calc(100% - 120px)`，间距由 flex `gap` 改 margin（旧内核不支持 gap），滑块 `.tvp-prog-track .tvp-prog-thumb` 22×22 与居中修正；更新日志条目顺序改最新在前并补 2.7.8；Android TV 2.7.8 / versionCode 41、UA `MujianTV/2.7.8`；产物 `dist/暮见-2.7.8-android-tv.apk`（2,402,319 B）；Release `v2.7.8-tv` 附 `Mujian-2.7.8-android-tv.apk` 与 `update.json` | 实体电视（Panasonic 5S72Z_G20S / Android 8.0 / WebView 62）2.7.6 → 2.7.8 覆盖安装实机验证：点播《美顺与长生》48:21 正常起播，HUD 下键焦点 `#tpProg` 容器 1160 / 轨道 944 / 滑块 22 目检正常，右键 ×2 快进 10 秒恢复播放后确定 OSD「当前 00:55 / 48:21」已播 1.93%，HUD 自动隐藏后底部 4px 细线常驻并推进到 2.76% |
| 检查更新去 GitHub API 限流（Android / iOS 2.2.3 · 手机含TV 1.0.9） | 2026-12-31 | 修「检查更新失败：API rate limit exceeded」：手机版检查更新不再依赖 `api.github.com`，改为静态清单 `web/update.json`（`scripts/gen-update-json.py` 从 Release 自动生成，每平台取带对应附件的最近 Release），两条地址并行竞速——Release 附件 `releases/latest/download/update.json`、raw.githubusercontent `main/web/update.json`（不用 jsDelivr：`@main` 分支缓存会滞留旧清单且 purge 会被限流），2.5 秒无果或全失败才用 GitHub API 兜底（`loadUpdateSource()` / `pickFromManifest()` / `updFriendlyError()`）；失败时弹窗显示中文原因（限流 / 网络）并提供「关闭 / 打开发布页（原生 openUrl → releases/latest）/ 重试」；Android 手机 WebView UA 追加 `MujianAndroid/<版本>` 并解析，修复 2.2.2 包内 `APP_VERSION` 仍为 2.2.1 的问题；Android 2.2.3 / versionCode 17、iOS 2.2.3 / build 8、手机含TV 1.0.9 / versionCode 10；`web/changelog.js` 与 `macos/Sources/ChangelogView.swift` 增 2.2.3、1.0.9 条目；产物 `dist/暮见-2.2.3-android.apk`、`dist/暮见-2.2.3-ios-simulator.zip`、`dist/暮见-2.2.3-ios-unsigned.ipa`、`dist/暮见-1.0.9-android-phone-tv.apk`；Release `v2.2.3-phone`、`v1.0.9-phonetv` 均附 `update.json`（以后每次发版必须附，保证 `releases/latest/download/update.json` 恒新） | Pixel 9 API 36（CDP）：Android 2.2.3 UA `MujianAndroid/2.2.3`、我的页 `v2.2.3`、自动检测 4s 内完成、手动检测约 1.8s 得「已是最新 v2.2.3」；手机含TV 1.0.8→1.0.9 真实应用内检测→下载 2.3MB→系统安装器 Update→重启 1.0.9 且手动/自动检测 0.6–0.8s 得「已是最新 v1.0.9」；桩掉 `Api.getText` 返回限流 JSON，三端均弹中文限流说明 + 关闭 / 打开发布页 / 重试；iPhone 17 模拟器 2.2.3 版本号 / 自动检测 / 各源可达（raw 280ms、api 1.85s、github latest 3.54s）/ 限流弹窗均通过 |
| TV 影视点播播放进度条（Android TV 2.7.7） | 2026-12-31 | `tvPlayerHtml()` 新增底部常驻 4px 细线 `.tvp-mini-prog` + 控制层内遥控可聚焦进度条 `#tpProg`（已播 / 缓冲 / 滑块 / `#tpCur / #tpDur`），`tpProgUpdate()` 随视频事件同步；焦点链 `stage → play → prog → line/res/ep`，进度条上左右键 ±10 秒、确定键 OSD 播报当前 / 总时长、上下键切换焦点，主画面左右快进快退不变；`androidtv/build.sh` VERSION 2.7.7 / VERSION_CODE 40、`MainActivity.TV_VERSION` 2.7.7、UA `MujianTV/2.7.7`；`web/changelog.js` 与 `macos/Sources/ChangelogView.swift` 增 2.7.7 条目；产物 `dist/暮见-2.7.7-android-tv.apk`；Release `v2.7.7-tv` 附 `Mujian-2.7.7-android-tv.apk` | 模拟器 Pixel 9 API 36（adb keyevent + CDP）：UA `MujianTV/2.7.7`，点播《美顺与长生》48:21 进度递增、HUD 下键焦点 `#tpProg` 横屏目检正常，右键 ×2 + 确定 OSD「当前 01:18 / 48:21」已播 2.70% 且细线同步，上键 ×2 收起 HUD 后细线常驻（2.98%），更新日志首条 v2.7.7 |
| 手机带 TV 版同步影视播放进度条（Android 手机·含TV 1.0.8） | 2026-12-31 | 重打 `android-phone-tv` 同步 2.2.2 共享 Web 层进度条（底部常驻 3px 细线 + 控制层可拖动进度条 / 时间显示 / 拖动 HUD 常亮 3.5s）；`build.sh` VERSION 1.0.8 / VERSION_CODE 9、`MainActivity` UA 两处 `MujianPhoneTV/1.0.8`；`web/changelog.js` 与 `macos/Sources/ChangelogView.swift` 增 1.0.8 条目；产物 `dist/暮见-1.0.8-android-phone-tv.apk`；Release `v1.0.8-phonetv` 附 `Mujian-1.0.8-android-phone-tv.apk` | 模拟器 Pixel 9 API 36（CDP）：UA `MujianPhoneTV/1.0.8`，播放 48:21 进度条递增、50% 跳转 24:03（0.497）、HUD 隐藏后细线常驻（50.30%）、更新日志顶部 v1.0.8；装回 1.0.7 实测应用内自动检测 1.0.8→绿点→我的页弹窗→真实下载 2,365,309 B→系统安装成功→重启 v1.0.8「已是最新」无绿点 |
| 手机版影视播放进度条（Android / iOS 2.2.2） | 2026-12-31 | `phonePlayerHtml()` 底部新增常驻 3px 细进度线 `.pp-mini-prog` + 控制层内可拖动进度条 `.pp-prog`（缓冲条 / 已播条 / 滑块 / `#ppCur / #ppDur` 时间）；`ppProgUpdate()` 监听 `timeupdate / loadedmetadata / durationchange / progress / seeked / play / pause / ended` 同步；`ppProgBind()` + `ppProgSeekAt()` 支持触摸与鼠标拖动跳转，拖动时 HUD 常亮、`ppShowHud` 自动隐藏由 1s 放宽到 3.5s，`case 'pp-prog'` 阻止误触 HUD 切换；自动沿用 iOS / iPad / Duo 安全区；Android 2.2.2 / versionCode 16、iOS 2.2.2 / build 7，UA `MujianAndroid/2.2.2`、`MujianIOS/2.2.2`；`web/changelog.js` 与 `macos/Sources/ChangelogView.swift` 增 2.2.2 条目 | 模拟器 Pixel 9 API 36（CDP）：《美顺与长生》第01集 48:21，`#ppCur` 00:02→递增，点击 50% 跳到 1450s（24:10 / 48:21，49.96%），4.2s 后 HUD 自动隐藏而底部细线常驻（50.58%）；iPhone 17 模拟器自测 10/10：起播、时长显示、HUD 呼出、50% 拖动（24:07 / 48:21，ratio 0.499）、拖动期 HUD 常亮、3.5s 后自动隐藏且细线保留（49.93%），截图目检正常 |
| 全端海报图片磁盘缓存（2.6.6 / 2.2.4 / 2.2.1 / 2.7.6 / 1.0.7） | 2026-12-31 | 全端原生图片磁盘缓存（上限 300MB，超限按 mtime LRU 删到 240MB）：Android 三端新增 `ImageCache.java`，`WebViewClient.shouldInterceptRequest` 拦截 http(s) 图片 → `filesDir/imgcache`（文件名 md5(url)+扩展名，命中读盘并刷新 mtime；未命中联网下载，仅 HTTP 200 且非空才落盘，失败回 502 不缓存）；iOS 新增 `ImageProxy.swift`（`mjimg://` WKURLSchemeHandler，`atDocumentStart` 注入脚本把 `<img>` 的 http(s) src 改写为 mjimg）并在 `App.swift` 注册 scheme；macOS `UI.swift` `ImageCache` 加 `Application Support/Mujian/imgcache` 磁盘缓存；Windows `main.js` `webRequest.onBeforeRequest` 把图片重定向为 `mjimg://` + `protocol.handle` 读盘 / 下载落盘；版本 macOS 2.6.6(build 12)、Windows 2.2.4(Patch-exe 2.2.4.0)、Android 手机 2.2.1(vc15)、iOS 2.2.1(build 6)、TV 2.7.6(vc39)、手机含TV 1.0.7(vc8)；`web/changelog.js` 与 macOS `ChangelogView.swift` 同步新增条目 | 实体电视 2.7.6：ADB 覆盖升级 + 重启后 logcat `MjImgCache` 显示已缓存 4 张海报 `hit` 直接读盘（不再联网）、未命中图片域名超时 `fail` 不落盘、成功下载的图二次打开 `hit`；macOS 2.6.6 启动后 `Mujian/imgcache` 生成多张缓存；iOS 2.2.1 在 iPhone 17 模拟器启动后 `MujianImgCache` 落盘 10 张，重启后文件数不变且 mtime 刷新（读盘命中）；Windows Electron 37 本机开发模式 `userData/imgcache` 落盘 4 张；Windows 真机未测 |
| 1.0.5（Android 手机·含TV · 底栏 / 首页 / 刷新 / 频道源精简） | 2026-12-31 | 刷新信号源箭头顺时针旋转（最短 650ms）；底栏 TV 与我的换位、TV 改电视 SVG 图案；影片加载返回箭头 SVG 居中；首页三列一屏 9+ 部；内置频道源 207→121 条（删 86 条失效 / 高延迟，54 频道全覆盖）；versionCode 6 | 无头 Chrome 模拟真机环境验证布局 / 动画 / 对齐，重打 `dist/暮见-1.0.5-android-phone-tv.apk` |
| 1.0.4（Android 手机·含TV · 台标本地化修复） | 2026-12-30 | 修复频道台标不显示：内置 54 个频道台标原图打包进 `web/assets/tvlogo/`，`tvsource.js` `LOCAL_LOGOS` + `chLogoSrc()` 本地化引用（与源站同图），弱网/离线也显示原 CCTV / 卫视台标；versionCode 5 | 无头 Chrome 实测台标全部加载并截图目检，包内 54 张台标校验通过 |
| 1.0.3（Android 手机·含TV · TV 页 UI 调整） | 2026-12-30 | 「刷新信号源」移到标题「TV」同行右上角（找台 / 节目单 / 设置 / 影视首页排下一行）；频道卡片去掉「央视频道 · N 路备线」描述行、台标与频道名下移；「播放中」徽标移到卡片右上角不再遮挡台标；播放中卡片改为七彩流光边框（`@property --tv-rainbow` + `conic-gradient` 遮罩）；仅手机混合包竖屏生效（`html.phone-tv`），TV 桌面版保持原样；versionCode 4 | 无头 Chrome 模拟手机 412×915 与 TV 1280×720 截图目检通过，重打 `dist/暮见-1.0.3-android-phone-tv.apk` |
| 1.0.2（Android 手机·含TV · 底栏 TV 与触屏返回） | 2026-12-30 | 底栏「电视」改「TV」并与首页/我的排版统一对称；新增触屏语义：点频道/按钮即确定，点空白即取消返回（菜单空白回全屏、频道列表外关闭、全屏点画面回菜单）；versionCode 3 | 实体设备临时安装 + CDP 实测通过，测完卸载 |
| 1.0.1（Android 手机·含TV · 更名「暮见·TV」） | 2026-12-30 | 应用显示名改为「暮见·TV」，versionName 1.0.1 / versionCode 2 | `aapt` 校验应用名与版本正确 |
| 1.0.0（Android 手机·含TV · 独立新包） | 2026-12-30 | 新增独立安卓手机包「暮见·TV」（`app.mujian.phonetv`）：手机版影视 + TV 版全部看电视功能，底栏「电视」入口、54 频道直播与上一台/下一台/频道按钮、自定义 M3U/EPG/设置备份/播放诊断，竖屏适配横屏自动旋转，独立检查更新仅匹配本包；versionCode 1 | 实体电视临时安装 + CDP 实测换台、直播、菜单、设置与独立更新匹配均通过，测完卸载不影响 TV 版 |
| 全端隐藏短剧（2.6.5 / 2.2.3 / 2.2.0 / 2.7.5 / 1.0.6） | 2026-12-31 | 所有版本隐藏短剧：`web/api.js` `HIDE_SHORT_DRAMA` 统一过滤频道 / 子分类 / 筛选 / 热搜 / 推荐 / 专题 / 搜索 / 猜你喜欢中的短剧；macOS `Api.swift` 同规则；版本 macOS 2.6.5(build 11)、Windows 2.2.3、Android 2.2.0(vc14)、iOS 2.2.0(build 5)、TV 2.7.5(vc38)、手机含TV 1.0.6(vc7) | 线上真实接口验证过滤结果，全端重打并校验内嵌代码 |
| 2.7.4（Android TV · 图标换回 TV 文字） | 2026-12-31 | 图标与 banner 还原为右上角「TV」文字（同 2.7.2）；versionCode 37 | 重打 `dist/暮见-2.7.4-android-tv.apk` |
| 2.7.3（Android TV · 图标改小电视图案） | 2026-12-31 | 图标与 banner 右上角 TV 文字换成青色小电视图案；versionCode 36 | 目检图标 / banner，重打 `dist/暮见-2.7.3-android-tv.apk` |
| 2.7.2（Android TV · 更名暮见TV + 图标 TV 标识） | 2026-12-31 | 应用名「暮见」→「暮见TV」；图标与 banner 右上角加青色 TV 字样；versionCode 35 | 目检图标 / banner，重打 `dist/暮见-2.7.2-android-tv.apk` |
| 2.7.1（Android TV · 焦点修复 + 频道源精简 + 刷新动画） | 2026-12-31 | 频道列表末位按下循环到首个频道；修复按下焦点向右跳（焦点放大导致同排误判）；回影视首页焦点重置到首页首卡不跳回 TV；内置频道源 207→121 条（删 86 条失效 / 高延迟）；刷新按钮箭头旋转；versionCode 34 | 无头 Chrome 模拟 `MujianTV` 1280×720 验证焦点路径与回首页，重打 `dist/暮见-2.7.1-android-tv.apk`（电视未在线未实机装） |
| 2.7.0（Android TV · 更新检测完全静默） | 2026-12-30 | 移除更新检测的全部自动弹窗 / 提示条，发现新版本只在「⚙ 设置」入口亮绿点，进入设置静态查看；versionCode 33 | 实体电视实测假新版本无 toast、绿点正常，恢复后无打扰 |
| 2.6.9（Android TV · 后台更新检测） | 2026-12-30 | 启动后台静默检测 GitHub Releases 的 TV 新版本并每 2 小时复核；有新版本时「⚙ 设置」入口亮绿点（全屏看电视不打扰），设置内「版本与更新」显示最新版本号 / 日期 / 大小 / 更新说明，支持检查更新、前往下载与忽略此版本；versionCode 32 | 实体电视实测后台检测、假新版本提示与忽略流程正常，CCTV1 直播正常 |
| 2.6.8（Android TV · 错误态上下键换台修复） | 2026-12-30 | 频道所有备线均无法连接时，上/下方向键仍保持换台作用，左/右/确定键继续操作「重试 / 切换备线 / 频道列表」；错误提示同步说明可按上/下键换台；versionCode 31 | 实体电视自定义全坏 M3U 实测错误态上下键换台与错误按钮导航正常，恢复内置源后 CCTV1 直播正常 |
| 2.6.7 / 2.6.4 / 2.2.2 / 2.1.9（全端 · 全新星空品牌 Logo） | 2026-12-30 | 全端应用内图片与各平台图标统一换为「MJ / mujian」深蓝星空新 Logo：Web/macOS 512 圆角、macOS `AppIcon.icns`、iOS 1024、Android/TV 五档 mipmap、Windows `icon.ico`、TV `banner.png` 重绘；版本升至 Android TV 2.6.7（versionCode 30）、macOS 2.6.5（build 10）、Windows 2.2.2、Android 手机 / iOS 2.1.9（versionCode 13 / build 4）；`web/changelog.js` 与 macOS 内置更新日志同步 | 7 个产物内嵌新图标 MD5 校验与版本号回读全通过；实体电视覆盖升级 2.6.7 并验证启动页新 Logo 与直播播放正常 |
| 2.1.6（iOS） | 2026-12-30 | 新增 iOS / iPadOS 版（iPhone 与 iPad 通用，包名 `app.mujian.ios`，可执行 `MuJianIOS`）：① 新工程 `ios/`——UIKit + WKWebView 壳（无 Xcode 工程 / 无第三方依赖），`mujian://localhost/` 自定义协议映射包内 `www/`（`LocalFileHandler`），`window.mujianIOS` 注入桥（`version` / `idiom` / `request` / `setOrientation` / `setFullscreen`）经 `postMessage` 交原生，URLSession（ephemeral、UA `Dart/3.1 (dart:io)`、`Accept-Encoding: identity`）发请求后 base64 回传 `window.__mujianNativeResult`；② 页面复用 Android 手机版精简界面（`html.and-lite.ios`，两栏底栏、顶栏搜索下拉历史、无详情页直通播放），`api.js` 新增 `IS_IOS` / `Api.platform='ios'`，`app.js` 的 `startPlayback` 在 iOS 直接 `v.src = master.m3u8` 走系统原生 HLS/AVPlayer（不走 hls.js/MSE）；`web/ios.css` 补安全区顶栏 / 底栏、两栏 tabbar、iPad 宽面板限宽 680；③ iPhone 竖屏锁定、播放器打开时 `setOrientation('sensor')` 横持自动转横屏沉浸全屏、点「全屏 / 竖屏」由 `AppDelegate.orientationMask` + iOS 16+ `requestGeometryUpdate` 真实旋转窗口；状态栏 / Home 指示条随全屏隐藏；④ iPad 适配：`UIDeviceFamily [1,2]`（不再以 iPhone 兼容模式运行）、iPadOS 26+ 窗口可自由缩放 / 分屏不强制旋转（`idiom: 'pad'`），「全屏」改用 `video.webkitEnterFullscreen()` 进系统视频全屏（AVPlayerViewController），退出后依据 `webkitbeginfullscreen / webkitendfullscreen` + 系统补发的 `pause` 时序自动续播并同步播放/暂停图标，全屏期间用户自己暂停则不续播；⑤ 「我的」平台标签在 iOS 显示 `macOS / Windows / Android / iOS / TV v2.1.6`；版本 2.1.6（build 1），最低 iOS / iPadOS 15.0，arm64。产物：`dist/暮见-2.1.6-ios-simulator.zip`、`dist/暮见-2.1.6-ios-unsigned.ipa`（未签名，需自签） | 模拟器实测（Xcode 27.3 / iOS 27.3）：**iPhone 17 34/34 通过**——`and-lite ios` 与桥 `2.1.6`、UA `MujianIOS/2.1.6`、卡片 10 张、两栏底栏、直通加载无详情、原生 HLS 起播 1920×960（18 线路 / 2 清晰度 / 32 集经桥获取）、HUD 约 1 秒自动隐藏、面板切集第03集（2814s）与清晰度切标清（1280×640）续播、暂停/继续、点「全屏」转横屏 874×402 且不断播、横屏面板限宽 680、回竖屏续播、返回退出记历史、「我的」平台标签与版本、搜索「心」10 条并直通播放；**iPad Pro 11-inch (M5) 23/23 通过**——`idiom=pad`、窗口化 417×1210 三列网格 / 两栏底栏 / 安全区 44px、直通起播、HUD 自动隐藏、面板与切集、暂停继续、系统视频全屏进入并退出后自动续播、回首页 / 我的 / 搜索。真机（实体 iPhone / iPad）未安装测试（ipa 未签名） |
| 2.6.6（Android TV · 频道预览 2 秒停留防抖） | 2026-12-30 | 频道预览界面焦点在卡片上停留满 2 秒才起静音预览（`PREVIEW_DEBOUNCE` 800→2000ms，快速翻焦点只对最终停留频道加载）；等待期预览框底部 2 秒进度条（`.tv-prev-box.waiting::after` / `@keyframes tvPrevWait`）+ 遮罩「停留 2 秒加载预览…」/ 已有预览时说明栏追加「· 停留 2 秒加载预览…」不盖画面不打断旧预览；焦点移到非频道控件 / 确定全屏 / 关闭菜单清除定时器，触发时复核焦点；`tv-menu` 初始占位文案改为「上下选择频道，停留 2 秒自动预览」；`androidtv/build.sh` VERSION 2.6.6 / VERSION_CODE 29、`MainActivity` TV_VERSION 2.6.6；`web/changelog.js` 增 2.6.6 条目 | 模拟器 Pixel 9 API 36（Android 16，CDP 驱动）：返回打开预览 0.4s/1.1s 等待无 src、3.3s 才开始加载；快速下键 ×4 中间频道未起播，末次按键后约 2.6s 才切到黑龙江卫视预览出画（1920×1080，readyState 4）；等待期下移+确定直接全屏无补起；焦点移到顶部按钮取消等待 2.6s 后仍无加载（实体电视当时离线，实体电视（Panasonic 5S72Z_G20S，Android 8.0 / WebView 62，1920×1080，ADB `192.168.31.175:5555`，adb keyevent）：`adb install -r` 覆盖升级到 2.6.6 / versionCode 29，返回打开预览 ~3.2s 天津卫视出画；快速下键 ×3 到广西卫视后 0.4s 仍播天津卫视、说明栏「停留 2 秒加载预览…」+ 底部进度条，~2s 后切到广西卫视预览出画；移动焦点 0.25s 内按确定直进全屏 CCTV10、无残留预览 |
| 2.6.5（Android TV · 确定键透明频道列表 / 返回键频道预览界面） | 2026-12-30 | 全屏观看态确定键改为呼出左侧半透明频道列表（不中断直播播放：`#tvSideHost` `.tv-side` `z-index:85` 叠在播放器上、宽 30% 渐透出画面；序号 + 频道名 + 分类 / 当前频道「播放中」高亮并自动聚焦滚动）；列表内上下移动焦点、确定切台并关闭（OSD）、返回 / 左键关闭、数字键转选台、菜单键转频道预览界面；返回键改为打开频道预览界面（原「返回影视页？」确认框不再弹出；退出用预览界面右上角「影视首页」）；`tv.js` `scope()` / `OVERLAYSEL` / `syncOverlayLock` / `defaultFor` / `focusEl` 支持 `#tvSideHost`；`tv-menu-hint` 文案更新；`androidtv/build.sh` VERSION 2.6.5 / VERSION_CODE 28、`MainActivity` TV_VERSION 2.6.5；`web/changelog.js` 增 2.6.5 条目 | 实体电视（Panasonic 5S72Z_G20S，Android 8.0 / WebView 62，1920×1080，adb keyevent 模拟遥控）：全屏重庆卫视按确定 → 左侧透明列表滑出直播不断、焦点当前 030 重庆卫视；上移两次到 028 北京卫视；确定切北京卫视列表关闭 + OSD「卫视频道 · 已切换频道」；再开列表按返回关闭回全屏；全屏按返回打开频道预览界面（网格 + 静音预览、焦点北京卫视、无确认框）；预览界面返回关闭续播 OSD「继续播放 · 备线 1/1」；菜单键同样打开预览；全屏下键换台 29/54 天津卫视、列表左键关闭回归正常 |
| 2.6.4（Android TV · 内置高清电视频道源） | 2026-12-30 | TV 版电视频道默认源换掉原 mzky itvlist（频道多但多为 300–700 kbps 标清、起播慢）：新增内置源 `builtin://gitv`（`web/tvsource.js` 内嵌 `BUILTIN_M3U`，54 频道：CCTV1–17 含 5+ + 31 卫视 + 卡酷/金鹰/嘉佳；主线路 `shangyan-livod-cdn.cmsrict.com/gitv_live/G_<频道>-HQ/*.m3u8` 约 3–4 Mbps 1080P，另带 http 备线与 mytv 备线；`x-tvg-url` 自动挂 51zmt 节目单）；`DEF_SOURCE='builtin://gitv'`，`isBuiltin()`，`fetchSource` 支持 builtin 直接解析；旧默认源自动迁移；设置页信号源预设 4 项（内置 / mytv-android / vbskycn / Collect-IPTV）可一键切换；`androidtv/build.sh` VERSION 2.6.4 / VERSION_CODE 27、`MainActivity` TV_VERSION 2.6.4；`web/changelog.js` 增 2.6.4 条目 | 全量实测 54/54 频道可播：主线路首段 0.06–0.9s、码率 3.1–4.4 Mbps（非 HQ 命名的青海/西藏/新疆/内蒙/宁夏/兵团/卡酷约 2.3 Mbps），CCTV16/东南/陕西/金鹰为 mzky 备线；连续 20 秒拉流 8 段全部 0.06–0.3s 无卡顿；Android 模拟器装 TV 包进入电视界面自动播放 CCTV1 1920×1080 正常（截图目检 CCTV-1 综合台标画面）；模拟老用户源为旧 mzky 地址重载后自动迁移为 `builtin://gitv` 并正常播放 54 频道；实体电视（Panasonic 5S72Z_G20S，Android 8.0 / WebView 62，1920×1080，ADB `192.168.31.175:5555`）`adb install -r` 从 2.6.2（versionCode 25）直接覆盖升级到 2.6.4（versionCode 27），启动自动进入全屏直播播放 CCTV4 中文国际，画面清晰（截图目检） |
| 2.6.3 / 2.1.8 / 2.2.1（全端 · 更名暮见 + 更新日志） | 2026-12-30 | **品牌整体更名为「暮见」（MuJian）**：仓库内全部旧品牌中文文案、应用显示名、产物 / 目录名、文档均改为「暮见」；**图片 Logo 重新生成**（幕布 + 光柱 + 「暮见」字标，源图 `generated-images/mujian_logo.png` 2048px）：`web/assets/logo.png`、`macos/Resources/Logo.png` / `AppIcon.icns`、`ios/.../AppIcon-1024.png`、`android` 与 `androidtv` 各密度 `ic_launcher.png`、`androidtv` `banner.png`（重绘为暮见 + 好戏，这就开场）、`windows/icon.ico`；**各端内置更新日志**：新增共享 `web/changelog.js`（19 条版本记录，v2.0.0 起，含全部版本更新内容）+ 我的页「更新日志」按钮与滚动弹层（`style.css` `.cl-btn` / `.cl-sheet` / `.cl-item`，`app.js` `open-changelog`/`cl-close`/`cl-mask`，Esc 可关）；Android TV 设置弹层内嵌紧凑版日志；macOS 新增 `Sources/ChangelogView.swift`，MineView 头部加「更新日志」按钮与 sheet；版本号：Android/iOS 2.1.8（versionCode 12 / build 3）、Android TV 2.6.3（versionCode 26）、macOS 2.6.3（build 9）、Windows 2.2.1（PE 2.2.1.7）；`macos/build.sh` 产物统一输出到上级 `dist/` | iPhone 17 模拟器 9/9：`<title>`/「我的」图标与品牌名均为暮见、`upd-btn|已是最新 v2.1.8`、「更新日志」按钮打开弹层 19 条（v2.6.3→v2.0.0，可滚动 3025/611px，关闭正常），截图目检新图标 / 按钮排版 / 弹层正常；三端产物校验内嵌 changelog.js、macOS 二进制含「更新日志」 |
| 2.1.7（Android / iOS · 手机端） | 2026-12-30 | 手机端版本号升至 2.1.7（Android `versionCode 11`、iOS `build 2`），让已装 2.1.6 的客户端能通过「检查更新」/ 启动后台自动检查发现并升级；`web/app.js` `APP_VERSION='2.1.7'`、两端 `build.sh` 与 `Info.plist` 同步、Android 下载 UA `MujianAndroid/2.1.7`；功能同 2.1.6 增补版。GitHub Release v2.1.7 上传 `Mujian-2.1.7-android.apk`（693902B）/ `Mujian-2.1.7-ios-simulator.zip`（2929241B）/ `Mujian-2.1.7-ios-unsigned.ipa`（2921537B），tag v2.1.7 → `a4efc18` | 实测（真实线上）：Android 线上 2.1.6 旧包启动自动发现 v2.1.7 并亮绿点 → 进「我的」→ 更新卡片 → 真实 GitHub 下载 0→36→100%（693902B）→ 授权页 → 系统安装器 Update → 升级为 2.1.7（versionCode 11），重启显示 v2.1.7 / 已是最新；iPhone 17 模拟器 2.1.6 包自动发现 v2.1.7 亮绿点、弹窗显示 2.1.7 更新说明，2.1.7 新包为已是最新 |
| 2.1.6（Android / iOS · 启动自动检查更新 + 绿点） | 2026-12-30 | 打开应用后后台自动检查更新：「我的」页签按钮内加 `<i class="tab-dot" id="tabDot">`（`style.css` `.tab-dot` / `.tab-dot.on` / `@keyframes tabDotPulse`，8px 绿色圆点 + 光晕 + 呼吸脉动，绝对定位在页签图标右上）；`enterApp()` 首次进入主界面 1.5s 后调 `checkUpdate(false)`（静默：不弹窗、不 toast，失败回到 `idle`，无更新保持 `latest` 不亮绿点），发现高于当前版本的 release 时 `UPD.phase='available'`、`UPD.dot=true` 亮绿点（当前已在「我的」页则不亮）；点进「我的」页签（`go('mine')` / `render()`）绿点自动熄灭，按钮已是高亮「发现新版本 vX」，点它仍走原弹窗流程；手动点按钮 `checkUpdate(true)` 行为不变（有更新弹窗、无更新 toast） | 模拟器实测：**iPhone 17 模拟器** 真实 GitHub 启动即自动检测（无操作 1.5s 后 phase idle→checking→latest，无弹窗无绿点）；注入假 release v2.1.7 调 `M.checkUpdate(false)` → phase available、无弹窗、`#tabDot.on` 显示 8px 绿色圆点（`dot=[303,783,10,10]` 在「我的」按钮 `[201,777,195,57]` 内，截图目检为图标右上角发光绿点）；切首页绿点保留、点「我的」后绿点熄灭且按钮高亮「发现新版本 v2.1.7」，再点打开弹窗；**Android（Pixel 9 API 36 模拟器）** 启动后自动检测真实 GitHub 得 latest（无弹窗无绿点），假 feed → 绿点 `[310,789,9,9]` 在「我的」按钮 `[206,783,200,57]` 内（截图目检正常），切首页保留、进「我的」熄灭且按钮 `upd-btn hot|发现新版本 v2.1.7`，点开弹窗正常；重打 `dist/暮见-2.1.6-android.apk`、`dist/暮见-2.1.6-ios-simulator.zip`、`dist/暮见-2.1.6-ios-unsigned.ipa` 并校验内嵌资源 |
| 2.1.6（Android / iOS · 应用内检查更新） | 2026-12-30 | Android 手机版与 iOS 版新增「我的」页「检查更新」：手动点击 → 原生 HTTP 桥拉 GitHub Releases → `pickUpdate()` 按 `Mujian-<版本>-android.apk` / `Mujian-<版本>-ios-unsigned.ipa` 选高于当前版本的最高版本（`verCmp` 前 3 段数字）→ 无更新 toast「已是最新版本 v2.1.6」，有更新按钮高亮「发现新版本 vX」并弹出更新卡片（版本 / 大小 / 日期 / 更新说明 / 底部 iOS 说明），弹窗在 Duo 半折时收进单侧半屏。Web `app.js`：`UPD` 状态机（idle / checking / latest / available / downloading / ready / installing / permission / error）、`checkUpdate` / `updPaint` / `updPrimary` / `updDownload` / `updInstall` / `onUpdateBtn`、全局回调 `window.__mujianUpdateProgress` / `__mujianUpdateState`、`M.checkUpdate` / `M.update` 供自测、`MUJIAN_UPDATE_FEED` 假数据钩子；`style.css` 新增 `.upd-btn` / `.upd-sheet` / `.upd-notes` / `.upd-bar` 等；`ios.css` 新增半折弹窗避让。Android：`downloadUpdate / installUpdate / openUrl` 桥 + `mujian-update` 自建下载线程（进度、超时重试 3 次、`.part` 原子改名）+ `UpdateProvider`（content:// 交系统安装器）+ `REQUEST_INSTALL_PACKAGES`。iOS：`mujianIOS.openUrl` → Safari 打开发布页（系统不允许自装 ipa） | 模拟器实测：**Android（Pixel 9 API 36，CDP 驱动 WebView）**——「我的」按钮「检查更新」→ 真实 GitHub 检查得「已是最新 v2.1.6」；假 feed v2.1.7 → 弹窗「发现新版本 v2.1.7」含更新说明；点「下载并安装」本地限速源进度 0%→5→10→…→95→100%（约 3.5s，693902 字节）；自动跳系统「安装未知应用」授权页，开开关返回后点「继续安装」弹出系统安装器「Do you want to update this app?」，点 Update → 「App installed」（`lastUpdateTime` 更新为当次时间）→ Open 应用正常启动；**iOS（Duo 模拟器 EB2DFB6C）**——真实 GitHub 检查得「已是最新 v2.1.6」；假 feed → 按钮高亮「发现新版本 v2.1.7」、弹窗文案 / 更新说明 / 「前往下载」正确、`openUrl` 收到发布页地址；弹窗在闭合外屏 678×466（[119,81,440,304]）、展开 669×951（[115,324,440,304]）、半折横带 669×951（y=100..404 < 折痕 455.5）、半折竖带 951×669（x=16..440 < 折痕 455.5）均完整在窗口内且避开折叠带，截图目检正常；**回归**：iPhone 17 34/34、iPad 23/23、Duo 播放器 18/18 全过；真机未测（ipa 未签名） |
| 2.1.6（iOS · iPhone Duo 适配） | 2026-12-30 | iPhone Duo 折叠屏适配（沿用 2.1.6 版本号，重打模拟器 zip / 真机 ipa）：① 原生 `App.swift`：iOS 27.1+ `UIHingeInteraction` 检测铰链（closed / partiallyOpen / fullyOpen + 角度）→ 首次检测即 `AppDelegate.flexibleDevice = true`（`supportedInterfaceOrientationsFor` 返回 `.allButUpsideDown`、`setOrientation` 直接 return、播放器不请求旋转 / 不隐藏系统状态栏）；`layoutPayload()` + `pushLayout()` 在首次加载、窗口尺寸变化、铰链变化时把窗口尺寸、size class、四边 `safeAreaInsets`、`verticalBarEdge`、铰链、`reservedRegions(.occlusion / .division)` 推给页面（`window.mujianIOS.layout` + `mujianlayout` 事件，JSON 签名去重）；② Web `app.js`：`initDuo()` 把安全区 / 贴边遮挡区（整块落在安全区内或距边 ≤2pt 的才并入对应侧留白；iPad 顶部悬浮胶囊等内部遮挡忽略）/ 窗口宽高 / 折叠带写成 `html` CSS 变量，切 `html.duo`（铰链检测或 `layout.flex`，sessionStorage 记住）、`duo-fold-v` / `duo-fold-h` 类；`ppIsFlexible() = ppIsPad() || html.duo` 统一 iPad 与 Duo 的播放器分支（不切 `land`、不调 `setOrientation('sensor')`、全屏胶囊固定「全屏」→ `webkitEnterFullscreen`、`M.back()` 不误进横屏全屏）；③ `web/ios.css`：顶栏 / 页面 / 底栏 / 播放器 HUD / 面板四边安全区改用 `--mj-safe-*`（闭合外屏竖屏 466×678 右侧 84pt 竖条与右上摄像头区不再遮住搜索按钮；展开竖屏 669×951 顶部 82pt 竖排状态栏留白）；半折竖带（951×669，折痕 x=455.5 宽 40）内容 `column-count:2` + 固定栏宽（`--mj-col-w`）避让折叠带、整块 section / 网格不跨折痕，顶栏 / HUD / 面板 / 中央播放钮收进左半屏，底栏两钮按 `var(--mj-div-x)` 与 `column-gap` 各占一半屏（各居中于左右半屏）；半折横带（669×951，折痕 y=455.5 高 40）顶栏 + `#view`（高度 `var(--mj-div-y) - var(--mj-top-h)` 独立滚动）+ 底栏贴折痕上方（`top: calc(var(--mj-div-y) - var(--mj-tab-h))`）都在上半屏，播放器 `.pp-stage` 收上半屏、`.pp-play` 移到上半屏中心、`.pp-bottom` 在下半屏底、`.pp-sheet max-height` 限于下半屏；`ResizeObserver` 跟踪顶栏 / 底栏高度写入 `--mj-top-h / --mj-tab-h` | 模拟器实测（Xcode 27.3 / 模拟器 iOS 27.3，iPhone Duo `EB2DFB6C-…`，Device Hub 驱动展开 / 半折 / 闭合 / 旋转各姿态 + `simctl io --display=1/3` 截图）：**全展开横屏 951×669**（`html.duo`，安全区 right 84 + 遮挡区右缘 84×124 已避开，5 列网格、搜索按钮不被状态栏覆盖）播放器自测 12/12（直通起播原生 HLS 1920×960、文案「全屏」、无 `land`、HUD back/title 与四枚胶囊避让 right 84、面板 680 居中、系统全屏进入 / 退出续播、返回直接回首页）；**全展开竖屏 669×951**（安全区 top 82，顶栏 150.5 高让过竖排状态栏、内容 4 列、底栏两栏）；**半折竖带 951×669**（`duo-fold-v`，fold x=455.5 w=40 active；自测 12/12：HUD 子元素 maxRight=440<455.5、四胶囊单行、中央播放钮 x=194 左半屏中心、面板 424 宽在左半屏、系统全屏 / 退出续播 / 返回）首页截图目检左右两栏各自完整、无卡片被折痕切开、底栏两钮各居中于半屏；**半折横带 669×951**（`duo-fold-h`，fold y=455.5 h=40 active；自测 12/12：视频区 669×456 在上半屏、播放钮上半屏中心、底部胶囊 y=867..903 在下半屏、面板 y=496 起占下半屏、系统全屏 / 退出续播 / 返回）首页截图目检内容 / 底栏在上半屏、下半屏留黑；**闭合外屏竖屏 466×678**（`html.duo` 无 fold 类，安全区 right 84 / bottom 34，遮挡区右上 82×84 + 传感器 37×37 active；搜索按钮 right=361 < 384、卡片 right=368 < 384、底栏右钮 376 < 384 均不被遮挡）播放器自测 12/12；**闭合外屏横屏 678×466**（系统全屏旋转期间实测 `safe.l=84` 顶栏左内边距吃到，返回钮 x=98）播放器自测 12/12；**播放中姿态变化**：全展开竖屏播放 → Device Hub 旋转为全展开横屏 → 半折竖带，视频连续播放 0.1s→15.6s 不暂停、HLS readyState 4、5 次布局变化播放钮自动移到左半屏中心 (194,301)，HUD 跟随；**回归**：iPhone 17 34/34、iPad Pro 11-inch (M5) 23/23 全过（iPad 悬浮遮挡区不误加留白，网格仍 3 列）。真机 iPhone Duo 未测试（ipa 未签名） |
| 2.2.0（Windows） | 2026-12-30 | Windows 侧栏版：① 播放时保留顶栏、下方左右分栏——左侧固定播放器（返回 / 片名 / 集数·清晰度独立标题行、画面、底部线路 / 清晰度 / 选集条折行 + 选集纵向滚），右侧 372px「边看边找」栏（推荐 3 列海报 / 频道子分类 + 排序 + 触底加载更多 / 独立搜索分页 / 侧栏详情简介展开·线路·选集·收藏 / 点击选集或「播放 第N集」直接换片并回列表）；② 开始播放收起详情浮层（清空 `S.detail`、不写侧栏共享状态，侧栏状态独立 `SB` 对象），左「返回」/ Esc / `M.back()` / 顶栏导航 / 顶栏搜索提交均结束播放回原栏目并恢复主列表滚动位置，右栏 `#sbSearch` 内 Esc 只清空搜索；③ 同步 mac 2.6.1 窄窗修复：首页专题片单改自适应换行网格、频道 / 子分类 / 排序标签条折行、选集条折行 + 128px 纵滚、≤1140px 收窄顶栏搜索框；④ 收藏逻辑抽出 `toggleFavorite` 供主详情与侧栏详情共用。仅 Electron 壳生效（`html.win-side` + `web/side.css`），Android / TV / 浏览器零变化。版本 2.2.0 / PE FileVersion 2.2.0.6 | 本机 macOS 以 Electron 37 壳 + CDP 实测（1360×852 与模拟 1000×680）：进入分栏、右栏推荐 / 频道（21→42 条触底加载）/ 排序 / 子分类 / 搜索（有结果、无结果、清空、Esc 不清播放）/ 侧栏详情（收藏进「我的」、换线路、点集换片、返回列表恢复滚动）、左返回 / Esc / `M.back()` 恢复原栏目与滚动、播放中点顶栏导航与提交搜索、非播放回归（专题 / 详情 / 收藏 / 筛选）均通过；Windows 真机未测 |
| 2.6.2（电视版） | 2026-12-30 | 修复详情弹两次：`loadGuesses()` 返回后不再整体 `renderDetailHost()`，改为局部刷新抽出的 `detailGuessesHtml(d)` / `#detailGuesses` 容器（仅当详情仍在加载或数据已换才整层重渲染），`fade` / `rise` 入场动画不再重播、焦点留在「立即播放」；「换一批」同样局部追加。版本 2.6.2 / versionCode 25 | 真机盒子（Android 8.0 / WebView 62，1920×1080）实测：弹层创建两次 → 一次（`tvInfoTip 27ms → sheet-mask 1306ms`），12 张推荐到位、焦点保持，换一批 12→24 不重建弹层，真实按键回归通过 |
| 2.6.1（电视版） | 2026-12-30 | 详情加载提示改为角落动态省略号：`renderDetailHost()` 加载中且在电视端时清空 `#detailHost`（不渲染加载对话框 / 遮罩），改在屏幕右下角（`html.tv .tv-loadtip`，`position:fixed; right:44px; bottom:40px; z-index:70`）显示半透明胶囊「加载影片信息」+ 三颗圆点 `.tv-loadtip-dots i`（`tvLoadDot` 1.2s 循环、0/.18s/.36s 错峰上浮点亮）；数据 / 错误到达、关闭详情、加载中返回均经 `renderDetailHost()` 首行 `tvInfoTip(false)` 移除，过期响应丢弃；详情就绪焦点直落「立即播放」；仅 `html.tv` 生效。版本 2.6.1 / versionCode 24 | 真机盒子（Android 8.0 / WebView 62，1920×1080）实测：加载期无对话框、仅右下角提示（194×53、动画运行）、约 1.2s 后正常弹出详情且焦点在「立即播放」；延迟接口 6s 复现提示常驻、加载中返回立即取消且过期响应不弹详情；真实按键回归通过 |
| 2.6.0（电视版） | 2026-12-30 | 电视版点播播放器重做：① 缓冲 / 解析 / 切换 / 重缓冲 / 错误背景改用当前影片展示图（`.tvp-bg > img` 模糊压暗铺满 + 暗角，`is-loading` 显示、起播淡出）；② 起播即整屏只留视频、HUD 默认隐藏，确定键呼出控制层（上方片名 + 集数·清晰度、正中暂停 / 播放钮、下方 数据源 / 清晰度 / 选集 胶囊），选项确定弹底部面板切换线路 / 清晰度 / 选集并续播、标签与副标题同步；暂停常驻，播放中 5 秒无操作自动隐藏回主画面；加载中隐藏暂停钮；错误态 HUD 隐藏、焦点落「重试」、恢复回主画面；媒体键直接播放暂停 + OSD，主画面左右键快进快退 10 秒；返回逐层 面板 → 控制层 → 主画面 → 退出播放；③ 控制层可移回主画面（暂停钮按上 / 返回 / 自动隐藏），面板 ✕ 不可聚焦，横向滚动条只滚自身；④ `tv.js` 导航重写 `pickDir`（参照 AOSP FocusFinder 矩形方向判定 + 加权得分、Leanback / norigin 同区域与光束优先，行尾停住、横向光束外按垂直偏移判跨行）。版本 2.6.0 / versionCode 23 | 模拟器 Pixel 9 API 36 1920×1080 实测：缓冲展示图、HUD 布局与暂停常驻 / 自动隐藏、焦点环、数据源（18 项）/ 清晰度（超清→标清）/ 选集（第01集→第03集）切换续播、返回链路、错误态焦点、首页 / 顶栏 / 我的 / 搜索 / TV 频道菜单导航回归均通过；真机盒子（Android 8.0 / WebView 62，1920×1080）2026-12-30 补测全量通过 |
| 2.1.6 | 2026-12-30 | Android 手机版：缓冲 / 加载界面背景改用当前影片展示图（模糊压暗铺满，播放后淡出）；界面锁竖屏不随陀螺仪转，播放器打开期间跟随传感器横持自动全屏（`FULL_SENSOR`，不依赖系统自动旋转开关），退出播放回到竖屏锁定；版本 2.1.6 / versionCode 10 | 模拟器 Pixel 9 API 36 实测：加载 / 解析 / 缓冲 / 重缓冲 / 横屏缓冲均显示封面背景；旋转自动全屏、返回竖屏续播、退出后 4 姿态旋转列表不变、系统自动旋转关闭仍可自动全屏 |
| 2.1.5 | 2026-12-30 | Android 手机版「我的」头部排版：图标右侧不再空白，标题 / 平台版本标签 / 描述改排在图标右侧并自动换行；仅 `app.mujian.android`；版本 2.1.5 / versionCode 9 | 模拟器 Pixel 9 API 36 412×846 实测：头部 169→76 高，文字块在 76px 图标右侧；360 / 320 窄视口无溢出 |
| 2.1.4 | 2026-12-29 | Android 手机版取消详情页直通播放 + 手机全屏播放器：点卡片直接以第一线路 + 第一清晰度起播；点画面出 HUD（片名左上、暂停钮正中、线路/清晰度/选集/全屏胶囊在底部），1 秒自动隐藏；底部面板切换线路 / 清晰度 / 选集并续播；横屏自动沉浸式全屏、竖屏点「全屏」自动切横屏；返回键分层；`AndroidBridge.setOrientation / setFullscreen`；版本 2.1.4 / versionCode 8 | 模拟器 Pixel 9 API 36 原生 412×846 @2.625 实测：直通起播、HUD 与 1 秒自动隐藏、暂停恢复、面板三项切换、横屏 924×412 无系统栏、旋转自动进出全屏、返回键与加载取消 |
| 2.1.3 | 2026-12-29 | Android 手机版顶栏搜索恢复并改为历史下拉：保留顶栏搜索框，点击弹下拉显示搜索历史（本机 `mujian.searchHistory`，≤16 条去重置顶，输入过滤，可清空），点历史项 / 回车 / 「搜索」出结果，结果页仅「‹ 返回 + 关键词」+ 结果网格，返回回来源页（首页或「我的」）；底栏仍「首页 / 我的」两栏，仅 `app.mujian.android`；版本 2.1.3 / versionCode 7 | 模拟器 Pixel 9 API 36 手机视口与真实 1080 布局实测：下拉空态 / 历史 / 过滤 / 清空 / 选历史 / 硬件返回键两步返回全部通过 |
| 2.1.2 | 2026-12-29 | Android 手机版精简：去掉「筛选」「搜索」两个独立页面与顶栏搜索框，底部只留「首页 / 我的」（仅 `app.mujian.android`，`html.and-lite`）；修复首页顶部频道标签、频道内子分类与排序标签条在选中刷新后横向滚动位置归零、弹回最左端的问题（重绘前记录 `scrollLeft` 重绘后还原，加载中不再抹掉标签条）；版本 2.1.2 / versionCode 6 | 模拟器 Pixel 9 API 36 手机视口（411×850 @2.625）实测：底栏两栏、无搜索框、筛选/搜索路由被拦回首页；频道条 263、子分类条 1072 选中重绘后保持且选中标签可见 |
| 2.6.2 | 2026-12-29 | macOS 小窗版新增进度拖动：小窗画面底部叠 3pt 细进度条（命中区 22pt），显示已播/总时长比例，点击或拖动跳转（拖动时 9pt 滑块 + 时间气泡），由 `PlayerModel` 0.25s 周期观察者驱动；窗口拖动限定在画面（进度条以外）与控制条，进度条拖动不会带动小窗。版本 2.6.2 / build 8 | 本机实跑小窗版：拖动进度条从约 5% 到约 72% 画面跳到对应剧情并续播、点击 25% 处跳转、拖控制条移动小窗位置、点画面暂停/继续均正常；退出后无残留进程 |
| 2.6.1 | 2026-12-29 | macOS 窄窗口排版修复：首页推荐 / 专题 / 筛选 / 搜索 / 我的 / 精选详情卡片墙改为自适应列网格（`VodCard` 支持跟随列宽，`width: nil`），窗口窄时自动减列换行、卡片伸缩填满，不再有卡片被窗口右缘裁掉；首页频道标签、侧栏版分类标签、频道子分类标签、播放器线路与选集改 `FlowLayout` 自动折行（选集用 `FlowScroll` 超过 128pt 纵向滚动），移除全部横向 `ScrollView`，普通鼠标滚轮也能到达所有条目；版本 2.6.1 / build 7 | 本机实跑（主版本与侧栏版窗口缩到 1060×760）：首页热门推荐 6 列 + 2 行完整显示「广州风云」，下滚专题片单 6 列网格无裁切；筛选结果 6 列自适应；侧栏版最小宽下左侧线路/选集两行折完、右侧分类标签两行折完、3 列海报完整 |
| 2.6.0 | 2026-12-29 | macOS 新增「边播边逛」并拆两个同号变体：主版本「暮见」全屏播放顶栏加「小窗」，缩成右下角可拖动小窗（同一 AVPlayer 不断播，窗口内钳制），小窗为无原生控制条的紧凑条（播放/暂停、标题、放大、关闭，点击画面切换播放/暂停）；小窗期间主界面可滚动/筛选/搜索/开其他影片详情并直接换片；`startPlay` 自动收起详情，全屏「返回」一步回列表。变体「暮见·侧栏版」（`app.mujian.mac.sidebar`，可执行 `MuJianSidebar`）左侧固定播放画面、右侧 372pt「边看边找」栏：热门推荐 / 频道分类（子分类 + 排序 + 无限滚动）/ 搜索 + 侧栏内紧凑详情（线路、选集、收藏、播放即换片）；播放中点左侧导航结束播放并切换栏目；两版本共用同一份本地历史/收藏 | 本机实跑验证（主版本小窗、侧栏版分栏与侧栏详情/换片/返回） |
| 2.5.1 | 2026-12-29 | 电视版修复弹层返回焦点：频道菜单顶栏按钮（找台 / 节目单 / 设置）与菜单内「播放诊断」点进去后，按返回键焦点回到触发它的那个按钮，不再跳回当前播放/预览的频道卡片；设置内打开诊断时返回逐级关闭（诊断 → 设置），焦点逐级回到「播放诊断」→「设置」按钮 | 模拟器（API36）实跑验证：预览测试二台时从「设置」返回焦点回「⚙ 设置」按钮、再返回关闭菜单续播；节目单 / 找台 / 诊断（含设置内诊断两级返回）均回到原按钮 |
| 2.5.0 | 2026-12-29 | 电视版补齐 8 项常用必要能力：频道收藏/最近观看/找台搜索、数字键选台、起播后假活卡顿二次看门狗（解码帧数判据）、多信号源管理与本地 M3U 导入、可选 XMLTV EPG 节目单、设置备份导出恢复、播放诊断。原生层新增数字键映射、频道卡片 OK 长按（380ms）、文件选择与本机备份桥；EPG 按需加载不进影视热路径 | 模拟器（API36）与真机盒子（Android 8.0 / WebView 62）均全量验证通过：数字键选台、收藏与收藏分类、最近观看、搜索、EPG 自动发现与节目单、播放诊断、多源添加、本地 M3U 导入、备份导出恢复、假活断流自动切备线、影视首页/详情与背景滚动锁定回归 |
| 2.4.1 | 2026-12-29 | 电视版启动兜底：TV优先启动/进入 TV 续播的频道所有备线均失败时，自动按最近距离切换到好频道（优先已知可播频道，其次按距离逐试，最多 30 次），不再停在坏频道错误页；好频道记录 `mujian.tv.good`（主播放与菜单预览播成功均记录） | 真机盒子（Android 8.0）验证通过：已知好频道兜底、无记录按距离兜底、混合源优先已知可播、全坏源有界收敛错误页、手动换台不走兜底、默认源恢复后正常首频道起播 |
| 2.4.0 | 2026-12-28 | 电视版 TV 观看体验重做：进入 TV 即全屏「看电视」（顶栏/底栏收起隐藏），上下换台、左右换片源、菜单键/确定键调出频道菜单、返回键确认是否返回影视页；频道菜单右侧新增静音实时预览小窗（焦点停留约 0.8s 起播、主画面暂停释放解码、多备线依次尝试）；修复预览全备线失败循环；透明 poster 去除 WebView 默认大播放图标 | 模拟器全量验证通过；真机盒子（Android 8.0，次日复测最终构建）全量通过 |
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
| 2.1.1 | 2026-12-28 | 多端打包：应用内 Logo 换带「暮见」字标满版版；代码旧命名统一 `mujian`（存储键自动迁移）；新增 Windows（Electron 37）与 Android（WebView + 原生桥）实现 |
| 2.1.0 | 2026-12-27 | 更名「暮见」，新绘品牌图标（幕布 + 光柱 + 「暮见」字标），Bundle ID 改为 `app.mujian.mac` 并迁移旧偏好 |
| 2.0.1 | 2026-12-27 | 修复播放只有声音没画面：主清单锁定 H.264/avc1 一路，避开 macOS 无法解码的 HEVC-in-TS |
| 2.0.0 | 2026-12-27 | macOS 原生首位版本：SwiftUI 重写，去广告 / 登录 / 游戏中心 / 独家大瓜 |

更详细的协议、接口清单、状态与限制见 [docs/关键信息-暮见.md](docs/关键信息-暮见.md)。

## 免责声明

- 本项目**仅供个人学习、研究与技术交流**，不得用于任何商业用途。
- 本项目不含任何影视内容，不托管、不代理、不分发任何视频流；所有内容与接口均来自第三方，其合法性、准确性、可用性由第三方负责。
- 请于下载/构建后 24 小时内删除；因使用本项目产生的任何法律与版权责任由使用者自行承担。
- 若相关权利方认为本项目侵犯其权益，请提出，将立即移除相关代码。
- 本项目与任何内容提供方、Electron / hls.js / Android 等开源项目无隶属或背书关系。

## 许可

代码以 [MIT License](LICENSE) 开源；`web/vendor/` 下的 hls.js（Apache-2.0）与 spark-md5（MIT）版权归各自作者所有。
