import SwiftUI

/// 单条版本更新记录（macOS 原生版内置；与 web/changelog.js 数据保持一致）
struct ChangelogEntry: Identifiable {
    let id = UUID()
    let version: String
    let platform: String
    let date: String
    let items: [String]
}

enum ChangelogData {
    static let entries: [ChangelogEntry] = [
        ChangelogEntry(version: "2.7.9", platform: "Android TV", date: "2026-12-31", items: [
            "修复偶发报错「请求非法: 重复请求」：多线路对冲时每次尝试单独生成 requestId 并重新签名，避免服务端把并发请求判重",
            "只采纳信封 result:true 的响应，业务失败继续等其他线路；全部线路都回重复请求时自动换新 requestId 重试，仍失败则提示「服务繁忙，请稍后重试」"
        ]),
        ChangelogEntry(version: "2.2.4", platform: "Android 手机", date: "2026-12-31", items: [
            "修复偶发报错「请求非法: 重复请求」：多线路对冲时每次尝试单独生成 requestId 并重新签名，避免服务端把并发请求判重",
            "只采纳信封 result:true 的响应，业务失败继续等其他线路；全部线路都回重复请求时自动换新 requestId 重试，仍失败则提示「服务繁忙，请稍后重试」"
        ]),
        ChangelogEntry(version: "1.0.10", platform: "Android 手机（含 TV 功能）", date: "2026-12-31", items: [
            "修复偶发报错「请求非法: 重复请求」：多线路对冲时每次尝试单独生成 requestId 并重新签名，避免服务端把并发请求判重",
            "只采纳信封 result:true 的响应，业务失败继续等其他线路；全部线路都回重复请求时自动换新 requestId 重试，仍失败则提示「服务繁忙，请稍后重试」"
        ]),
        ChangelogEntry(version: "2.2.4", platform: "iOS", date: "2026-12-31", items: [
            "修复偶发报错「请求非法: 重复请求」：多线路对冲时每次尝试单独生成 requestId 并重新签名，避免服务端把并发请求判重",
            "只采纳信封 result:true 的响应，业务失败继续等其他线路；全部线路都回重复请求时自动换新 requestId 重试，仍失败则提示「服务繁忙，请稍后重试」"
        ]),
        ChangelogEntry(version: "2.2.5", platform: "Windows", date: "2026-12-31", items: [
            "修复偶发报错「请求非法: 重复请求」：多线路对冲时每次尝试单独生成 requestId 并重新签名，避免服务端把并发请求判重",
            "只采纳信封 result:true 的响应，业务失败继续等其他线路；全部线路都回重复请求时自动换新 requestId 重试，仍失败则提示「服务繁忙，请稍后重试」"
        ]),
        ChangelogEntry(version: "2.7.2", platform: "macOS", date: "2026-12-31", items: [
            "修复偶发报错「请求非法: 重复请求」：多线路对冲时每次尝试单独生成 requestId 并重新签名，避免服务端把并发请求判重",
            "只采纳信封 result:true 的响应，业务失败继续等其他线路；全部线路都回重复请求时自动换新 requestId 重试，仍失败则提示「服务繁忙，请稍后重试」"
        ]),
        ChangelogEntry(version: "2.7.1", platform: "macOS", date: "2026-12-31", items: [
            "客户端内「最大化」时自动收起底部「数据源 · 剧集」面板（侧栏TV版同步收起底部备线面板），画面真正铺满窗口；退出最大化自动恢复原展开状态",
            "新增窗口置顶：播放顶栏「置顶 / 已置顶」一键把窗口浮在其他应用之上，菜单「窗口置顶」或 ⇧⌘T 同样可切换（三变体均可用）"
        ]),
        ChangelogEntry(version: "2.7.0", platform: "macOS", date: "2026-12-31", items: [
            "新增独立变体「暮见·侧栏TV版」（Bundle ID app.mujian.mac.sidebartv）：侧栏版全部能力 + 电视直播，可与主版本 / 侧栏版同时安装",
            "侧栏TV版左侧导航在「搜索」与「我的」之间新增「电视」：内置 54 个央卫视高清频道（央视频道 / 卫视频道 / 少儿频道），支持分类、收藏、最近观看与频道搜索",
            "直播播放：多备线自动切换（连接超时或播放失败自动换下一条并记住可用线路），上一台 / 下一台循环换台，播放时右侧「换台」面板点选即切",
            "侧栏版 / 侧栏TV版播放时新增客户端内「最大化」：窗口内铺满播放、收起左侧导航与右侧面板，点「还原分栏」或按 Esc 恢复，不中断播放"
        ]),
        ChangelogEntry(version: "2.7.8", platform: "Android TV", date: "2026-12-31", items: [
            "修复实体电视（Android 8 / WebView 62）上影视点播进度条不显示：进度条容器改为显式宽度，不再被旧内核收缩成 180px，轨道正常铺满",
            "进度条时间与轨道的间距改用 margin（旧内核不支持 flex gap）；滑块尺寸与垂直居中修正"
        ]),
        ChangelogEntry(version: "2.7.7", platform: "Android TV", date: "2026-12-31", items: [
            "影视点播播放新增进度条：底部常驻细进度线（控制层隐藏时也可见）+ 呼出控制层后显示已播 / 总时长与进度条",
            "遥控器可在控制层内聚焦进度条：左右键快进 / 快退 10 秒，确定键播报当前时间；主画面左右键快进快退保持不变"
        ]),
        ChangelogEntry(version: "1.0.9", platform: "Android 手机（含 TV 功能）", date: "2026-12-31", items: [
            "检查更新改用静态更新清单（Release 附件 update.json + raw 镜像），不再受 GitHub API 匿名限流影响",
            "全部通道失败时提示改为中文，并新增「打开发布页」按钮直接前往 GitHub Releases 手动下载"
        ]),
        ChangelogEntry(version: "2.2.3", platform: "Windows", date: "2026-12-31", items: [
            "隐藏全部短剧内容：去掉「短剧」频道与专区，推荐、专题、筛选、搜索、猜你喜欢中过滤短剧"
        ]),
        ChangelogEntry(version: "1.0.8", platform: "Android 手机（含 TV 功能）", date: "2026-12-31", items: [
            "同步手机版影视播放进度条：底部常驻细进度线，点画面呼出控制层后可查看已播 / 总时长并拖动跳转",
            "拖动进度条时控制层保持常亮，松手后 3.5 秒自动隐藏"
        ]),
        ChangelogEntry(version: "2.2.2", platform: "Android / iOS", date: "2026-12-31", items: [
            "影视全屏播放新增进度条：底部常驻细进度线，点画面呼出控制层后可查看已播 / 总时长并拖动跳转",
            "拖动进度条时保持控制层常亮，松手后 3.5 秒自动隐藏"
        ]),
        ChangelogEntry(version: "2.6.6", platform: "macOS", date: "2026-12-31", items: [
            "新增海报 / 封面图片磁盘缓存（上限 300MB，按最近使用淘汰）：先读本地缓存，未命中再联网下载并落盘"
        ]),
        ChangelogEntry(version: "2.2.4", platform: "Windows", date: "2026-12-31", items: [
            "新增海报 / 封面图片磁盘缓存（上限 300MB，按最近使用淘汰）：先读本地缓存，未命中再联网下载并落盘"
        ]),
        ChangelogEntry(version: "2.2.1", platform: "Android / iOS", date: "2026-12-31", items: [
            "新增海报 / 封面图片磁盘缓存（上限 300MB，按最近使用淘汰）：先读本地缓存，未命中再联网下载并落盘"
        ]),
        ChangelogEntry(version: "2.7.6", platform: "Android TV", date: "2026-12-31", items: [
            "新增海报 / 封面图片磁盘缓存（上限 300MB，按最近使用淘汰）：先读本地缓存，未命中再联网下载并落盘，首页与筛选海报第二次打开直接读缓存"
        ]),
        ChangelogEntry(version: "1.0.7", platform: "Android 手机（含 TV 功能）", date: "2026-12-31", items: [
            "新增海报 / 封面图片磁盘缓存（上限 300MB，按最近使用淘汰）：先读本地缓存，未命中再联网下载并落盘，首页与筛选海报第二次打开直接读缓存"
        ]),
        ChangelogEntry(version: "2.6.5", platform: "macOS", date: "2026-12-31", items: [
            "隐藏全部短剧内容：去掉「短剧」频道与专区，推荐、专题、筛选、搜索、猜你喜欢中过滤短剧"
        ]),
        ChangelogEntry(version: "2.2.0", platform: "Android / iOS", date: "2026-12-31", items: [
            "隐藏全部短剧内容：去掉「短剧」频道与专区，推荐、专题、筛选、搜索、猜你喜欢中过滤短剧"
        ]),
        ChangelogEntry(version: "2.7.5", platform: "Android TV", date: "2026-12-31", items: [
            "隐藏全部短剧内容：去掉「短剧」频道与专区，首页推荐、专题、筛选、搜索、猜你喜欢中过滤短剧"
        ]),
        ChangelogEntry(version: "1.0.6", platform: "Android 手机（含 TV 功能）", date: "2026-12-31", items: [
            "隐藏全部短剧内容：去掉「短剧」频道与专区，首页推荐、专题、筛选、搜索、猜你喜欢中过滤短剧"
        ]),
        ChangelogEntry(version: "2.7.4", platform: "Android TV", date: "2026-12-31", items: [
            "图标与横幅右上角换回「TV」文字标识（与 2.7.2 一致）"
        ]),
        ChangelogEntry(version: "2.7.3", platform: "Android TV", date: "2026-12-31", items: [
            "应用图标与横幅右上角的 TV 字样换成小电视图案"
        ]),
        ChangelogEntry(version: "2.7.2", platform: "Android TV", date: "2026-12-31", items: [
            "安装后应用名改为「暮见TV」",
            "应用图标与横幅右上角增加 TV 文字标识"
        ]),
        ChangelogEntry(version: "2.7.1", platform: "Android TV", date: "2026-12-31", items: [
            "频道列表：焦点在最后一个频道按「下」循环回第一个频道；修复按「下」时焦点向右乱跳",
            "从频道菜单点「影视首页」返回后，焦点重置到首页首个影片，不再自动跳回 TV",
            "精简内置频道源：移除失效与高延迟线路 86 条，54 个频道全部保留，改用稳定低延迟源",
            "「刷新信号源」时按钮箭头顺时针旋转，直到刷新完成"
        ]),
        ChangelogEntry(version: "1.0.5", platform: "Android 手机（含 TV 功能）", date: "2026-12-31", items: [
            "点击「刷新信号源」时按钮上的箭头顺时针旋转，直到刷新完成",
            "底栏「TV」与「我的」交换位置，TV 标识换成电视图案",
            "影片加载界面左上角返回箭头居中",
            "首页改为三列卡片，一屏能展示 9 部以上影片",
            "精简内置频道源：移除失效与高延迟线路 86 条，54 个频道全部保留"
        ]),
        ChangelogEntry(version: "1.0.4", platform: "Android 手机（含 TV 功能）", date: "2026-12-30", items: [
            "修复频道台标不显示：内置 54 个频道台标原图打包进应用本地，离线 / 弱网也显示原本的 CCTV / 卫视台标"
        ]),
        ChangelogEntry(version: "1.0.3", platform: "Android 手机（含 TV 功能）", date: "2026-12-30", items: [
            "「刷新信号源」移到标题「TV」同行右上角，找台 / 节目单 / 设置 / 影视首页排在下一行",
            "频道卡片去掉「央视频道 · N 路备线」描述行，台标与频道名整体下移",
            "「播放中」徽标移到卡片右上角不再遮挡台标；正在播放的频道卡片改为七彩流光边框"
        ]),
        ChangelogEntry(version: "1.0.2", platform: "Android 手机（含 TV 功能）", date: "2026-12-30", items: [
            "底栏「电视」改为「TV」，图标与文字排版与「首页 / 我的」统一对称",
            "手机触屏语义：点频道 / 按钮即确定，点空白处即取消返回（频道菜单空白回全屏、频道列表外关闭、全屏点画面回频道菜单）"
        ]),
        ChangelogEntry(version: "1.0.1", platform: "Android 手机（含 TV 功能）", date: "2026-12-30", items: [
            "应用名改为「暮见·TV」",
            "版本号 1.0.1（versionCode 2）"
        ]),
        ChangelogEntry(version: "1.0.0", platform: "Android 手机（含 TV 功能）", date: "2026-12-30", items: [
            "新增独立安卓手机包「暮见·TV」（包名 app.mujian.phonetv）：手机版影视 + TV 版全部看电视功能，底栏新增「电视」入口",
            "手机全屏看电视提供「上一台 / 下一台 / 频道 / 全部频道」触屏按钮，竖屏适配、横屏自动旋转",
            "独立检查更新：仅匹配 Mujian-*-android-phone-tv.apk，后台静默检测、有新版只亮绿点不弹窗，可一键下载安装"
        ]),
        ChangelogEntry(version: "2.7.0", platform: "Android TV", date: "2026-12-30", items: [
            "后台更新检测改为完全静默：发现新版本不再弹任何弹窗或提示条，只在「⚙ 设置」入口亮绿点，点击进入「设置 → 版本与更新」查看"
        ]),
        ChangelogEntry(version: "2.6.9", platform: "Android TV", date: "2026-12-30", items: [
            "新增后台更新检测：启动后静默检查 GitHub Releases 的 TV 新版本，每 2 小时复核；发现新版本时「⚙ 设置」入口亮绿点，全屏看电视不弹窗打扰",
            "设置内新增「版本与更新」：显示当前版本、最新版本号 / 日期 / 包大小与更新说明，支持「检查更新 / 前往下载 / 忽略此版本」"
        ]),
        ChangelogEntry(version: "2.6.8", platform: "Android TV", date: "2026-12-30", items: [
            "修复频道所有备线均无法连接时上/下方向键失效的问题：错误态下仍可用上/下键换台，左右/确定键继续操作「重试 / 切换备线 / 频道列表」按钮",
            "错误提示文案同步说明「按上/下键换台」"
        ]),
        ChangelogEntry(version: "2.6.7", platform: "Android TV", date: "2026-12-30", items: [
            "应用图标与电视横幅换成全新「MJ / mujian」星空品牌视觉（深蓝星空 + 发光字标）"
        ]),
        ChangelogEntry(version: "2.6.4", platform: "macOS", date: "2026-12-30", items: [
            "应用图标与「我的」页品牌图换成全新「MJ / mujian」星空视觉，小窗版 / 侧栏版同步更新"
        ]),
        ChangelogEntry(version: "2.2.2", platform: "Windows", date: "2026-12-30", items: [
            "应用图标、exe 文件图标与界面品牌图换成全新「MJ / mujian」星空视觉"
        ]),
        ChangelogEntry(version: "2.1.9", platform: "Android 手机 / iOS", date: "2026-12-30", items: [
            "应用图标与启动页 / 顶栏 / 我的页品牌图换成全新「MJ / mujian」星空视觉"
        ]),
        ChangelogEntry(version: "2.6.3", platform: "macOS / Android TV", date: "2026-12-30", items: [
            "品牌更名为「暮见」，全套图标 / 字标重新生成（幕布 + 光柱 + 「暮见」）",
            "macOS 小窗版 / 侧栏版：应用图标与「我的」页图标换新，新增更新日志",
            "Android TV：应用图标与电视横幅换新，设置里新增完整更新日志",
            "macOS 产物统一输出到 dist/（与其它端一致）"
        ]),
        ChangelogEntry(version: "2.1.8", platform: "Android 手机 / iOS / Windows", date: "2026-12-30", items: [
            "品牌更名为「暮见」，全部文案、应用名、安装包名、图标换新",
            "Windows 侧栏版：应用名、exe 文件名与文件属性同步为「暮见」，图标换新",
            "手机端 / Windows：「我的」页新增「更新日志」，可查看全部历史版本更新内容",
            "安装未知应用授权提示等应用内文字同步改为「暮见」"
        ]),
        ChangelogEntry(version: "2.1.7", platform: "Android 手机 / iOS", date: "2026-12-30", items: [
            "手机端版本号升至 2.1.7（Android versionCode 11 / iOS build 2）",
            "已装 2.1.6 的客户端可通过应用内「检查更新」或启动后台自动检查发现并升级"
        ]),
        ChangelogEntry(version: "2.1.6", platform: "Android 手机 / iOS", date: "2026-12-30", items: [
            "应用内「检查更新」：我的页点按钮拉取 GitHub Releases 比对版本，有更新弹出更新卡片（版本 / 大小 / 更新说明）",
            "Android 应用内下载 apk 并调起系统安装器（未授权先跳「安装未知应用」授权页，失败自动重试最多 3 次）；iOS 用 Safari 打开发布页下载",
            "启动后台自动检查：打开应用后静默检测，有更新时底部「我的」页签图标右上亮起绿色呼吸小圆点，进入「我的」后熄灭、按钮高亮「发现新版本 vX」",
            "iPhone Duo 折叠屏适配：展开 / 半折 / 闭合 / 旋转自适应布局与原生全屏，避开折叠带",
            "Android 手机：缓冲 / 加载背景改用当前影片展示图；界面锁竖屏，播放中横持自动横屏全屏",
            "iOS / iPadOS 新增版（iPhone 与 iPad 通用）"
        ]),
        ChangelogEntry(version: "2.2.0", platform: "Windows", date: "2026-12-30", items: [
            "新增 Windows 侧栏版：播放时保留顶栏，下方左右分栏",
            "左侧固定播放器（标题行、画面、线路 / 清晰度 / 选集条），右侧 372px「边看边找」栏：推荐 3 列海报、频道子分类 + 排序、触底加载更多、独立搜索分页、侧栏详情 / 线路 / 选集 / 收藏"
        ]),
        ChangelogEntry(version: "2.6.2", platform: "Android TV / macOS", date: "2026-12-29", items: [
            "电视版：修复影片详情 / 影片信息弹出两次；「换一批」改为局部刷新，动画不重播、焦点留在「立即播放」",
            "macOS：小窗新增进度拖动（底部细进度条，拖动显示滑块与时间气泡）"
        ]),
        ChangelogEntry(version: "2.6.1", platform: "Android TV", date: "2026-12-30", items: [
            "详情加载提示改为角落动态省略号，不再弹出加载对话框"
        ]),
        ChangelogEntry(version: "2.6.0", platform: "Android TV / macOS", date: "2026-12-30", items: [
            "电视版：点播播放器重做——缓冲 / 切换 / 重缓冲背景用当前影片展示图，起播即整屏视频、精简 HUD、线路 / 清晰度 / 选集面板、换片续播",
            "macOS：「边播边逛」——播放时顶栏可点「小窗」缩成右下角可拖动小窗，同一播放器不断播，小窗期间可继续浏览、筛选、搜索并直接换片",
            "macOS：新增同号变体「暮见·侧栏版」（独立 Bundle ID，可与主版本同时安装），左侧固定播放 + 右侧「边看边找」"
        ]),
        ChangelogEntry(version: "2.5.1", platform: "Android TV", date: "2026-12-29", items: [
            "修复弹层返回焦点：频道菜单顶栏按钮、设置、播放诊断返回后焦点回到触发按钮，不再跳回频道卡片"
        ]),
        ChangelogEntry(version: "2.5.0", platform: "Android TV", date: "2026-12-29", items: [
            "频道收藏 / 最近观看 / 找台搜索、数字键选台",
            "起播后卡顿二次看门狗、多信号源管理与本地 M3U 导入",
            "可选 XMLTV EPG 节目单、设置备份导出 / 恢复、播放诊断"
        ]),
        ChangelogEntry(version: "2.4.1", platform: "Android TV", date: "2026-12-29", items: [
            "TV 启动 / 续播的频道所有备线失败时，自动切换到已知可播的好频道，不再停在错误页"
        ]),
        ChangelogEntry(version: "2.4.0", platform: "Android TV", date: "2026-12-28", items: [
            "进入 TV 即全屏看电视：上下换台、左右换源、菜单键调出频道菜单、返回键确认",
            "频道菜单右侧新增静音实时预览小窗"
        ]),
        ChangelogEntry(version: "2.3.0 – 2.3.11", platform: "Android TV", date: "2026-12-28", items: [
            "新增直播频道页与 TV 标签：自定义 M3U 信号源、分类展示、同名频道多地址备线、分片超时自动切备线、看门狗",
            "设置弹层：修改信号源、启动优先级、EPG、备份等",
            "界面按 Apple HIG 重做：深色分组面板、胶囊分段导航、焦点放大与形状焦点环",
            "筛选改左右两列、分组可展开收起、选择标签只刷新结果栏；焦点导航与切页性能优化"
        ]),
        ChangelogEntry(version: "2.2.0", platform: "Android TV", date: "2026-12-28", items: [
            "新增 Android TV 独立电视版（app.mujian.tv，遥控器焦点导航 + 十尺界面 + 电视横幅）"
        ]),
        ChangelogEntry(version: "2.1.2 – 2.1.6", platform: "Android 手机", date: "2026-12-29 – 12-30", items: [
            "精简为「首页 / 我的」两页，取消详情页点卡片直通播放（第一线路 + 第一清晰度）",
            "顶栏搜索保留并改为历史下拉（本机记录、去重置顶、可清空）",
            "手机全屏播放器：点画面出 HUD（片名 / 暂停 / 线路 / 清晰度 / 选集 / 全屏），1 秒自动隐藏，面板切换线路清晰度选集",
            "「我的」头部排版重做：图标、标题、平台版本标签、描述自动换行"
        ]),
        ChangelogEntry(version: "2.1.1", platform: "多端", date: "2026-12-28", items: [
            "应用内 Logo 换带字标满版版；代码命名统一 mujian（本地记录自动迁移）",
            "新增 Windows（Electron 37）与 Android 手机（WebView + 原生 HTTP 桥）版"
        ]),
        ChangelogEntry(version: "2.1.0", platform: "macOS", date: "2026-12-27", items: [
            "品牌定名「暮见」，新绘品牌图标（幕布 + 光柱 + 字标），Bundle ID 改为 app.mujian.mac 并迁移旧偏好"
        ]),
        ChangelogEntry(version: "2.0.1", platform: "macOS", date: "2026-12-27", items: [
            "修复播放只有声音没画面：主清单锁定 H.264/avc1 一路，避开无法解码的 HEVC-in-TS"
        ]),
        ChangelogEntry(version: "2.0.0", platform: "macOS", date: "2026-12-27", items: [
            "macOS 原生首个版本：SwiftUI 重写，去掉广告 / 登录 / 游戏中心 / 独家大瓜"
        ])
    ]
}

struct ChangelogSheet: View {
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("更新日志").font(.system(size: 20, weight: .bold)).foregroundStyle(Theme.textPrimary)
                    Text("暮见 · 全部版本更新记录（自 v2.0.0 起）").font(.system(size: 12)).foregroundStyle(Theme.textTertiary)
                }
                Spacer()
                Button("关闭") { dismiss() }
                    .buttonStyle(.plain)
                    .font(.system(size: 12.5, weight: .medium))
                    .foregroundStyle(Theme.textSecondary)
                    .padding(.horizontal, 12).padding(.vertical, 6)
                    .background(Capsule().stroke(Theme.strokeHi, lineWidth: 1))
            }
            .padding(.horizontal, 24).padding(.top, 22).padding(.bottom, 12)
            Rectangle().fill(Theme.stroke).frame(height: 1)
            ScrollView(showsIndicators: true) {
                LazyVStack(alignment: .leading, spacing: 0) {
                    ForEach(ChangelogData.entries) { e in
                        VStack(alignment: .leading, spacing: 7) {
                            HStack(spacing: 8) {
                                Text("v\(e.version)").font(.system(size: 15, weight: .heavy)).foregroundStyle(Theme.mint)
                                Text(e.platform).font(.system(size: 11, weight: .medium))
                                    .padding(.horizontal, 8).padding(.vertical, 2)
                                    .background(Capsule().fill(Theme.mint.opacity(0.14)))
                                    .foregroundStyle(Theme.mint)
                                Spacer()
                                Text(e.date).font(.system(size: 11)).foregroundStyle(Theme.textTertiary)
                            }
                            VStack(alignment: .leading, spacing: 4) {
                                ForEach(e.items, id: \.self) { it in
                                    HStack(alignment: .top, spacing: 6) {
                                        Text("•").font(.system(size: 12.5)).foregroundStyle(Theme.textTertiary)
                                        Text(it).font(.system(size: 12.5)).foregroundStyle(Theme.textSecondary)
                                            .fixedSize(horizontal: false, vertical: true)
                                    }
                                }
                            }
                        }
                        .padding(.vertical, 12)
                        .overlay(alignment: .top) { Rectangle().fill(Theme.stroke).frame(height: 1) }
                    }
                }
                .padding(.horizontal, 24).padding(.top, 4).padding(.bottom, 20)
            }
        }
        .background(Theme.bg)
        .frame(minWidth: 520, idealWidth: 540, minHeight: 560, idealHeight: 600)
    }
}
