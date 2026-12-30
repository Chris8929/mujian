/* 暮见 · 更新日志（全端共用数据；Android 手机 / iOS / Windows / TV / 网页版均读取本文件） */
(function () {
  var DATA = [
    { v: '2.6.9', p: 'Android TV', d: '2026-12-30', items: [
      '新增后台更新检测：启动后静默检查 GitHub Releases 的 TV 新版本，每 2 小时复核；发现新版本时「⚙ 设置」入口亮绿点，全屏看电视不弹窗打扰',
      '设置内新增「版本与更新」：显示当前版本、最新版本号 / 日期 / 包大小与更新说明，支持「检查更新 / 前往下载 / 忽略此版本」'
    ] },
    { v: '2.6.8', p: 'Android TV', d: '2026-12-30', items: [
      '修复频道所有备线均无法连接时上/下方向键失效的问题：错误态下仍可用上/下键换台，左右/确定键继续操作「重试 / 切换备线 / 频道列表」按钮',
      '错误提示文案同步说明「按上/下键换台」'
    ] },
    { v: '2.6.7', p: 'Android TV', d: '2026-12-30', items: [
      '应用图标与电视横幅换成全新「MJ / mujian」星空品牌视觉（深蓝星空 + 发光字标）'
    ] },
    { v: '2.6.4', p: 'macOS', d: '2026-12-30', items: [
      '应用图标与「我的」页品牌图换成全新「MJ / mujian」星空视觉，小窗版 / 侧栏版同步更新'
    ] },
    { v: '2.2.2', p: 'Windows', d: '2026-12-30', items: [
      '应用图标、exe 文件图标与界面品牌图换成全新「MJ / mujian」星空视觉'
    ] },
    { v: '2.1.9', p: 'Android 手机 / iOS', d: '2026-12-30', items: [
      '应用图标与启动页 / 顶栏 / 我的页品牌图换成全新「MJ / mujian」星空视觉'
    ] },
    { v: '2.6.6', p: 'Android TV', d: '2026-12-30', items: [
      '频道预览界面：焦点在频道卡片上停留 2 秒后才加载静音预览，快速翻动焦点不再反复起播浪费流量',
      '等待期间预览框底部显示 2 秒进度条并在说明栏提示「停留 2 秒加载预览…」；已有预览在播时只叠加进度条不盖住画面，停留满 2 秒才切换',
      '焦点移到分类 / 顶部按钮等非频道区域、或直接确定全屏时，取消尚未触发的预览加载',
      '提示文案更新为「上下选择频道，停留 2 秒自动预览」'
    ] },
    { v: '2.6.5', p: 'Android TV', d: '2026-12-30', items: [
      '全屏观看时按确定键：左侧滑出透明频道列表（不打断直播画面），上下选择、确定切换并关闭，返回 / 左键关闭',
      '全屏观看时按返回键：改为打开频道预览界面（右侧静音预览小窗），不再弹「返回影视页？」确认框',
      '频道预览界面里按返回即关闭并回到全屏续播；退出到影视页用预览界面右上角「影视首页」',
      '频道菜单顶部提示文案同步更新'
    ] },
    { v: '2.6.4', p: 'Android TV', d: '2026-12-30', items: [
      '电视频道默认源改为应用内置高清源：央视频道 1–17 + 全国卫视（约 3–4 Mbps，1080P 起播快）',
      '内置源不再依赖外网拉取列表；每个频道自带直连流和备用线路，失效自动换线',
      '设置 → 信号源：内置源与 3 个在线源（mytv-android 频道全 / vbskycn 地方台多 / Collect-IPTV 每 4 小时更新）可一键切换，老的默认源自动迁移',
      '节目单（EPG）自动匹配 51zmt 节目源'
    ] },
    { v: '2.6.3', p: 'macOS / Android TV', d: '2026-12-30', items: [
      '品牌更名为「暮见」，全套图标 / 字标重新生成（幕布 + 光柱 + 「暮见」）',
      'macOS 小窗版 / 侧栏版：应用图标与「我的」页图标换新，新增更新日志',
      'Android TV：应用图标与电视横幅换新，设置里新增完整更新日志',
      'macOS 产物统一输出到 dist/（与其它端一致）'
    ] },
    { v: '2.1.8', p: 'Android 手机 / iOS / Windows', d: '2026-12-30', items: [
      '品牌更名为「暮见」，全部文案、应用名、安装包名、图标换新',
      'Windows 侧栏版：应用名、exe 文件名与文件属性（产品名 / 描述）同步为「暮见」，图标换新',
      '手机端 / Windows：「我的」页新增「更新日志」，可查看全部历史版本更新内容',
      '安装未知应用授权提示等应用内文字同步改为「暮见」'
    ] },
    { v: '2.1.7', p: 'Android 手机 / iOS', d: '2026-12-30', items: [
      '手机端版本号升至 2.1.7（Android versionCode 11 / iOS build 2）',
      '已装 2.1.6 的客户端可通过应用内「检查更新」或启动后台自动检查发现并升级',
      '更新弹窗展示本版本更新说明'
    ] },
    { v: '2.1.6', p: 'Android 手机 / iOS', d: '2026-12-30', items: [
      '应用内「检查更新」：我的页点按钮拉取 GitHub Releases 比对版本',
      '有更新弹出更新卡片（版本 / 大小 / 更新说明）：Android 应用内下载 apk 并调起系统安装器（未授权先跳「安装未知应用」授权页，失败自动重试最多 3 次）；iOS 用 Safari 打开发布页下载',
      '启动后台自动检查：打开应用后静默检测，有更新时底部「我的」页签图标右上亮起绿色呼吸小圆点；进入「我的」绿点熄灭，按钮高亮「发现新版本 vX」',
      'iPhone Duo 折叠屏适配：展开 / 半折 / 闭合 / 旋转自适应布局与原生全屏，播放器、面板、更新弹窗、页签避让折叠带',
      'Android 手机：缓冲 / 加载背景改用当前影片展示图（模糊压暗铺满，播放后淡出）',
      'Android 手机：界面锁竖屏，播放器打开期间横持自动横屏全屏（不依赖系统自动旋转），退出播放恢复竖屏',
      'iOS / iPadOS 新增版（iPhone 与 iPad 通用）：「我的」平台标签显示 macOS / Windows / Android / iOS / TV'
    ] },
    { v: '2.2.0', p: 'Windows', d: '2026-12-30', items: [
      '新增 Windows 侧栏版：播放时保留顶栏，下方左右分栏',
      '左侧固定播放器（返回 / 片名 / 集数·清晰度标题行、画面、线路 / 清晰度 / 选集条），右侧 372px「边看边找」栏：推荐 3 列海报、频道子分类 + 排序、触底加载更多、独立搜索分页、侧栏详情简介 / 线路 / 选集 / 收藏'
    ] },
    { v: '2.6.2', p: 'Android TV / macOS', d: '2026-12-29', items: [
      '电视版：修复影片详情 / 影片信息弹出两次；「换一批」同样改为局部刷新，动画不重播、焦点留在「立即播放」',
      'macOS：小窗新增进度拖动（底部细进度条，拖动显示滑块与时间气泡）'
    ] },
    { v: '2.6.1', p: 'Android TV', d: '2026-12-30', items: [
      '详情加载提示改为角落动态省略号，不再弹出加载对话框'
    ] },
    { v: '2.6.0', p: 'Android TV / macOS', d: '2026-12-30', items: [
      '电视版：点播播放器重做——缓冲 / 切换 / 重缓冲背景用当前影片展示图，起播即整屏视频、精简 HUD、线路 / 清晰度 / 选集面板、换片续播',
      'macOS：「边播边逛」——播放时顶栏可点「小窗」缩成右下角可拖动小窗，同一播放器不断播，小窗期间可继续浏览、筛选、搜索并直接换片',
      'macOS：新增同号变体「暮见·侧栏版」（独立 Bundle ID，可与主版本同时安装），左侧固定播放 + 右侧「边看边找」'
    ] },
    { v: '2.5.1', p: 'Android TV', d: '2026-12-29', items: [
      '修复弹层返回焦点：频道菜单顶栏按钮、设置、播放诊断返回后焦点回到触发按钮，不再跳回频道卡片'
    ] },
    { v: '2.5.0', p: 'Android TV', d: '2026-12-29', items: [
      '频道收藏 / 最近观看 / 找台搜索、数字键选台',
      '起播后卡顿二次看门狗、多信号源管理与本地 M3U 导入',
      '可选 XMLTV EPG 节目单、设置备份导出 / 恢复、播放诊断'
    ] },
    { v: '2.4.1', p: 'Android TV', d: '2026-12-29', items: [
      'TV 启动 / 续播的频道所有备线失败时，自动切换到已知可播的好频道，不再停在错误页'
    ] },
    { v: '2.4.0', p: 'Android TV', d: '2026-12-28', items: [
      '进入 TV 即全屏看电视：上下换台、左右换源、菜单键调出频道菜单、返回键确认',
      '频道菜单右侧新增静音实时预览小窗'
    ] },
    { v: '2.3.0 – 2.3.11', p: 'Android TV', d: '2026-12-28', items: [
      '新增直播频道页与 TV 标签：自定义 M3U 信号源、分类展示、同名频道多地址备线、分片超时自动切备线、看门狗',
      '设置弹层：修改信号源、启动优先级、EPG、备份等',
      '界面按 Apple HIG 重做：深色分组面板、胶囊分段导航、焦点放大与形状焦点环',
      '筛选改左右两列、分组可展开收起、选择标签只刷新结果栏；焦点导航与切页性能优化'
    ] },
    { v: '2.2.0', p: 'Android TV', d: '2026-12-28', items: [
      '新增 Android TV 独立电视版（app.mujian.tv，遥控器焦点导航 + 十尺界面 + 电视横幅）'
    ] },
    { v: '2.1.2 – 2.1.6', p: 'Android 手机', d: '2026-12-29 – 12-30', items: [
      '精简为「首页 / 我的」两页，取消详情页点卡片直通播放（第一线路 + 第一清晰度）',
      '顶栏搜索保留并改为历史下拉（本机记录、去重置顶、可清空）',
      '手机全屏播放器：点画面出 HUD（片名 / 暂停 / 线路 / 清晰度 / 选集 / 全屏），1 秒自动隐藏，面板切换线路清晰度选集',
      '「我的」头部排版重做：图标、标题、平台版本标签、描述自动换行'
    ] },
    { v: '2.1.1', p: '多端', d: '2026-12-28', items: [
      '应用内 Logo 换带字标满版版；代码命名统一 mujian（本地记录自动迁移）',
      '新增 Windows（Electron 37）与 Android 手机（WebView + 原生 HTTP 桥）版'
    ] },
    { v: '2.1.0', p: 'macOS', d: '2026-12-27', items: [
      '品牌定名「暮见」，新绘品牌图标（幕布 + 光柱 + 字标），Bundle ID 改为 app.mujian.mac 并迁移旧偏好'
    ] },
    { v: '2.0.1', p: 'macOS', d: '2026-12-27', items: [
      '修复播放只有声音没画面：主清单锁定 H.264/avc1 一路，避开无法解码的 HEVC-in-TS'
    ] },
    { v: '2.0.0', p: 'macOS', d: '2026-12-27', items: [
      'macOS 原生首个版本：SwiftUI 重写，去掉广告 / 登录 / 游戏中心 / 独家大瓜'
    ] }
  ];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  function itemHtml(x) {
    return '<div class="cl-item">' +
      '<div class="cl-top"><span class="cl-v">v' + esc(x.v) + '</span><span class="cl-p">' + esc(x.p) + '</span><span class="cl-d">' + esc(x.d) + '</span></div>' +
      '<ul class="cl-ul">' + (x.items || []).map(function (it) { return '<li>' + esc(it) + '</li>'; }).join('') + '</ul></div>';
  }

  function remove() { var m = document.getElementById('clModal'); if (m && m.parentNode) m.parentNode.removeChild(m); }
  function close() { remove(); }
  function open() {
    remove();
    var m = document.createElement('div');
    m.id = 'clModal'; m.className = 'sheet-mask cl-mask'; m.setAttribute('data-act', 'cl-mask');
    m.innerHTML = '<div class="sheet cl-sheet">' +
      '<button class="close" data-act="cl-close" aria-label="关闭">×</button>' +
      '<div class="cl-title">更新日志</div><div class="cl-sub">暮见 · 全部版本更新记录（自 v2.0.0 起）</div>' +
      '<div class="cl-list">' + DATA.map(itemHtml).join('') + '</div></div>';
    document.body.appendChild(m);
  }
  /* TV 设置弹层里内嵌的紧凑版更新日志 */
  function tvHtml() {
    return DATA.map(function (x) {
      return '<div class="tv-cl-item"><div class="tv-cl-top">v' + esc(x.v) + ' <em>' + esc(x.p) + '</em> <span>' + esc(x.d) + '</span></div>' +
        '<ul>' + (x.items || []).map(function (it) { return '<li>' + esc(it) + '</li>'; }).join('') + '</ul></div>';
    }).join('');
  }

  window.MujianChangelog = { data: DATA, open: open, close: close, remove: remove, tvHtml: tvHtml };
})();
