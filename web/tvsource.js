/*
 * 暮见 · 电视版 TV 信号源（仅 Android TV 壳 MujianTV UA 下启用）
 * - 右上角 TV 标签进入即全屏「看电视」界面（顶栏 / 底栏收起隐藏），上次频道优先，其次第一个频道
 * - 观看态遥控：上下 换台、左右 换片源（备线）、确定键 左侧透明频道列表、返回键 / 菜单键 频道预览界面、数字键 选台
 * - 左侧透明频道列表（2.6.5）：全屏播放时不中断画面，上下选择、确定切换频道并关闭、返回 / 左键关闭
 * - 频道菜单（频道预览界面）：左侧分类 + 频道网格，右侧预览小窗：焦点停在频道约 0.8s 后自动静音预览，确定键进全屏播放
 * - 设置弹层：修改自定义信号源（默认 itvlist.m3u）、启动优先级（影视优先 / TV优先）
 */
(function () {
  'use strict';

  var PHONE_TV = /MujianPhoneTV/.test(navigator.userAgent || '');
  if (!/Mujian(?:Phone)?TV/.test(navigator.userAgent || '')) {
    window.TvSource = {
      render: function () { return ''; }, ensure: function () {}, onAppReady: function () {},
      handle: function () {}, escape: function () { return false; }, remote: function () { return false; },
      onFocus: function () {}, enter: function () {}, leave: function () {},
      isPlaying: function () { return false; }, closePlayer: function () {}
    };
    return;
  }

  var K = {
    source: 'mujian.tv.source',
    priority: 'mujian.tv.priority',   // 'media' 影视优先 | 'tv' TV优先
    legacyResume: 'mujian.tv.resume', // 旧版开关，仅用于迁移
    last: 'mujian.tv.lastChannel',
    good: 'mujian.tv.good',      // 曾经播成功过的频道（组名+频道名），重启兜底时优先挑最近的
    cache: 'mujian.tv.cache',
    fav: 'mujian.tv.fav',        // 收藏频道 key 列表
    recent: 'mujian.tv.recent',  // 最近观看频道 key 列表
    sources: 'mujian.tv.sources',// 多信号源列表 [{url,name}]
    epg: 'mujian.tv.epg',        // 可选 XMLTV EPG 地址
    localcache: 'mujian.tv.localcache' // 上次导入的本地 M3U 文本
  };
  var GROUP_FAV = '__fav__', GROUP_RECENT = '__recent__';
  // 2.6.4 起默认使用内置信号源（央视 1–17 + 全国卫视高清直连 ~3–4 Mbps），不再依赖外网拉列表
  var DEF_SOURCE = 'builtin://gitv';
  var OLD_DEF_SOURCE = 'https://cdn.jsdelivr.net/gh/mzky/checklist@master/itvlist.m3u';
  // 内置频道台标本地化：与源站同图原样打包进 assets/tvlogo（离线 / 弱网也能显示原台标），自定义信号源的 logo 仍用远程地址
  var LOCAL_LOGOS = {
    'https://www.xn--rgv465a.top/tvlogo/CCTV1.png': 'assets/tvlogo/tv01.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV2.png': 'assets/tvlogo/tv02.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV3.png': 'assets/tvlogo/tv03.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV4.png': 'assets/tvlogo/tv04.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV5.png': 'assets/tvlogo/tv05.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV5%2B.png': 'assets/tvlogo/tv06.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV6.png': 'assets/tvlogo/tv07.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV7.png': 'assets/tvlogo/tv08.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV8.png': 'assets/tvlogo/tv09.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV9.png': 'assets/tvlogo/tv10.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV10.png': 'assets/tvlogo/tv11.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV11.png': 'assets/tvlogo/tv12.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV12.png': 'assets/tvlogo/tv13.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV13.png': 'assets/tvlogo/tv14.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV14.png': 'assets/tvlogo/tv15.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV15.png': 'assets/tvlogo/tv16.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV16.png': 'assets/tvlogo/tv17.png',
    'https://www.xn--rgv465a.top/tvlogo/CCTV17.png': 'assets/tvlogo/tv18.png',
    'https://www.xn--rgv465a.top/tvlogo/%E6%B9%96%E5%8D%97%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv19.png',
    'https://www.xn--rgv465a.top/tvlogo/%E6%B5%99%E6%B1%9F%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv20.png',
    'https://www.xn--rgv465a.top/tvlogo/%E4%B8%9C%E6%96%B9%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv21.png',
    'https://www.xn--rgv465a.top/tvlogo/%E6%B1%9F%E8%8B%8F%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv22.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%B9%BF%E4%B8%9C%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv23.png',
    'https://www.xn--rgv465a.top/tvlogo/%E6%B7%B1%E5%9C%B3%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv24.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%AE%89%E5%BE%BD%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv25.png',
    'https://www.xn--rgv465a.top/tvlogo/%E6%B9%96%E5%8C%97%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv26.png',
    'https://www.xn--rgv465a.top/tvlogo/%E9%BB%91%E9%BE%99%E6%B1%9F%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv27.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%8C%97%E4%BA%AC%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv28.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%A4%A9%E6%B4%A5%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv29.png',
    'https://www.xn--rgv465a.top/tvlogo/%E9%87%8D%E5%BA%86%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv30.png',
    'https://www.xn--rgv465a.top/tvlogo/%E6%B2%B3%E5%8C%97%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv31.png',
    'https://www.xn--rgv465a.top/tvlogo/%E6%B2%B3%E5%8D%97%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv32.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%B1%B1%E4%B8%9C%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv33.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%B1%B1%E8%A5%BF%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv34.png',
    'https://www.xn--rgv465a.top/tvlogo/%E8%BE%BD%E5%AE%81%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv35.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%90%89%E6%9E%97%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv36.png',
    'https://www.xn--rgv465a.top/tvlogo/%E6%B1%9F%E8%A5%BF%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv37.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%B9%BF%E8%A5%BF%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv38.png',
    'https://www.xn--rgv465a.top/tvlogo/%E6%B5%B7%E5%8D%97%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv39.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%9B%9B%E5%B7%9D%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv40.png',
    'https://www.xn--rgv465a.top/tvlogo/%E8%B4%B5%E5%B7%9E%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv41.png',
    'https://www.xn--rgv465a.top/tvlogo/%E4%BA%91%E5%8D%97%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv42.png',
    'https://www.xn--rgv465a.top/tvlogo/%E7%94%98%E8%82%83%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv43.png',
    'https://www.xn--rgv465a.top/tvlogo/%E9%9D%92%E6%B5%B7%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv44.png',
    'https://www.xn--rgv465a.top/tvlogo/%E8%A5%BF%E8%97%8F%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv45.png',
    'https://www.xn--rgv465a.top/tvlogo/%E6%96%B0%E7%96%86%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv46.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%86%85%E8%92%99%E5%8F%A4%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv47.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%AE%81%E5%A4%8F%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv48.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%85%B5%E5%9B%A2%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv49.png',
    'https://www.xn--rgv465a.top/tvlogo/%E4%B8%9C%E5%8D%97%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv50.png',
    'https://www.xn--rgv465a.top/tvlogo/%E9%99%95%E8%A5%BF%E5%8D%AB%E8%A7%86.png': 'assets/tvlogo/tv51.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%8D%A1%E9%85%B7%E5%B0%91%E5%84%BF.png': 'assets/tvlogo/tv52.png',
    'https://www.xn--rgv465a.top/tvlogo/%E9%87%91%E9%B9%B0%E5%8D%A1%E9%80%9A.png': 'assets/tvlogo/tv53.png',
    'https://www.xn--rgv465a.top/tvlogo/%E5%98%89%E4%BD%B3%E5%8D%A1%E9%80%9A.png': 'assets/tvlogo/tv54.png',
  };
  function chLogoSrc(u) { return LOCAL_LOGOS[u] || u; }
  var BUILTIN_M3U = [
    "#EXTM3U x-tvg-url=\"https://dl.51zmt.top/dl/e.xml\"",
    "#EXTINF:-1 tvg-name=\"CCTV1\" tvg-id=\"CCTV1\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV1.png\" group-title=\"央视频道\",CCTV1",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-1-HQ/G_CCTV-1-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-1-HQ/G_CCTV-1-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/0001_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://124.228.160.201:9901/tsfile/live/0017_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV2\" tvg-id=\"CCTV2\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV2.png\" group-title=\"央视频道\",CCTV2",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-2-HQ/G_CCTV-2-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-2-HQ/G_CCTV-2-HQ.m3u8",
    "http://115.48.160.88:9901/tsfile/live/0002_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/0002_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV3\" tvg-id=\"CCTV3\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV3.png\" group-title=\"央视频道\",CCTV3",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-3-HQ/G_CCTV-3-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-3-HQ/G_CCTV-3-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/0003_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.146:808/tsfile/live/0003_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV4\" tvg-id=\"CCTV4\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV4.png\" group-title=\"央视频道\",CCTV4",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-4-HQ/G_CCTV-4-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-4-HQ/G_CCTV-4-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/0004_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.146:808/tsfile/live/0004_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV5\" tvg-id=\"CCTV5\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV5.png\" group-title=\"央视频道\",CCTV5",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-5-HQ/G_CCTV-5-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-5-HQ/G_CCTV-5-HQ.m3u8",
    "http://125.42.150.3:9901/tsfile/live/1004_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://115.48.160.88:9901/tsfile/live/0005_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV5+\" tvg-id=\"CCTV5+\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV5%2B.png\" group-title=\"央视频道\",CCTV5+",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-5PLUS/G_CCTV-5PLUS.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-5PLUS/G_CCTV-5PLUS.m3u8",
    "http://121.19.134.180:808/tsfile/live/0018_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.146:808/tsfile/live/0018_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV6\" tvg-id=\"CCTV6\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV6.png\" group-title=\"央视频道\",CCTV6",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-6-HQ/G_CCTV-6-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-6-HQ/G_CCTV-6-HQ.m3u8",
    "http://125.42.150.17:9901/tsfile/live/1006_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://115.48.160.88:9901/tsfile/live/0006_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV7\" tvg-id=\"CCTV7\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV7.png\" group-title=\"央视频道\",CCTV7",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-7-HQ/G_CCTV-7-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-7-HQ/G_CCTV-7-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/0007_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://125.42.150.17:9901/tsfile/live/1007_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV8\" tvg-id=\"CCTV8\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV8.png\" group-title=\"央视频道\",CCTV8",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-8-HQ/G_CCTV-8-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-8-HQ/G_CCTV-8-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/0008_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/0008_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV9\" tvg-id=\"CCTV9\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV9.png\" group-title=\"央视频道\",CCTV9",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-9-HQ/G_CCTV-9-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-9-HQ/G_CCTV-9-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/0009_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.146:808/tsfile/live/0009_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV10\" tvg-id=\"CCTV10\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV10.png\" group-title=\"央视频道\",CCTV10",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-10-HQ/G_CCTV-10-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-10-HQ/G_CCTV-10-HQ.m3u8",
    "http://125.42.150.17:9901/tsfile/live/1009_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://182.114.48.39:9901/tsfile/live/0010_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV11\" tvg-id=\"CCTV11\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV11.png\" group-title=\"央视频道\",CCTV11",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-11-HQ/G_CCTV-11-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-11-HQ/G_CCTV-11-HQ.m3u8",
    "http://125.42.150.17:9901/tsfile/live/1010_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://115.48.160.88:9901/tsfile/live/0011_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV12\" tvg-id=\"CCTV12\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV12.png\" group-title=\"央视频道\",CCTV12",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-12-HQ/G_CCTV-12-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-12-HQ/G_CCTV-12-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/0012_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://125.42.150.3:9901/tsfile/live/1011_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV13\" tvg-id=\"CCTV13\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV13.png\" group-title=\"央视频道\",CCTV13",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-13-HQ/G_CCTV-13-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-13-HQ/G_CCTV-13-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/0013_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.146:808/tsfile/live/0013_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV14\" tvg-id=\"CCTV14\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV14.png\" group-title=\"央视频道\",CCTV14",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-14-HQ/G_CCTV-14-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-14-HQ/G_CCTV-14-HQ.m3u8",
    "http://125.42.150.17:9901/tsfile/live/1013_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://125.42.150.3:9901/tsfile/live/1013_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV15\" tvg-id=\"CCTV15\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV15.png\" group-title=\"央视频道\",CCTV15",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-15-HQ/G_CCTV-15-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-15-HQ/G_CCTV-15-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/0015_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.146:808/tsfile/live/0015_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV16\" tvg-id=\"CCTV16\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV16.png\" group-title=\"央视频道\",CCTV16",
    "http://121.19.134.146:808/tsfile/live/0016_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/0016_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"CCTV17\" tvg-id=\"CCTV17\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/CCTV17.png\" group-title=\"央视频道\",CCTV17",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-17-HQ/G_CCTV-17-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-17-HQ/G_CCTV-17-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/0019_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/0017_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"湖南卫视\" tvg-id=\"湖南卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E6%B9%96%E5%8D%97%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",湖南卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HUNAN-HQ/G_HUNAN-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HUNAN-HQ/G_HUNAN-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/1012_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://125.42.150.17:9901/tsfile/live/0128_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"浙江卫视\" tvg-id=\"浙江卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E6%B5%99%E6%B1%9F%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",浙江卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_ZHEJIANG-HQ/G_ZHEJIANG-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_ZHEJIANG-HQ/G_ZHEJIANG-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/1017_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://115.48.160.88:9901/tsfile/live/0124_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"东方卫视\" tvg-id=\"东方卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E4%B8%9C%E6%96%B9%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",东方卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_DONGFANG-HQ/G_DONGFANG-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_DONGFANG-HQ/G_DONGFANG-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/1016_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/1026_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"江苏卫视\" tvg-id=\"江苏卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E6%B1%9F%E8%8B%8F%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",江苏卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_JIANGSU-HQ/G_JIANGSU-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_JIANGSU-HQ/G_JIANGSU-HQ.m3u8",
    "http://125.42.150.17:9901/tsfile/live/0135_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://115.48.160.88:9901/tsfile/live/0127_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"广东卫视\" tvg-id=\"广东卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%B9%BF%E4%B8%9C%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",广东卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GUANGDONG-HQ/G_GUANGDONG-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GUANGDONG-HQ/G_GUANGDONG-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/1020_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://125.42.150.3:9901/tsfile/live/0118_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"深圳卫视\" tvg-id=\"深圳卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E6%B7%B1%E5%9C%B3%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",深圳卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SHENZHEN-HQ/G_SHENZHEN-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SHENZHEN-HQ/G_SHENZHEN-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/1014_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/1024_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"安徽卫视\" tvg-id=\"安徽卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%AE%89%E5%BE%BD%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",安徽卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_ANHUI-HQ/G_ANHUI-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_ANHUI-HQ/G_ANHUI-HQ.m3u8",
    "http://115.48.160.88:9901/tsfile/live/0130_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://125.42.150.3:9901/tsfile/live/0122_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"湖北卫视\" tvg-id=\"湖北卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E6%B9%96%E5%8C%97%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",湖北卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HUBEI-HQ/G_HUBEI-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HUBEI-HQ/G_HUBEI-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/1024_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/1025_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"黑龙江卫视\" tvg-id=\"黑龙江卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E9%BB%91%E9%BE%99%E6%B1%9F%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",黑龙江卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HEILONGJIANG-HQ/G_HEILONGJIANG-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HEILONGJIANG-HQ/G_HEILONGJIANG-HQ.m3u8",
    "http://115.48.160.88:9901/tsfile/live/0143_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/1020_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"北京卫视\" tvg-id=\"北京卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%8C%97%E4%BA%AC%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",北京卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_BEIJING-HQ/G_BEIJING-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_BEIJING-HQ/G_BEIJING-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/1011_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://125.42.150.17:9901/tsfile/live/0124_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"天津卫视\" tvg-id=\"天津卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%A4%A9%E6%B4%A5%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",天津卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_TIANJIN-HQ/G_TIANJIN-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_TIANJIN-HQ/G_TIANJIN-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/1016_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://115.48.160.88:9901/tsfile/live/0135_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"重庆卫视\" tvg-id=\"重庆卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E9%87%8D%E5%BA%86%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",重庆卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CHONGQING-HQ/G_CHONGQING-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CHONGQING-HQ/G_CHONGQING-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/1027_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.146:808/tsfile/live/1030_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"河北卫视\" tvg-id=\"河北卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E6%B2%B3%E5%8C%97%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",河北卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HEBEI-HQ/G_HEBEI-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HEBEI-HQ/G_HEBEI-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/1006_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.146:808/tsfile/live/0019_2.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"河南卫视\" tvg-id=\"河南卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E6%B2%B3%E5%8D%97%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",河南卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HENAN-HQ/G_HENAN-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HENAN-HQ/G_HENAN-HQ.m3u8",
    "http://125.42.150.17:9901/tsfile/live/1015_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://125.42.150.3:9901/tsfile/live/1015_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"山东卫视\" tvg-id=\"山东卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%B1%B1%E4%B8%9C%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",山东卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SHANDONG-HQ/G_SHANDONG-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SHANDONG-HQ/G_SHANDONG-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/1018_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.146:808/tsfile/live/1019_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"山西卫视\" tvg-id=\"山西卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%B1%B1%E8%A5%BF%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",山西卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SHANXI-HQ/G_SHANXI-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SHANXI-HQ/G_SHANXI-HQ.m3u8",
    "http://115.48.160.88:9901/tsfile/live/0118_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.146:808/tsfile/live/0118_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"辽宁卫视\" tvg-id=\"辽宁卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E8%BE%BD%E5%AE%81%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",辽宁卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_LIAONING-HQ/G_LIAONING-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_LIAONING-HQ/G_LIAONING-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/1021_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/1017_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"吉林卫视\" tvg-id=\"吉林卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%90%89%E6%9E%97%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",吉林卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_JILIN-HQ/G_JILIN-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_JILIN-HQ/G_JILIN-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/1033_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://61.136.172.236:9901/tsfile/live/0116_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"江西卫视\" tvg-id=\"江西卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E6%B1%9F%E8%A5%BF%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",江西卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_JIANGXI-HQ/G_JIANGXI-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_JIANGXI-HQ/G_JIANGXI-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/1031_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/1022_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"广西卫视\" tvg-id=\"广西卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%B9%BF%E8%A5%BF%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",广西卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GUANGXI-HQ/G_GUANGXI-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GUANGXI-HQ/G_GUANGXI-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/0113_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://61.136.172.236:9901/tsfile/live/0113_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"海南卫视\" tvg-id=\"海南卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E6%B5%B7%E5%8D%97%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",海南卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HAINAN-HQ/G_HAINAN-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HAINAN-HQ/G_HAINAN-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/1030_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"四川卫视\" tvg-id=\"四川卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%9B%9B%E5%B7%9D%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",四川卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SICHUAN-HQ/G_SICHUAN-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SICHUAN-HQ/G_SICHUAN-HQ.m3u8",
    "http://121.19.134.146:808/tsfile/live/1029_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/1021_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"贵州卫视\" tvg-id=\"贵州卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E8%B4%B5%E5%B7%9E%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",贵州卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GUIZHOU-HQ/G_GUIZHOU-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GUIZHOU-HQ/G_GUIZHOU-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/1023_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://61.136.172.236:9901/tsfile/live/0120_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"云南卫视\" tvg-id=\"云南卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E4%BA%91%E5%8D%97%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",云南卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_YUNNAN-HQ/G_YUNNAN-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_YUNNAN-HQ/G_YUNNAN-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/0119_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://101.66.195.168:9901/tsfile/live/0119_1.m3u8?key=txiptv&playlive=0&authid=0",
    "#EXTINF:-1 tvg-name=\"甘肃卫视\" tvg-id=\"甘肃卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E7%94%98%E8%82%83%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",甘肃卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GANSU-HQ/G_GANSU-HQ.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GANSU-HQ/G_GANSU-HQ.m3u8",
    "http://121.19.134.180:808/tsfile/live/0141_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://222.134.245.16:9901/tsfile/live/0141_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"青海卫视\" tvg-id=\"青海卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E9%9D%92%E6%B5%B7%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",青海卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_QINGHAI/G_QINGHAI.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_QINGHAI/G_QINGHAI.m3u8",
    "http://121.19.134.146:808/tsfile/live/0140_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://115.48.160.88:9901/tsfile/live/0140_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"西藏卫视\" tvg-id=\"西藏卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E8%A5%BF%E8%97%8F%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",西藏卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_XIZANG/G_XIZANG.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_XIZANG/G_XIZANG.m3u8",
    "http://121.19.134.146:808/tsfile/live/0111_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/0111_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"新疆卫视\" tvg-id=\"新疆卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E6%96%B0%E7%96%86%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",新疆卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_XINJIANG/G_XINJIANG.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_XINJIANG/G_XINJIANG.m3u8",
    "http://121.19.134.146:808/tsfile/live/0110_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/0110_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"内蒙古卫视\" tvg-id=\"内蒙古卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%86%85%E8%92%99%E5%8F%A4%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",内蒙古卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_NEIMENGGU/G_NEIMENGGU.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_NEIMENGGU/G_NEIMENGGU.m3u8",
    "#EXTINF:-1 tvg-name=\"宁夏卫视\" tvg-id=\"宁夏卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%AE%81%E5%A4%8F%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",宁夏卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_NINGXIA/G_NINGXIA.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_NINGXIA/G_NINGXIA.m3u8",
    "http://121.19.134.146:808/tsfile/live/0112_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/0112_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"兵团卫视\" tvg-id=\"兵团卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%85%B5%E5%9B%A2%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",兵团卫视",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_BINGTUAN/G_BINGTUAN.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_BINGTUAN/G_BINGTUAN.m3u8",
    "http://121.19.134.146:808/tsfile/live/0115_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://49.234.31.101:7033/tsfile/live/1075_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"东南卫视\" tvg-id=\"东南卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E4%B8%9C%E5%8D%97%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",东南卫视",
    "http://121.19.134.146:808/tsfile/live/1032_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://125.42.150.3:9901/tsfile/live/0126_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://121.19.134.180:808/tsfile/live/1014_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://61.136.172.236:9901/tsfile/live/0137_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"陕西卫视\" tvg-id=\"陕西卫视\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E9%99%95%E8%A5%BF%E5%8D%AB%E8%A7%86.png\" group-title=\"卫视频道\",陕西卫视",
    "http://115.48.160.88:9901/tsfile/live/0136_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://222.169.85.8:9901/tsfile/live/0136_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://112.99.193.34:9901/tsfile/live/0136_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://101.66.199.59:9901/tsfile/live/0136_1.m3u8?key=txiptv&playlive=0&authid=0",
    "#EXTINF:-1 tvg-name=\"卡酷少儿\" tvg-id=\"卡酷少儿\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%8D%A1%E9%85%B7%E5%B0%91%E5%84%BF.png\" group-title=\"少儿频道\",卡酷少儿",
    "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_KAKU/G_KAKU.m3u8",
    "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_KAKU/G_KAKU.m3u8",
    "#EXTINF:-1 tvg-name=\"金鹰卡通\" tvg-id=\"金鹰卡通\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E9%87%91%E9%B9%B0%E5%8D%A1%E9%80%9A.png\" group-title=\"少儿频道\",金鹰卡通",
    "http://121.19.134.146:808/tsfile/live/1022_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://125.42.150.3:9901/tsfile/live/0107_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://125.42.150.17:9901/tsfile/live/0107_1.m3u8?key=txiptv&playlive=1&authid=0",
    "#EXTINF:-1 tvg-name=\"嘉佳卡通\" tvg-id=\"嘉佳卡通\" tvg-logo=\"https://www.xn--rgv465a.top/tvlogo/%E5%98%89%E4%BD%B3%E5%8D%A1%E9%80%9A.png\" group-title=\"少儿频道\",嘉佳卡通",
    "http://125.42.150.3:9901/tsfile/live/0143_1.m3u8?key=txiptv&playlive=1&authid=0",
    "http://120.198.95.220:9901/tsfile/live/1031_1.m3u8?key=txiptv&playlive=1&down=1",
    "http://125.42.150.17:9901/tsfile/live/0143_1.m3u8?key=txiptv&playlive=1&authid=0"
  ].join('\n');
  // 设置页预设信号源：内置源 + 3 个持续更新的在线源（频道全但多为标清 / 地方台多）
  var PRESET_SOURCES = [
    { url: 'builtin://gitv', name: '内置 · 央卫视高清' },
    { url: OLD_DEF_SOURCE, name: 'mytv-android 列表（频道全）' },
    { url: 'https://cdn.jsdelivr.net/gh/vbskycn/iptv@master/tv/iptv4.m3u', name: 'vbskycn 列表（地方台多）' },
    { url: 'https://cdn.jsdelivr.net/gh/zilong7728/Collect-IPTV@main/best_sorted.m3u', name: 'Collect-IPTV 列表（每 4 小时更新）' }
  ];
  function isBuiltin(u) { return /^builtin:\/\//i.test(u || ''); }
  var BLANK_POSTER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  var LINE_TIMEOUT = 25000;      // 主播放单路看门狗
  var STALL_MS = 15000;          // 起播后持续假活卡顿的二次看门狗阈值
  var MAX_AUTO_HOPS = 30;        // 启动兜底：自动换好频道最多尝试几个
  var PREVIEW_DEBOUNCE = 2000;   // 焦点在频道卡片上停留 2 秒后才开始静音预览（快速移动焦点不浪费请求）
  var PREVIEW_TIMEOUT = 9000;    // 预览单路看门狗
  var DIGIT_TIMEOUT = 1500;      // 数字键选台输入间隔

  function arr(v) { return Object.prototype.toString.call(v) === '[object Array]' ? v : []; }
  function b64ToUtf8(b64) {
    try {
      var raw = atob(b64 || ''), out = '', i;
      for (i = 0; i < raw.length; i++) out += '%' + ('0' + raw.charCodeAt(i).toString(16)).slice(-2);
      return decodeURIComponent(out);
    } catch (e) { return ''; }
  }
  function utf8ToB64(s) {
    try {
      var enc = encodeURIComponent(s || ''), raw = '';
      for (var i = 0; i < enc.length; i++) {
        if (enc.charAt(i) === '%') { raw += String.fromCharCode(parseInt(enc.slice(i + 1, i + 3), 16)); i += 2; }
        else raw += enc.charAt(i);
      }
      return btoa(raw);
    } catch (e) { return ''; }
  }
  function bridge() { try { return window.AndroidBridge || null; } catch (e) { return null; } }

  function lsGet(k, def) {
    try { var raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : def; } catch (e) { return def; }
  }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function attr(s) { return esc(s); }
  function pushUniq(list, k, max) {
    var at = list.indexOf(k);
    if (at >= 0) list.splice(at, 1);
    list.unshift(k);
    if (list.length > max) list.length = max;
    return list;
  }
  function isFav(ch) { return !!(ch && S.fav.indexOf(chKey(ch)) >= 0); }
  function toggleFav(ch) {
    if (!ch) return false;
    var k = chKey(ch), at = S.fav.indexOf(k);
    if (at >= 0) S.fav.splice(at, 1);
    else pushUniq(S.fav, k, 100);
    lsSet(K.fav, S.fav);
    return at < 0;
  }
  function markRecent(ch) { if (ch) { pushUniq(S.recent, chKey(ch), 20); lsSet(K.recent, S.recent); } }
  function sourceLabel(url) {
    if (/^builtin:\/\//i.test(url || '')) return '内置源 · 央卫视高清';
    if (/^local:\/\//i.test(url || '')) return '本地 · ' + url.slice(8);
    var m = /^https?:\/\/([^\/]+)/i.exec(url || '');
    return m ? m[1] : String(url || '');
  }
  function addSource(url, name) {
    if (!/^https?:\/\//i.test(url || '') && !/^local:\/\//i.test(url || '') && !isBuiltin(url)) return;
    for (var i = 0; i < S.sources.length; i++) if (S.sources[i].url === url) return;
    S.sources.push({ url: url, name: name || sourceLabel(url) });
    if (S.sources.length > 12) S.sources.shift();
    lsSet(K.sources, S.sources);
  }
  function clearDigit() { if (S.digitTimer) { clearTimeout(S.digitTimer); S.digitTimer = 0; } S.digitBuf = ''; }
  function recordDiag(msg) {
    var p = S.player;
    if (!p) return;
    if (!p.diag) p.diag = [];
    var d = new Date();
    var hh = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2);
    p.diag.unshift(hh + ' ' + msg);
    if (p.diag.length > 6) p.diag.length = 6;
  }
  function toast(m) { try { if (window.M && window.M.toast) window.M.toast(m); } catch (e) {} }
  function sec() { return window.M && window.M.state ? window.M.state.section : ''; }
  function refreshPage() { try { if (window.M && window.M.go) window.M.go('tv'); } catch (e) {} }
  function rootEl() { return document.documentElement; }
  function hostById(id) {
    var el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      var ov = document.getElementById('overlay') || document.body;
      ov.appendChild(el);
    }
    return el;
  }
  function focusSel(sel) {
    try { if (window.__mujianFocus) return window.__mujianFocus(sel); } catch (e) { return false; }
    return false;
  }

  var savedPriority = lsGet(K.priority, null);
  if (savedPriority !== 'tv' && savedPriority !== 'media') {
    savedPriority = lsGet(K.legacyResume, false) === true ? 'tv' : 'media';
    lsSet(K.priority, savedPriority);
    lsDel(K.legacyResume);
  }

  var S = {
    source: (function () {
      var sv = lsGet(K.source, DEF_SOURCE) || DEF_SOURCE;
      // 老版本默认的在线源自动迁移到内置源（用户自己填的其它地址保持不动）
      if (sv === OLD_DEF_SOURCE) { sv = DEF_SOURCE; lsSet(K.source, sv); }
      return sv;
    })(),
    priority: savedPriority,
    last: lsGet(K.last, null),
    good: (function () { var g = lsGet(K.good, []); return Object.prototype.toString.call(g) === '[object Array]' ? g : []; })(),
    fav: arr(lsGet(K.fav, [])),
    recent: arr(lsGet(K.recent, [])),
    sources: (function () {
      var a = arr(lsGet(K.sources, [])).filter(function (x) { return x && (/^https?:\/\//i.test(x.url || '') || isBuiltin(x.url)); });
      if (!a.length) a = PRESET_SOURCES.slice();
      // 老用户：把内置源补进列表（不改变其当前使用的源）
      if (!a.some(function (x) { return isBuiltin(x.url); })) a.unshift({ url: 'builtin://gitv', name: '内置 · 央卫视高清' });
      return a;
    })(),
    epgUrl: lsGet(K.epg, '') || '',
    epgData: null,
    localText: '',
    query: '',
    searchOpen: false,
    digitBuf: '',
    digitTimer: 0,
    channels: [],
    groups: [],
    group: '',
    loaded: false,
    loading: false,
    error: '',
    mirror: '',
    menuOpen: false,
    sideOpen: false,   // 观看态左侧透明频道列表（2.6.5 确定键呼出）
    prioMenu: false,
    dialog: false,
    inTv: false,
    player: null,     // 全屏观看态
    preview: null,    // 频道菜单右侧预览小窗
    prevTimer: 0
  };
  try {
    var cache = lsGet(K.cache, null);
    if (cache && cache.source === S.source && cache.channels && cache.channels.length) {
      S.channels = cache.channels;
      S.groups = cache.groups || buildGroups(S.channels);
      S.loaded = true;
    }
  } catch (e) {}

  // ---------- M3U 解析 ----------
  function parseAttrs(s) {
    var a = {}, m, re = /([A-Za-z0-9_-]+)="([^"]*)"/g;
    while ((m = re.exec(s))) a[m[1].toLowerCase()] = m[2];
    return a;
  }
  var EPG_AUTO_URL = '';
  function parseM3u(text) {
    var lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
    var byKey = {}, out = [], pending = null, grpOverride = '';
    EPG_AUTO_URL = '';
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      if (line.charAt(0) !== '#') {
        if (pending && /^https?:\/\//i.test(line)) {
          // 过滤列表末尾的更新时间占位行
          if (pending.group !== '更新时间' && !/example\.com\/update_time/i.test(line)) {
            var k = pending.group + '\u0001' + pending.name;
            var ch = byKey[k];
            if (!ch) {
              ch = { name: pending.name, group: pending.group, logo: pending.logo || '', tvgId: pending.tvgId || '', urls: [] };
              byKey[k] = ch;
              out.push(ch);
            }
            if (ch.urls.indexOf(line) < 0 && ch.urls.length < 8) ch.urls.push(line);
          }
        }
        pending = null; grpOverride = '';
        continue;
      }
      if (line.indexOf('#EXTM3U') === 0) {
        var headAttrs = parseAttrs(line.slice(7));
        if (headAttrs['x-tvg-url']) EPG_AUTO_URL = headAttrs['x-tvg-url'];
      }
      if (line.indexOf('#EXTGRP:') === 0) { grpOverride = line.slice(8).trim(); continue; }
      if (line.indexOf('#EXTINF:') === 0) {
        var rest = line.slice(8);
        var ci = rest.indexOf(',');
        var head = ci >= 0 ? rest.slice(0, ci) : rest;
        var tail = ci >= 0 ? rest.slice(ci + 1).trim() : '';
        var a = parseAttrs(head);
        pending = {
          name: String(a['tvg-name'] || tail || '未命名频道').trim(),
          group: String(grpOverride || a['group-title'] || '未分类').trim(),
          logo: a['tvg-logo'] || '',
          tvgId: a['tvg-id'] || ''
        };
      }
    }
    return out;
  }
  function applyM3uText(text) {
    var list = parseM3u(text);
    if (!list.length) throw new Error('信号源中没有可播放的频道');
    S.channels = list;
    S.groups = buildGroups(list);
    if (S.group && S.group !== GROUP_FAV && S.group !== GROUP_RECENT && S.groups.indexOf(S.group) < 0) S.group = '';
    S.loaded = true; S.error = '';
    S.epgData = null;
    lsSet(K.cache, { source: S.source, channels: list, groups: S.groups });
    // 源头自带 EPG 地址且用户未手动配置时自动启用（真正拉取只在打开频道菜单/节目单时按需触发）
    if (!S.epgUrl && EPG_AUTO_URL && EPG_AUTO_URL !== S.epgUrl) {
      S.epgUrl = EPG_AUTO_URL;
      lsSet(K.epg, S.epgUrl);
    }
  }
  function buildGroups(channels) {
    var seen = {}, out = [];
    for (var i = 0; i < channels.length; i++) {
      var g = channels[i].group;
      if (!seen[g]) { seen[g] = 1; out.push(g); }
    }
    return out;
  }

  // jsdelivr 的主域名在部分宽带下不可达：源地址是 cdn.jsdelivr.net 时，自动并发尝试同内容镜像
  function sourceCandidates(src) {
    var out = [src];
    var m = /^(https?:\/\/)cdn\.jsdelivr\.net(\/.*)$/i.exec(src || '');
    if (m) {
      ['gcore.jsdelivr.net', 'testingcf.jsdelivr.net', 'fastly.jsdelivr.net'].forEach(function (h) {
        var u = m[1] + h + m[2];
        if (out.indexOf(u) < 0) out.push(u);
      });
    }
    return out;
  }
  function fetchTextAny(urls) {
    return new Promise(function (resolve, reject) {
      var left = urls.length, done = false, lastErr = null;
      urls.forEach(function (u) {
        window.Api.getText(u).then(function (text) {
          if (done) return;
          done = true;
          S.mirror = (u === S.source) ? '' : u;
          resolve(text);
        }).catch(function (e) {
          lastErr = e;
          left--;
          if (left <= 0 && !done) { done = true; reject(lastErr || new Error('网络不可用')); }
        });
      });
    });
  }

  // 只在「从未成功加载且没在加载、也没失败过」时自动拉取；失败后停在错误页等用户点「重试/刷新」
  function ensure() { if (!S.loaded && !S.loading && !S.error) fetchSource(); }
  function fetchSource() {
    if (S.loading) return;
    S.loading = true; S.error = ''; S.mirror = '';
    refreshPage();
    if (isBuiltin(S.source)) {
      try { applyM3uText(BUILTIN_M3U); }
      catch (e) {
        if (S.channels.length) toast('内置信号源刷新失败：' + ((e && e.message) || '无效列表'));
        else S.error = (e && e.message) || '内置信号源加载失败';
      }
      S.loading = false;
      afterSource();
      return;
    }
    if (/^local:\/\//i.test(S.source)) {
      var txt = S.localText;
      if (!txt) {
        try { var lc = lsGet(K.localcache, null); if (lc && lc.text) txt = lc.text; } catch (e) {}
      }
      try {
        if (!txt || txt.indexOf('#EXTINF') < 0) throw new Error('本地 M3U 文件不可用，请在设置中重新导入');
        applyM3uText(txt);
      } catch (e) {
        if (S.channels.length) toast('本地信号源刷新失败：' + ((e && e.message) || '无效文件'));
        else S.error = (e && e.message) || '本地信号源加载失败';
      }
      S.loading = false;
      afterSource();
      return;
    }
    if (window.Api && window.Api.getText) {
      fetchTextAny(sourceCandidates(S.source)).then(function (text) {
        if (!text || (text.indexOf('#EXTINF') < 0)) throw new Error('信号源不是有效的 M3U 列表');
        applyM3uText(text);
      }).catch(function (e) {
        var msg = (e && e.message) || '';
        msg = msg === 'timeout' ? '连接超时，请检查网络或信号源地址' : (msg || '信号源加载失败，请检查地址或网络');
        // 已有频道（缓存/上次成功列表）时保留旧列表继续看，只提示刷新失败
        if (S.channels.length) toast('信号源刷新失败：' + msg);
        else S.error = msg;
      }).then(function () {
        S.loading = false;
        afterSource();
      });
    } else {
      S.loading = false; S.error = '当前环境不支持信号源加载';
      afterSource();
    }
  }
  function afterSource() {
    if (sec() !== 'tv') return;
    if (!S.inTv) { refreshPage(); return; }
    if (S.menuOpen) renderMenu();
    if (!S.player) {
      if (S.error || !S.channels.length) {
        if (!S.menuOpen) openMenu();
      } else {
        var st = pickStartChannel();
        if (st) playChannelObj(st.ch, st.url, { autoFallback: true });
      }
    }
  }

  // ---------- 频道菜单（含右侧预览小窗） ----------
  function isCurCh(ch) {
    return !!(S.player && S.player.ch && S.player.ch.name === ch.name && S.player.ch.group === ch.group);
  }
  function emptyState(t, m) {
    return '<div class="state"><div class="big">▣</div><div class="t">' + esc(t) + '</div><div class="m">' + esc(m) + '</div></div>';
  }
  function renderChannelSection(title, list) {
    return '<div class="section tv-group-sec"><div class="section-head"><h3>' + esc(title) + '</h3>' +
      '<span class="tv-gcount">' + list.length + ' 个频道</span></div><div class="tv-grid">' +
      list.map(function (x) {
        var ch = x.ch, cur = isCurCh(ch);
        var badge = String(ch.name || 'TV').replace(/[^A-Za-z0-9\u4e00-\u9fa5]/g, '').slice(0, 4).toUpperCase() || 'TV';
        var curTag = cur ? '<span class="tvc-cur">播放中</span>' : '';
        return '<div class="tv-channel' + (cur ? ' cur' : '') + '" data-act="tv-channel" data-i="' + x.idx + '" data-g="' + attr(ch.group || '') + '" data-k="' + attr((ch.group || '') + '|' + ch.name) + '">' +
          '<div class="tvc-top"><span class="tvc-badge">' + esc(badge) + '</span>' +
          (PHONE_TV ? '' : curTag) +
          (isFav(ch) ? '<span class="tvc-fav">★</span>' : '') +
          (ch.logo ? '<img src="' + attr(chLogoSrc(ch.logo)) + '" alt="" onerror="this.style.display=\'none\'">' : '') + '</div>' +
          (PHONE_TV ? curTag : '') +
          '<div class="tvc-name">' + esc(ch.name) + '</div>' +
          '<div class="tvc-meta">' + esc(ch.group) + ' · ' + ch.urls.length + ' 路备线</div>' +
          '</div>';
      }).join('') + '</div></div>';
  }
  function orderedChannels() {
    var out = [], seen = {}, i, j, ch, k;
    if (S.group === GROUP_FAV || S.group === GROUP_RECENT) {
      var keys = S.group === GROUP_FAV ? S.fav : S.recent;
      for (i = 0; i < keys.length; i++) {
        for (j = 0; j < S.channels.length; j++) {
          ch = S.channels[j]; k = chKey(ch);
          if (k === keys[i] && !seen[k]) { seen[k] = 1; out.push({ ch: ch, idx: j }); break; }
        }
      }
      return out;
    }
    for (i = 0; i < S.channels.length; i++) {
      ch = S.channels[i];
      if (!S.group || ch.group === S.group) out.push({ ch: ch, idx: i });
    }
    return out;
  }
  function menuListHtml() {
    if (S.error) {
      return '<div class="state"><div class="big">⚠</div><div class="t">信号源加载失败</div>' +
        '<div class="m">' + esc(S.error) + '</div>' +
        '<div class="tv-err-btns"><button class="btn primary" data-act="tv-retry">重试</button>' +
        '<button class="btn" data-act="tv-settings">修改信号源</button></div></div>';
    }
    if (!S.channels.length) {
      return S.loading ? '<div class="loading-row"><span class="spinner"></span>正在加载信号源…</div>'
        : '<div class="state"><div class="big">▣</div><div class="t">暂无频道</div><div class="m">请在右上角「⚙ 设置」中填写 M3U 信号源地址</div>' +
          '<div class="tv-err-btns"><button class="btn primary" data-act="tv-settings">打开设置</button></div></div>';
    }
    var cats = '<div class="tv-cats chips scroll" id="tvCats">' +
      '<button class="chip' + (!S.group ? ' on' : '') + '" data-act="tv-cat" data-g="">全部分类</button>' +
      '<button class="chip' + (S.group === GROUP_FAV ? ' on' : '') + '" data-act="tv-cat" data-g="__fav__">★ 收藏' + (S.fav.length ? ' (' + S.fav.length + ')' : '') + '</button>' +
      '<button class="chip' + (S.group === GROUP_RECENT ? ' on' : '') + '" data-act="tv-cat" data-g="__recent__">◷ 最近</button>' +
      S.groups.map(function (g) {
        return '<button class="chip' + (S.group === g ? ' on' : '') + '" data-act="tv-cat" data-g="' + attr(g) + '">' + esc(g) + '</button>';
      }).join('') + '</div>';
    var q = String(S.query || '').toLowerCase();
    if (q) {
      var found = [];
      for (var ci = 0; ci < S.channels.length; ci++) {
        if (String(S.channels[ci].name || '').toLowerCase().indexOf(q) >= 0) found.push({ ch: S.channels[ci], idx: ci });
      }
      return cats + (found.length ? renderChannelSection('搜索结果 · ' + q, found)
        : emptyState('没有匹配的频道', '试试更短的关键词，或按「完成」退出搜索'));
    }
    var list = orderedChannels();
    if (S.group === GROUP_FAV) {
      return cats + (list.length ? renderChannelSection('★ 收藏频道', list) : emptyState('还没有收藏频道', '在频道卡片上长按确定键即可收藏'));
    }
    if (S.group === GROUP_RECENT) {
      return cats + (list.length ? renderChannelSection('◷ 最近观看', list) : emptyState('还没有观看记录', '看过的频道会自动出现在这里'));
    }
    var h = cats;
    if (S.group) return h + renderChannelSection(S.group, list);
    for (var gi = 0; gi < S.groups.length; gi++) {
      var g = S.groups[gi], gl = [];
      for (var k = 0; k < list.length; k++) if (list[k].ch.group === g) gl.push(list[k]);
      if (gl.length) h += renderChannelSection(g, gl);
    }
    return h;
  }
  function menuHtml() {
    var cnt = S.channels.length ? S.channels.length + ' 个频道 / ' + S.groups.length + ' 个分类' : '';
    var searchRow = S.searchOpen
      ? '<div class="tv-search-row"><input id="tvSearchInput" class="tv-set-input" type="text" value="' + attr(S.query || '') + '" placeholder="输入频道名找台" autocomplete="off">' +
        '<button class="btn small" data-act="tv-search-clear">清空</button>' +
        '<button class="btn small primary" data-act="tv-search-close">完成</button></div>'
      : '';
    var p = S.player;
    var diagLine = (p && p.ch)
      ? '<div class="tv-diag-line">上次播放：' + esc(p.ch.name) + ' · 备线 ' + (p.urlIdx + 1) + '/' + p.ch.urls.length +
        (p.w && p.h ? ' · ' + p.w + '×' + p.h : '') + ' <button class="btn small" data-act="tv-diag">诊断</button></div>'
      : '';
    var h = '<div class="tv-menu">' +
      '<div class="tv-menu-head">' +
        '<div class="tv-menu-title">TV <span>看电视</span><em>' + esc(cnt) + '</em></div>' +
        '<button class="btn small tv-menu-refresh" data-act="tv-menu-refresh">' + (S.loading ? '刷新中…' : '↻ 刷新信号源') + '</button>' +
        '<div class="tv-menu-headbtns">' +
          '<button class="btn small" data-act="tv-search">🔍 找台</button>' +
          '<button class="btn small" data-act="tv-epg">📅 节目单</button>' +
          '<button class="btn small' + (updHasNews() ? ' tv-upd-has' : '') + '" data-act="tv-settings">⚙ 设置</button>' +
          '<button class="btn small" data-act="tv-menu-home">影视首页</button>' +
        '</div>' +
      '</div>' +
      '<div class="tv-menu-hint">' + (PHONE_TV
        ? '点击频道全屏观看 · 点击空白处返回 · 右上角设置可换信号源 / 优先级 · 全屏可点「上一台 / 下一台 / 频道」'
        : '上下键 选择频道 · 左右键 换片源 · 数字键 选台 · 确定 全屏观看 · 长按确定 收藏 · 返回 关闭预览') + '</div>' +
      searchRow +
      '<div class="tv-menu-body">' +
        '<div class="tv-menu-left" id="tvMenuList">' + menuListHtml() + '</div>' +
        '<div class="tv-menu-preview">' +
          '<div class="tv-prev-box">' +
            '<video id="tvPreviewVideo" muted playsinline webkit-playsinline preload="auto" poster="' + BLANK_POSTER + '"></video>' +
            '<div class="tv-prev-status" id="tvPreviewStatus">' +
              (S.loading && !S.channels.length ? '正在加载信号源…' : (S.error && !S.channels.length ? '信号源不可用' : '上下选择频道，停留 2 秒自动预览')) +
            '</div>' +
            '<div class="tv-prev-tag">静音预览</div>' +
          '</div>' +
          '<div class="tv-prev-name" id="tvPrevName">—</div>' +
          '<div class="tv-prev-meta" id="tvPrevMeta">' + (S.mirror ? '主地址不可用，已切换镜像源' : '确定键进入全屏观看') + '</div>' +
          '<div class="tv-epg-now" id="tvEpgNow"></div>' +
          diagLine +
        '</div>' +
      '</div>' +
      '</div>';
    return h;
  }
  function renderMenu() {
    stopPreview();
    var mh = hostById('tvMenuHost');
    mh.innerHTML = menuHtml();
    var si = mh.querySelector('#tvSearchInput');
    if (si) si.addEventListener('input', function () {
      S.query = si.value.trim();
      var box = document.getElementById('tvMenuList');
      if (box) box.innerHTML = menuListHtml();
    });
  }
  function openMenu() {
    if (!S.inTv || S.menuOpen) return;
    if (S.sideOpen) closeSide(false);
    if (S.player) S.player.autoFallback = false;   // 用户接手（菜单/重试等）后不再自动兜底
    closeDialog();
    S.menuOpen = true;
    suspendMain();
    renderMenu();
    // 焦点落在正在播放的频道上（没有则第一个频道），没有频道时落到错误区的重试/设置按钮
    if (!focusSel('.tv-channel.cur')) {
      if (!focusSel('.tv-channel')) focusSel('.tv-err-btns .btn.primary');
    }
    // 仅在打开频道菜单时按需加载一次 EPG，不常驻轮询、不影响影视播放
    if (S.epgUrl && !S.epgData) {
      loadEpg(false).then(function () {
        if (!S.menuOpen) return;
        var card = document.querySelector('.tv-channel.tv-focus');
        var idx = card ? parseInt(card.dataset.i, 10) : -1;
        if (!isNaN(idx) && S.channels[idx]) setPrevMeta(S.channels[idx]);
      });
    }
  }
  function closeMenu(resume) {
    if (!S.menuOpen) { return; }
    S.menuOpen = false;
    stopPreview();
    var mh = document.getElementById('tvMenuHost');
    if (mh) mh.innerHTML = '';
    if (S.dialog) return;
    if (resume && S.player && S.player.ch && S.player.ch.urls && S.player.ch.urls.length) {
      var p = S.player;
      startUrl(p.ch.urls[p.urlIdx] || p.ch.urls[0]);
      showOsd(p.ch.name, '继续播放 · 备线 ' + (p.urlIdx + 1) + '/' + p.ch.urls.length);
    }
  }

  // ---------- 观看态左侧透明频道列表（2.6.5 确定键呼出；不打断当前播放） ----------
  function sideHost() {
    var el = document.getElementById('tvSideHost');
    if (!el) { el = document.createElement('div'); el.id = 'tvSideHost'; document.body.appendChild(el); }
    return el;
  }
  function sideHtml() {
    var list = S.channels, h = '';
    for (var i = 0; i < list.length; i++) {
      var ch = list[i], cur = isCurCh(ch);
      h += '<div class="tv-side-item' + (cur ? ' cur' : '') + '" data-act="tv-side-ch" data-i="' + i + '">' +
        '<span class="tv-side-no">' + ('0' + (i + 1)).slice(-3) + '</span>' +
        '<span class="tv-side-name">' + esc(ch.name) + '</span>' +
        '<span class="tv-side-meta">' + (cur ? '播放中' : esc(ch.group || '')) + '</span></div>';
    }
    return '<div class="tv-side" data-stop="1">' +
      '<div class="tv-side-head"><span>频道</span><em>' + list.length + ' 个</em></div>' +
      '<div class="tv-side-list" id="tvSideList">' + (h || '<div class="tv-side-empty">暂无频道</div>') + '</div>' +
      '<div class="tv-side-hint">' + (PHONE_TV ? '点击频道切换 · 点击列表外关闭' : '上下 选择 · 确定 切换 · 返回 关闭') + '</div></div>';
  }
  function openSide() {
    if (!S.inTv || S.player == null) return;
    if (S.menuOpen || S.sideOpen) return;
    hideOsd();
    S.sideOpen = true;
    sideHost().innerHTML = sideHtml();
    if (!focusSel('.tv-side-item.cur')) focusSel('.tv-side-item');
  }
  function closeSide(restoreFocus) {
    if (!S.sideOpen) return;
    S.sideOpen = false;
    var h = document.getElementById('tvSideHost');
    if (h) h.innerHTML = '';
    if (restoreFocus !== false) focusSel('#video');
  }
  function sideMove(dir) {
    var items = document.querySelectorAll('.tv-side-item');
    if (!items.length) return;
    var at = -1, cur = document.querySelector('.tv-side-item.tv-focus');
    for (var i = 0; i < items.length; i++) if (items[i] === cur) { at = i; break; }
    var to = at < 0 ? 0 : Math.max(0, Math.min(items.length - 1, at + dir));
    if (to === at) return;
    focusSel('.tv-side-item[data-i="' + to + '"]');
  }
  function sidePick(idx) {
    if (idx == null) {
      var cur = document.querySelector('.tv-side-item.tv-focus');
      if (!cur) return;
      idx = parseInt(cur.dataset.i, 10);
    }
    var ch = S.channels[idx];
    if (!ch) return;
    closeSide(false);
    playChannelObj(ch);
    showOsd(ch.name, (ch.group || '') + ' · 已切换频道');
  }

  // ---------- 预览小窗（静音实时预览） ----------
  function prevStatus(text, show) {
    var el = document.getElementById('tvPreviewStatus');
    if (!el) return;
    if (show) { el.style.display = 'flex'; el.textContent = text; }
    else el.style.display = 'none';
  }
  // 等待预览时的底部进度条（2 秒走满即开始加载预览）
  function prevWait(on) {
    var box = document.querySelector('.tv-prev-box');
    if (box) box.classList.toggle('waiting', !!on);
  }
  function releasePrevVideo() {
    var v = document.getElementById('tvPreviewVideo');
    if (!v) return;
    try { v.onplaying = null; v.onwaiting = null; v.onerror = null; } catch (e) {}
    try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
  }
  function dropPreview() {
    var p = S.preview;
    S.preview = null;
    if (!p) return;
    if (p.wd) { clearTimeout(p.wd); p.wd = 0; }
    if (p.hls) { try { p.hls.destroy(); } catch (e) {} p.hls = null; }
  }
  function stopPreview() {
    if (S.prevTimer) { clearTimeout(S.prevTimer); S.prevTimer = 0; }
    prevWait(false);
    dropPreview();
    releasePrevVideo();
  }
  // ---------- EPG 节目单（仅配置了 XMLTV 地址时按需加载，不常驻轮询） ----------
  function epgTime(s) {
    if (!s || s.length < 12) return 0;
    var tz = 'Z', m = /([+-])(\d{2})(\d{2})$/.exec(s);
    if (m) { tz = m[1] + m[2] + ':' + m[3]; s = s.slice(0, -5); }
    var iso = s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8) + 'T' +
      s.slice(8, 10) + ':' + s.slice(10, 12) + ':' + (s.slice(12, 14) || '00');
    var t = Date.parse(iso + tz);
    return isNaN(t) ? 0 : t;
  }
  function parseXmltv(text) {
    var now = Date.now(), from = now - 3 * 3600000, to = now + 24 * 3600000;
    var byName = {}, re = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/gi, m;
    while ((m = re.exec(text || ''))) {
      var attrs = parseAttrs(m[1]);
      var st = epgTime(attrs.start), en = epgTime(attrs.stop);
      if (!st || !en || en < from || st > to) continue;
      var tm = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(m[2]);
      if (!tm) continue;
      var title = String(tm[1]).replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').trim();
      var ch = String(attrs.channel || '').trim().toLowerCase();
      if (!title || !ch) continue;
      if (!byName[ch]) byName[ch] = [];
      if (byName[ch].length < 60) byName[ch].push({ s: st, e: en, t: title });
    }
    for (var k in byName) if (byName.hasOwnProperty(k)) byName[k].sort(function (a, b) { return a.s - b.s; });
    return { byName: byName, at: now };
  }
  function loadEpg(force) {
    if (!S.epgUrl || !window.Api || !window.Api.getText) return Promise.resolve(null);
    if (!force && S.epgData && Date.now() - S.epgData.at < 30 * 60000) return Promise.resolve(S.epgData);
    return window.Api.getText(S.epgUrl).then(function (txt) {
      if (!txt || txt.indexOf('<programme') < 0) throw new Error('EPG 数据无效');
      S.epgData = parseXmltv(txt);
      return S.epgData;
    }).catch(function () { return S.epgData || null; });
  }
  function epgNow(ch) {
    if (!ch || !S.epgData) return null;
    var names = [String(ch.name || '').toLowerCase(), String(ch.tvgId || '').toLowerCase()];
    var list = null, i;
    for (i = 0; i < names.length && !list; i++) if (names[i]) list = S.epgData.byName[names[i]];
    if (!list) {
      var norm = names[0].replace(/[\s\-_]/g, '');
      for (var k in S.epgData.byName) {
        if (norm && k.replace(/[\s\-_]/g, '') === norm) { list = S.epgData.byName[k]; break; }
      }
    }
    if (!list || !list.length) return null;
    var now = Date.now(), curP = null, nextP = null;
    for (var j = 0; j < list.length; j++) {
      if (list[j].s <= now && list[j].e > now) curP = list[j];
      else if (list[j].s > now) { nextP = list[j]; break; }
    }
    if (!curP) return null;
    return { cur: curP, next: nextP, list: list };
  }
  function hhmm(ts) {
    var d = new Date(ts);
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function setPrevMeta(ch, waiting) {
    var n = document.getElementById('tvPrevName'); if (n) n.textContent = ch.name || '';
    var m = document.getElementById('tvPrevMeta');
    var base = (ch.group || '') + ' · ' + (ch.urls ? ch.urls.length : 0) + ' 路备线 · 确定键全屏观看' + (isFav(ch) ? ' · ★已收藏' : '');
    if (m) m.textContent = waiting === false ? base : (base + ' · 停留 2 秒加载预览…');
    var e = document.getElementById('tvEpgNow');
    if (e) {
      var info = epgNow(ch);
      e.innerHTML = info ? ('正在播：' + esc(info.cur.t) + (info.next ? '<br>接下来：' + esc(info.next.t) : '')) : '';
    }
    prevWait(true);
    // 已有预览在播时不盖遮罩，只显示底部等待进度条 + 说明文字，等 2 秒后再切
    if (S.preview) prevStatus('', false);
    else prevStatus('停留 2 秒加载预览…', true);
  }
  function startPreview(idx) {
    // 手机触屏不需要 2 秒悬停静音预览，不拉流省流量
    if (PHONE_TV) return;
    var ch = S.channels[idx];
    if (!ch || !ch.urls || !ch.urls.length) return;
    S.prevTimer = 0;
    stopPreview();
    var v = document.getElementById('tvPreviewVideo');
    if (!v) return;
    var pv = S.preview = { idx: idx, ch: ch, urlIdx: 0, hls: null, token: 0, wd: 0, done: false };
    setPrevMeta(ch, false);
    startPreviewUrl(pv, ch.urls[0]);
  }
  function startPreviewUrl(pv, url) {
    var v = document.getElementById('tvPreviewVideo');
    if (!v) return;
    if (pv.hls) { try { pv.hls.destroy(); } catch (e) {} pv.hls = null; }
    if (pv.wd) { clearTimeout(pv.wd); pv.wd = 0; }
    var token = pv.token = ++prevSeq;
    prevWait(false);
    prevStatus('预览加载中…', true);
    try { v.muted = true; v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
    pv.wd = setTimeout(function () {
      if (S.preview !== pv || pv.token !== token) return;
      if (v.readyState < 1) prevNextLine(pv, token);
    }, PREVIEW_TIMEOUT);
    v.onplaying = function () {
      if (S.preview !== pv || pv.token !== token) return;
      if (pv.wd) { clearTimeout(pv.wd); pv.wd = 0; }
      prevStatus('', false);
      markGood(pv.ch);
    };
    v.onwaiting = function () {
      if (S.preview === pv && pv.token === token && v.readyState < 2) prevStatus('缓冲中…', true);
    };
    v.onerror = function () { if (S.preview === pv && pv.token === token) prevNextLine(pv, token); };
    if (/\.m3u8(\?|$)/i.test(url) && window.Hls && window.Hls.isSupported()) {
      var cfg = {
        enableWorker: false, lowLatencyMode: false, backBufferLength: 10,
        manifestLoadingTimeOut: 6000, levelLoadingTimeOut: 6000, fragLoadingTimeOut: 7000
      };
      var hls = new Hls(cfg);
      pv.hls = hls;
      hls.on(window.Hls.Events.MANIFEST_PARSED, function () {
        if (S.preview !== pv || pv.token !== token) return;
        try { v.muted = true; var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
      });
      hls.on(window.Hls.Events.ERROR, function (ev, data) {
        if (S.preview !== pv || pv.token !== token || !data) return;
        if (!data.fatal) {
          if (v.readyState < 1 && data.type === window.Hls.ErrorTypes.NETWORK_ERROR &&
              (data.details === 'fragLoadTimeOut' || data.details === 'fragLoadError' || data.details === 'levelLoadTimeOut')) {
            prevNextLine(pv, token);
          }
          return;
        }
        prevNextLine(pv, token);
      });
      hls.loadSource(url);
      hls.attachMedia(v);
    } else {
      try { v.src = url; v.load(); var pr2 = v.play(); if (pr2 && pr2.catch) pr2.catch(function () {}); }
      catch (e) { prevNextLine(pv, token); }
    }
  }
  function prevNextLine(pv, token) {
    if (S.preview !== pv || pv.token !== token || pv.done) return;
    if (pv.wd) { clearTimeout(pv.wd); pv.wd = 0; }
    if (pv.urlIdx + 1 < pv.ch.urls.length) {
      pv.urlIdx++;
      startPreviewUrl(pv, pv.ch.urls[pv.urlIdx]);
    } else {
      // 所有备线都试过：标记结束，避免残余的 error 回调把备线循环重试
      pv.done = true;
      if (pv.hls) { try { pv.hls.destroy(); } catch (e) {} pv.hls = null; }
      prevStatus('该频道暂无可用预览信号', true);
    }
  }
  // tv.js 焦点每次落到控件上都会回调这里：焦点在频道卡片上停留满 2 秒才起预览
  function onFocus(el) {
    if (!S.menuOpen) return;
    var card = el && el.closest ? el.closest('.tv-channel') : null;
    if (!card) {
      // 焦点移到分类 / 顶部按钮等非频道控件：撤销尚未触发的预览等待（已在播的预览保留）
      if (S.prevTimer) { clearTimeout(S.prevTimer); S.prevTimer = 0; }
      prevWait(false);
      if (!S.preview) prevStatus('', false);
      return;
    }
    var idx = parseInt(card.dataset.i, 10);
    if (isNaN(idx) || !S.channels[idx]) return;
    // 焦点回到正在预览的频道：保留已有预览，取消待发的切换
    if (S.preview && S.preview.idx === idx) {
      if (S.prevTimer) { clearTimeout(S.prevTimer); S.prevTimer = 0; }
      prevWait(false);
      return;
    }
    if (S.prevTimer) clearTimeout(S.prevTimer);
    setPrevMeta(S.channels[idx]);
    S.prevTimer = setTimeout(function () {
      S.prevTimer = 0;
      if (!S.menuOpen) return;
      // 触发时再核对一次焦点确实还停在这张卡片上，且没有切到别的预览
      var f = document.querySelector('.tv-channel.tv-focus');
      if (!f || parseInt(f.dataset.i, 10) !== idx) return;
      if (S.preview && S.preview.idx === idx) return;
      startPreview(idx);
    }, PREVIEW_DEBOUNCE);
  }

  // ---------- TV 版后台更新检测（GitHub Releases / android-tv apk） ----------
  // 启动后静默检测一次，此后每 2 小时复核；有新版本只在「设置」入口亮绿点 + 设置内静态展示，
  // 全程不弹任何弹窗或 Toast 提醒。设置内可手动「检查更新 / 忽略此版本 / 前往下载」。
  var TV_VER = (function () {
    var m = /(?:^|\s)Mujian(?:Phone)?TV\/([0-9]+(?:\.[0-9]+)+)/i.exec(navigator.userAgent || '');
    return m ? m[1] : '0.0.0';
  })();
  var UPD_FEED = 'https://api.github.com/repos/Chris8929/mujian/releases?per_page=30';
  var IGNORE_KEY = 'mujian.tv.ignoredUpdate';
  var U = { phase: 'idle', latest: null, error: '', checkedAt: 0, timer: 0 };

  function verCmp(a, b) {
    var x = String(a || '').replace(/^v/i, '').split(/[.\-+]/), y = String(b || '').replace(/^v/i, '').split(/[.\-+]/);
    for (var i = 0; i < 3; i++) {
      var n = parseInt(x[i], 10) || 0, m = parseInt(y[i], 10) || 0;
      if (n !== m) return n > m ? 1 : -1;
    }
    return 0;
  }
  function fmtSize(n) {
    n = Number(n) || 0;
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return n + ' B';
  }
  function pickTvUpdate(releases) {
    if (!Array.isArray(releases)) return null;
    var re = /^Mujian-([0-9]+(?:\.[0-9]+)+)-android-tv\.apk$/i;
    var best = null;
    for (var i = 0; i < releases.length; i++) {
      var r = releases[i];
      if (!r || r.draft) continue;
      var assets = r.assets || [];
      for (var j = 0; j < assets.length; j++) {
        var a = assets[j];
        var m = re.exec((a && a.name) || '');
        if (!m) continue;
        var ver = m[1];
        if (verCmp(ver, TV_VER) <= 0) continue;
        if (best && verCmp(ver, best.version) <= 0) continue;
        best = {
          version: ver, url: a.browser_download_url || '', name: a.name || '', size: a.size || 0,
          notes: String(r.body || '').trim(), page: r.html_url || '', published: r.published_at || ''
        };
      }
    }
    return best;
  }
  function updHasNews() {
    return !!(U.latest && U.latest.version && U.latest.version !== lsGet(IGNORE_KEY, ''));
  }
  function updRowHtml() {
    var h = '<div class="tv-set-label">版本与更新 <span class="tv-ver-tag">当前 v' + esc(TV_VER) + '</span></div>';
    if (U.phase === 'checking') {
      h += '<div class="tv-upd-line">正在从 GitHub 检查 TV 新版本…</div>';
    } else if (updHasNews()) {
      var L = U.latest;
      h += '<div class="tv-upd-line hot">发现新版本 <strong>v' + esc(L.version) + '</strong>' +
        (L.published ? ' · ' + esc(String(L.published).slice(0, 10)) + ' 发布' : '') +
        (L.size ? ' · ' + fmtSize(L.size) : '') + '</div>';
      var notes = String(L.notes || '').slice(0, 700);
      h += '<div class="tv-upd-notes">' + (notes ? esc(notes) : '该版本未附带更新说明。') + '</div>';
    } else if (U.latest) {
      h += '<div class="tv-upd-line">已忽略 v' + esc(U.latest.version) + ' · 当前 v' + esc(TV_VER) + ' 可继续使用</div>';
    } else if (U.error) {
      h += '<div class="tv-upd-line warn">检查失败：' + esc(U.error) + '</div>';
    } else if (U.checkedAt) {
      h += '<div class="tv-upd-line">已是最新版本 v' + esc(TV_VER) + '</div>';
    } else {
      h += '<div class="tv-upd-line">后台会自动检查更新，也可手动检测。</div>';
    }
    h += '<div class="tv-set-btns">' +
      '<button class="btn primary" data-act="tv-upd-check">' + (U.phase === 'checking' ? '检测中…' : '检查更新') + '</button>' +
      (updHasNews()
        ? '<button class="btn" data-act="tv-upd-open">前往下载</button>' +
          '<button class="btn" data-act="tv-upd-ignore">忽略此版本</button>'
        : (U.latest ? '<button class="btn" data-act="tv-upd-clearignore">不再忽略</button>' : '')) +
      '</div><div class="tv-set-hint">仅检测 TV 版安装包（Mujian-*-android-tv.apk），后台自动检测、每 2 小时复核；不弹窗提醒，有更新只在设置入口亮绿点。</div>';
    return h;
  }
  function syncUpdDots() {
    var on = updHasNews();
    var els = document.querySelectorAll('.tv-set-btn[data-act="tv-settings"], .tv-menu-headbtns [data-act="tv-settings"]');
    for (var i = 0; i < els.length; i++) els[i].classList.toggle('tv-upd-has', on);
  }
  function refreshUpdUi() {
    syncUpdDots();
    if (isSettingsOpen()) {
      var f = document.querySelector('#tvSettingsHost .tv-focus');
      openSettings(f && f.dataset && f.dataset.act ? '[data-act="' + f.dataset.act + '"]' : null);
    }
  }
  function checkTvUpdate() {
    if (U.phase === 'checking') return;
    U.phase = 'checking'; U.error = '';
    refreshUpdUi();
    var feed = window.MUJIAN_TV_UPDATE_FEED; // 自测钩子：可用假 releases 数组替代 GitHub 返回
    var p = Array.isArray(feed)
      ? Promise.resolve(feed)
      : window.Api.getText(UPD_FEED + '&t=' + Date.now()).then(function (t) { return JSON.parse(t); });
    p.then(function (data) {
      if (data && !Array.isArray(data)) throw new Error((data && data.message) || '返回数据异常');
      U.latest = pickTvUpdate(data); U.phase = 'idle'; U.checkedAt = Date.now(); U.error = '';
      refreshUpdUi();
    }).catch(function (e) {
      U.phase = 'idle'; U.error = (e && e.message) || '网络异常';
      refreshUpdUi();
    });
  }
  function startUpdWatch() {
    // 独立手机混合包复用手机版「我的 → 检查更新」（一键下载安装），不重复启用 TV 后台检测
    if (PHONE_TV || U.timer) return;
    setTimeout(function () { checkTvUpdate(); }, 2500);
    U.timer = setInterval(function () { checkTvUpdate(); }, 2 * 3600 * 1000);
  }

  // ---------- 设置弹层 ----------
  function settingsHost() { return hostById('tvSettingsHost'); }
  function settingsHtml() {
    var last = S.last;
    var isTv = S.priority === 'tv';
    var curLabel = isTv ? 'TV优先' : '影视优先';
    var menu = '';
    if (S.prioMenu) {
      menu = '<div class="tv-select-menu">' +
        '<button class="tv-select-opt' + (!isTv ? ' on' : '') + '" data-act="tv-priority-opt" data-v="media"><span>影视优先</span><i>' + (!isTv ? '✓' : '') + '</i></button>' +
        '<button class="tv-select-opt' + (isTv ? ' on' : '') + '" data-act="tv-priority-opt" data-v="tv"><span>TV优先</span><i>' + (isTv ? '✓' : '') + '</i></button>' +
        '</div>';
    }
    var srcRows = S.sources.map(function (x, i) {
      var on = x.url === S.source;
      return '<div class="tv-src-item' + (on ? ' on' : '') + '">' +
        '<span class="tv-src-name">' + esc(x.name || sourceLabel(x.url)) + '</span>' +
        '<button class="btn small' + (on ? ' primary' : '') + '" data-act="tv-source-use" data-i="' + i + '">' + (on ? '使用中' : '使用') + '</button>' +
        '<button class="btn small" data-act="tv-source-del" data-i="' + i + '">删除</button></div>';
    }).join('');
    return '<div class="sheet-mask" data-act="tv-settings-mask"><div class="sheet tv-settings-sheet" data-stop="1">' +
      '<button class="close" data-act="tv-settings-close">✕</button>' +
      '<h2 style="margin:0 0 4px;font-size:25px;font-weight:700">设置</h2>' +
      '<div class="tv-set-cat"><span class="tv-set-cat-tag">TV</span><span class="tv-set-cat-line"></span></div>' +
      '<div class="tv-set-row">' +
      '<div class="tv-set-label">自定义信号源</div>' +
      '<input id="tvSourceInput" class="tv-set-input" type="text" value="' + attr(S.source) + '" placeholder="' + attr(DEF_SOURCE) + '" autocomplete="off">' +
      '<div class="tv-set-btns"><button class="btn primary" data-act="tv-settings-save">保存并刷新</button>' +
      '<button class="btn" data-act="tv-settings-default">恢复默认</button>' +
      '<button class="btn" data-act="tv-source-add">＋ 加入列表</button>' +
      '<button class="btn" data-act="tv-import-file">导入本地 M3U</button></div>' +
      '<div class="tv-set-hint">支持标准 M3U 列表，按 group-title 分类；同名频道的多个地址自动作为备线。默认：内置源（央视频道 1–17 + 全国卫视高清）；也可在下方列表切换其它在线源或粘贴自定义地址。</div>' +
      (srcRows ? '<div class="tv-src-list">' + srcRows + '</div>' : '') + '</div>' +
      '<div class="tv-set-row tv-set-priority-row">' +
      '<div class="tv-set-label">启动优先级</div>' +
      '<div class="tv-select-wrap">' +
      '<button class="tv-select' + (S.prioMenu ? ' open' : '') + '" data-act="tv-priority-toggle"><span>' + curLabel + '</span><i>' + (S.prioMenu ? '▴' : '▾') + '</i></button>' +
      menu +
      '</div>' +
      '<div class="tv-set-hint">' + (isTv
        ? 'TV优先：每次启动直接打开上次关闭的 TV 频道画面' + (last ? '（上次：' + esc(last.name) + '）' : '（尚无上次频道，将播放第一个频道）')
        : '影视优先：每次启动后处在影视首页，可在右上角 TV 标签随时看电视') + '</div></div>' +
      '<div class="tv-set-cat"><span class="tv-set-cat-tag">EPG / 备份</span><span class="tv-set-cat-line"></span></div>' +
      '<div class="tv-set-row">' +
      '<div class="tv-set-label">EPG 节目单地址（XMLTV，可选）</div>' +
      '<input id="tvEpgInput" class="tv-set-input" type="text" value="' + attr(S.epgUrl) + '" placeholder="留空则不加载节目单" autocomplete="off">' +
      '<div class="tv-set-btns"><button class="btn primary" data-act="tv-epg-save">保存 EPG 地址</button>' +
      '<button class="btn" data-act="tv-epg-clear">清空 EPG</button></div>' +
      '<div class="tv-set-hint">仅当信号源带 tvg-id / x-tvg-url 或手动填入 XMLTV 地址时显示节目单；按需加载，不常驻轮询。</div></div>' +
      '<div class="tv-set-row">' +
      '<div class="tv-set-label">设置备份与播放诊断</div>' +
      '<div class="tv-set-btns"><button class="btn" data-act="tv-backup-export">导出设置</button>' +
      '<button class="btn" data-act="tv-backup-import">恢复本机备份</button>' +
      '<button class="btn" data-act="tv-backup-pick">从文件恢复</button>' +
      '<button class="btn" data-act="tv-diag">播放诊断</button></div>' +
      '<div class="tv-set-hint">备份写入应用私有目录，无需存储权限；含信号源、启动优先级、收藏、最近观看与好频道记录。</div></div>' +
      (PHONE_TV
        ? '<div class="tv-set-cat"><span class="tv-set-cat-tag">版本与更新</span><span class="tv-set-cat-line"></span></div>' +
          '<div class="tv-set-row"><div class="tv-set-label">当前 v' + esc(TV_VER) + '</div>' +
          '<div class="tv-upd-line">检查更新与一键升级在「我的 → 检查更新」，有新版本仅亮绿点不弹窗。</div></div>'
        : '<div class="tv-set-cat"><span class="tv-set-cat-tag">版本与更新</span><span class="tv-set-cat-line"></span></div>' +
          '<div class="tv-set-row">' + updRowHtml() + '</div>') +
      '<div class="tv-set-cat"><span class="tv-set-cat-tag">更新日志</span><span class="tv-set-cat-line"></span></div>' +
      '<div class="tv-set-row"><div class="tv-cl">' + ((window.MujianChangelog && window.MujianChangelog.tvHtml()) || '') + '</div></div>' +
      '<div class="tv-set-btns" style="margin-top:20px">' +
      '<button class="btn" data-act="tv-settings-clearlast">清除上次频道</button>' +
      '<button class="btn" data-act="tv-settings-close">关闭</button></div>' +
      '</div></div>';
  }
  function openSettings(keepFocusSel) {
    settingsHost().innerHTML = settingsHtml();
    if (keepFocusSel) focusSel(keepFocusSel);
  }
  function closeSettings() {
    var host = document.getElementById('tvSettingsHost');
    if (host) host.innerHTML = '';
    S.prioMenu = false;
  }
  function isSettingsOpen() {
    var host = document.getElementById('tvSettingsHost');
    return !!(host && host.children.length);
  }
  function saveSource(url, addOnly) {
    if (!isBuiltin(url) && !/^https?:\/\//i.test(url || '')) { toast('请输入以 http:// 或 https:// 开头的信号源地址'); return; }
    if (addOnly) {
      addSource(url);
      toast('已加入信号源列表');
      if (isSettingsOpen()) openSettings('[data-act="tv-source-add"]');
      return;
    }
    S.source = url;
    lsSet(K.source, url);
    addSource(url);
    S.channels = []; S.groups = []; S.group = ''; S.loaded = false; S.error = '';
    S.epgData = null;
    lsDel(K.cache);
    closeSettings();
    if (sec() !== 'tv') refreshPage();
    else fetchSource();
  }
  function useSource(url) {
    if (isBuiltin(url) || /^https?:\/\//i.test(url || '')) { saveSource(url); return; }
    if (/^local:\/\//i.test(url || '')) {
      S.source = url;
      lsSet(K.source, url);
      S.channels = []; S.groups = []; S.group = ''; S.loaded = false; S.error = '';
      lsDel(K.cache);
      closeSettings();
      if (sec() !== 'tv') refreshPage();
      else fetchSource();
    }
  }
  function refreshAfterSettings() {
    S.channels = []; S.groups = []; S.group = ''; S.loaded = false; S.error = '';
    S.epgData = null;
    lsDel(K.cache);
    closeSettings();
    if (sec() !== 'tv') refreshPage();
    else fetchSource();
  }

  // ---------- 设置备份与文件导入 ----------
  function exportBackup() {
    var b = bridge();
    if (!b || !b.saveBackup) { toast('当前环境不支持备份'); return; }
    var data = {
      v: 1, source: S.source, sources: S.sources, priority: S.priority,
      last: S.last, good: S.good, fav: S.fav, recent: S.recent, epg: S.epgUrl,
      local: S.localText && S.localText.length < 600000 ? S.localText : ''
    };
    try { b.saveBackup(utf8ToB64(JSON.stringify(data))); }
    catch (e) { toast('导出失败'); }
  }
  function applyBackup(text) {
    var d;
    try { d = JSON.parse(text); } catch (e) { toast('备份文件格式无效'); return; }
    if (!d || typeof d !== 'object') { toast('备份文件格式无效'); return; }
    if (typeof d.source === 'string' && /^(https?:\/\/|local:\/\/|builtin:\/\/)/i.test(d.source)) { S.source = d.source; lsSet(K.source, S.source); }
    if (Object.prototype.toString.call(d.sources) === '[object Array]') { S.sources = d.sources; lsSet(K.sources, S.sources); }
    if (d.priority === 'tv' || d.priority === 'media') { S.priority = d.priority; lsSet(K.priority, d.priority); }
    if (d.last) { S.last = d.last; lsSet(K.last, d.last); }
    if (Object.prototype.toString.call(d.good) === '[object Array]') { S.good = d.good; lsSet(K.good, S.good); }
    if (Object.prototype.toString.call(d.fav) === '[object Array]') { S.fav = d.fav; lsSet(K.fav, S.fav); }
    if (Object.prototype.toString.call(d.recent) === '[object Array]') { S.recent = d.recent; lsSet(K.recent, S.recent); }
    if (typeof d.epg === 'string') { S.epgUrl = d.epg; lsSet(K.epg, S.epgUrl); }
    if (typeof d.local === 'string' && d.local) { S.localText = d.local; try { lsSet(K.localcache, { text: d.local }); } catch (e) {} }
    toast('设置已恢复，正在刷新信号源');
    refreshAfterSettings();
  }
  function pickLocalFile(id) {
    var b = bridge();
    if (!b || !b.pickFile) { toast('当前环境不支持文件选择'); return; }
    try { b.pickFile(id); } catch (e) { toast('无法打开文件选择器'); }
  }
  function handlePickedFile(id, b64) {
    var text = b64ToUtf8(b64);
    if (!text) { toast('读取文件失败或文件超过 2MB'); return; }
    if (id === 'bak') { applyBackup(text); return; }
    if (id === 'm3u') {
      if (text.indexOf('#EXTINF') < 0) { toast('所选文件不是有效的 M3U 列表'); return; }
      var list = parseM3u(text);
      if (!list.length) { toast('文件中没有可播放的频道'); return; }
      S.localText = text;
      try { lsSet(K.localcache, { text: text }); } catch (e) { toast('文件较大，重启后需重新导入'); }
      S.source = 'local://m3u';
      lsSet(K.source, S.source);
      addSource(S.source, '本地 M3U');
      toast('已导入本地 M3U：' + list.length + ' 个频道');
      refreshAfterSettings();
    }
  }

  // ---------- EPG 节目单弹层 ----------
  function epgHost() { return hostById('tvEpgHost'); }
  function isEpgOpen() { var h = document.getElementById('tvEpgHost'); return !!(h && h.children.length); }
  function epgIndex() {
    var cur = S.player && S.player.ch;
    if (!cur) return 0;
    for (var i = 0; i < S.channels.length; i++) {
      if (S.channels[i].name === cur.name && S.channels[i].group === cur.group) return i;
    }
    return 0;
  }
  function epgHtml() {
    var ch = S.channels[epgIndex()];
    var info = ch ? epgNow(ch) : null;
    var body = '';
    if (!S.epgUrl) {
      body = emptyState('尚未配置 EPG 地址', '在设置中填入 XMLTV 节目单地址后即可查看正在播与接下来播出的节目') +
        '<div class="tv-err-btns"><button class="btn primary" data-act="tv-epg-settings">去设置</button></div>';
    } else if (!info) {
      body = '<div class="state"><div class="big">◷</div><div class="t">' + esc(ch ? ch.name : '当前频道') + ' 暂无节目数据</div>' +
        '<div class="m">可能 EPG 尚未加载，或该频道未匹配到节目单</div>' +
        '<div class="tv-err-btns"><button class="btn primary" data-act="tv-epg-refresh">刷新节目单</button></div></div>';
    } else {
      body = '<div class="tv-epg-rows">' + info.list.map(function (x) {
        var now = Date.now(), on = x.s <= now && x.e > now;
        return '<div class="tv-epg-row' + (on ? ' on' : '') + '"><span class="tv-epg-time">' + hhmm(x.s) + '–' + hhmm(x.e) + '</span>' +
          '<span class="tv-epg-title">' + esc(x.t) + '</span>' + (on ? '<span class="tv-epg-live">正在播出</span>' : '') + '</div>';
      }).join('') + '</div>';
    }
    return '<div class="sheet-mask" data-act="tv-epg-mask"><div class="sheet tv-epg-sheet" data-stop="1">' +
      '<button class="close" data-act="tv-epg-close">✕</button>' +
      '<h2 style="margin:0 0 6px;font-size:24px;font-weight:700">节目单 · ' + esc(ch ? ch.name : '—') + '</h2>' +
      '<div class="tv-set-btns" style="margin:0 0 12px">' +
        '<button class="btn small" data-act="tv-epg-prev">◀ 上一频道</button>' +
        '<button class="btn small" data-act="tv-epg-next">下一频道 ▶</button>' +
        '<button class="btn small" data-act="tv-epg-refresh">↻ 刷新</button></div>' +
      body + '</div></div>';
  }
  function openEpg() {
    closeSettings();
    epgHost().innerHTML = epgHtml();
    focusSel('[data-act="tv-epg-close"]');
    if (S.epgUrl) loadEpg(false).then(function () {
      if (isEpgOpen()) { epgHost().innerHTML = epgHtml(); focusSel('[data-act="tv-epg-close"]'); }
    });
  }
  function closeEpg() {
    var h = document.getElementById('tvEpgHost');
    if (h) h.innerHTML = '';
  }
  function epgStep(dir) {
    if (!S.channels.length) return;
    var i = epgIndex(), n = S.channels.length;
    i = (i + dir + n) % n;
    playChannelObj(S.channels[i]);
    closeEpg();
    openEpg();
  }

  // ---------- 播放诊断弹层 ----------
  function diagHost() { return hostById('tvDiagHost'); }
  function isDiagOpen() { var h = document.getElementById('tvDiagHost'); return !!(h && h.children.length); }
  function openDiag() {
    var p = S.player;
    var info = [
      ['信号源', sourceLabel(S.source)],
      ['频道', p && p.ch ? p.ch.name + '（' + p.ch.group + '）' : '未播放'],
      ['当前备线', p && p.ch ? (p.urlIdx + 1) + ' / ' + p.ch.urls.length : '—'],
      ['画面分辨率', p && p.w ? p.w + '×' + p.h : '—'],
      ['播放状态', p ? (p.error || p.status || ((p.diag && p.diag.length) ? '近期有播放异常，详见下方事件' : '正常播放')) : '—'],
      ['EPG 地址', S.epgUrl || '未配置'],
      ['收藏 / 最近', S.fav.length + ' / ' + S.recent.length]
    ].map(function (x) {
      return '<div class="tv-diag-row"><span>' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b></div>';
    }).join('');
    var errs = p && p.diag && p.diag.length
      ? '<div class="tv-set-label" style="margin-top:14px">最近播放事件</div><div class="tv-diag-errs">' +
        p.diag.map(function (e) { return '<div>' + esc(e) + '</div>'; }).join('') + '</div>'
      : '';
    diagHost().innerHTML = '<div class="sheet-mask" data-act="tv-diag-mask"><div class="sheet tv-diag-sheet" data-stop="1">' +
      '<button class="close" data-act="tv-diag-close">✕</button>' +
      '<h2 style="margin:0 0 12px;font-size:24px;font-weight:700">播放诊断</h2>' + info + errs +
      '<div class="tv-set-btns" style="margin-top:16px"><button class="btn primary" data-act="tv-diag-close">关闭</button></div>' +
      '</div></div>';
    focusSel('[data-act="tv-diag-close"]');
  }
  function closeDiag() {
    var h = document.getElementById('tvDiagHost');
    if (h) h.innerHTML = '';
  }

  // ---------- 确认返回影视页 ----------
  function openDialog() {
    if (S.dialog) return;
    S.dialog = true;
    hostById('tvDialogHost').innerHTML = '<div class="sheet-mask tv-confirm-mask" data-act="tv-confirm-mask"><div class="sheet tv-confirm" data-stop="1">' +
      '<div class="tv-confirm-ic">◀</div>' +
      '<h3>返回影视页？</h3>' +
      '<p>将停止当前 TV 播放并返回影视首页。再次进入 TV 会继续播放上次的频道。</p>' +
      '<div class="tv-confirm-btns">' +
        '<button class="btn primary" data-act="tv-confirm-cancel">继续观看</button>' +
        '<button class="btn" data-act="tv-confirm-home">返回影视</button>' +
      '</div></div></div>';
    focusSel('[data-act="tv-confirm-cancel"]');
  }
  function closeDialog() {
    if (!S.dialog) return;
    S.dialog = false;
    var h = document.getElementById('tvDialogHost');
    if (h) h.innerHTML = '';
  }
  function leaveToHome() {
    closeDialog();
    if (window.M && window.M.go && sec() === 'tv') window.M.go('home');
    else leave();
  }

  // ---------- 全屏观看（看电视） ----------
  var seq = 0, prevSeq = 0, osdTimer = 0;
  function clearWd(p) { if (p && p.wd) { clearTimeout(p.wd); p.wd = 0; } clearStall(p); }
  function clearStall(p) { if (p && p.stallWd) { clearTimeout(p.stallWd); p.stallWd = 0; } }
  function frameCount(v) {
    try { if (v.getVideoPlaybackQuality) return v.getVideoPlaybackQuality().totalVideoFrames || 0; } catch (e) {}
    try { return v.webkitDecodedFrameCount || 0; } catch (e) { return 0; }
  }
  // 起播后「不报错但一直缓冲」的假活检测：以解码帧数是否推进为准（直播 currentTime 会被回补分片带着走，不可靠）
  function armStall(p, token) {
    clearStall(p);
    p.stallWd = setTimeout(function () {
      if (S.player !== p || p.token !== token || p.stalled) return;
      var v = document.getElementById('video');
      var now = Date.now();
      var fc = frameCount(v);
      var moved = fc > (p.lastFrames || 0);
      p.lastFrames = fc;
      var fresh = now - (p.lastFragAt || 0) < 6000;
      if (!v || v.paused || moved || (fresh && v.readyState >= 3)) { p.stallCount = 0; armStall(p, token); return; }
      p.stallCount = (p.stallCount || 0) + 1;
      if (p.stallCount >= 3) {
        p.stalled = true;
        recordDiag('起播后持续无画面推进，自动切换备线');
        nextLine(p, token);
        return;
      }
      armStall(p, token);
    }, 5000);
  }
  function destroyHls() {
    var p = S.player;
    if (!p) return;
    clearWd(p);
    if (p.hls) { try { p.hls.destroy(); } catch (e) {} p.hls = null; }
  }
  function hideOsd() {
    if (osdTimer) { clearTimeout(osdTimer); osdTimer = 0; }
    var el = document.getElementById('tvOsd');
    if (el) el.classList.remove('show');
  }
  function showOsd(main, sub) {
    var el = document.getElementById('tvOsd');
    if (!el) return;
    var epg = (S.player && S.player.ch) ? epgNow(S.player.ch) : null;
    var allSub = sub || '';
    if (epg) allSub += (allSub ? ' · ' : '') + '正在播：' + epg.cur.t;
    el.innerHTML = '<div class="osd-main">' + esc(main) + '</div>' + (allSub ? '<div class="osd-sub">' + esc(allSub) + '</div>' : '');
    el.classList.add('show');
    if (osdTimer) clearTimeout(osdTimer);
    osdTimer = setTimeout(function () {
      osdTimer = 0;
      var x = document.getElementById('tvOsd');
      if (x) x.classList.remove('show');
    }, 2800);
  }
  function saveLast(ch, url) {
    S.last = { name: ch.name, group: ch.group, url: url || ch.urls[0], source: S.source };
    lsSet(K.last, S.last);
    markRecent(ch);
  }
  function updateStatus() {
    var p = S.player; if (!p) return;
    var el = document.getElementById('playerStatus');
    if (!el) return;
    if (p.error) {
      el.style.display = 'flex';
      el.innerHTML = '<div class="ps-ic">⚠</div><div>' + esc(p.error) + '</div>' +
        '<div class="ps-actions"><button class="btn small" data-act="tv-player-retry">重试</button>' +
        '<button class="btn small" data-act="tv-player-nextline">切换备线</button>' +
        '<button class="btn small" data-act="tv-player-menu">频道列表</button></div>';
      if (!p.errFocused) {
        p.errFocused = true;
        setTimeout(function () {
          if (S.player !== p || !p.error) return;
          focusSel('[data-act="tv-player-retry"]');
        }, 140);
      }
    } else if (p.status) {
      el.style.display = 'flex';
      el.innerHTML = '<span class="spinner"></span><div>' + esc(p.status) + '</div>';
    } else {
      el.style.display = 'none'; el.innerHTML = '';
    }
  }
  function renderPlayer() {
    var host = document.getElementById('playerHost'); if (!host) return;
    var p = S.player; if (!p) { host.innerHTML = ''; return; }
    host.innerHTML = '<div class="player tv-live-player">' +
      '<div class="player-stage" id="playerStage">' +
      '<video id="video" playsinline webkit-playsinline preload="auto" poster="' + BLANK_POSTER + '"></video>' +
      '<div class="player-status" id="playerStatus"></div>' +
      '<div class="tv-osd" id="tvOsd"></div>' +
      (PHONE_TV ? '<div class="phone-tv-bar">' +
        '<button class="btn small" data-act="tv-ch-prev">◀ 上一台</button>' +
        '<button class="btn small primary" data-act="tv-ch-list">▤ 频道</button>' +
        '<button class="btn small" data-act="tv-ch-next">下一台 ▶</button>' +
        '<button class="btn small" data-act="tv-player-menu">全部频道</button>' +
        '</div>' : '') +
      '</div></div>';
    updateStatus();
  }
  function suspendMain() {
    var p = S.player; if (!p) return;
    clearWd(p);
    destroyHls();
    p.status = ''; p.error = ''; p.errFocused = false;
    hideOsd();
    var v = document.getElementById('video');
    if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} }
    var st = document.getElementById('playerStatus');
    if (st) { st.style.display = 'none'; st.innerHTML = ''; }
  }
  function stopMain() {
    destroyHls();
    if (S.player) { clearWd(S.player); S.player = null; }
    hideOsd();
    var host = document.getElementById('playerHost');
    if (host) host.innerHTML = '';
  }
  function chKey(ch) { return ((ch && ch.group) || '') + '\u0001' + ((ch && ch.name) || ''); }
  function markGood(ch) {
    if (!ch) return;
    var k = chKey(ch), list = S.good || (S.good = []);
    var at = list.indexOf(k);
    if (at >= 0) list.splice(at, 1);
    list.push(k);
    if (list.length > 80) list.splice(0, list.length - 80);
    lsSet(K.good, list);
  }
  // 启动时进的频道是坏频道：按环形距离由近到远找「最近的好频道」——
  // 先挑曾经播成功过且最近的；没有记录（或都试过）再按距离逐个试未试过的频道
  function autoFallbackNext(p) {
    if (!p || !p.autoFallback) return null;
    if ((p.hops || 0) >= MAX_AUTO_HOPS) return null;
    var curKey = chKey(p.ch);
    var tried = p.autoTried || (p.autoTried = []);
    if (tried.indexOf(curKey) < 0) tried.push(curKey);
    var list = S.channels || [], n = list.length, i;
    if (n < 2) return null;
    var ci = -1;
    for (i = 0; i < n; i++) { if (list[i] === p.ch || chKey(list[i]) === curKey) { ci = i; break; } }
    if (ci < 0) return null;
    var order = [], seen = {};
    seen[curKey] = 1;
    for (var d = 1; d < n && order.length < n - 1; d++) {
      var f = list[(ci + d) % n], b = list[(ci - d + n) % n];
      if (f && !seen[chKey(f)]) { seen[chKey(f)] = 1; order.push(f); }
      if (b && !seen[chKey(b)]) { seen[chKey(b)] = 1; order.push(b); }
    }
    var good = S.good || [];
    for (i = 0; i < order.length; i++) {
      var gk = chKey(order[i]);
      if (good.indexOf(gk) >= 0 && tried.indexOf(gk) < 0) return order[i];
    }
    for (i = 0; i < order.length; i++) {
      if (tried.indexOf(chKey(order[i])) < 0) return order[i];
    }
    return null;
  }
  function nextLine(p, token) {
    if (S.player !== p || p.token !== token) return;
    clearWd(p);
    if (p.urlIdx + 1 < p.ch.urls.length) {
      p.urlIdx++;
      startUrl(p.ch.urls[p.urlIdx]);
    } else {
      if (p.autoFallback) {
        var alt = autoFallbackNext(p);
        if (alt) {
          var triedKeys = p.autoTried || (p.autoTried = []);
          if (triedKeys.indexOf(chKey(p.ch)) < 0) triedKeys.push(chKey(p.ch));
          playChannelObj(alt, null, { autoFallback: true, autoTried: triedKeys, hops: (p.hops || 0) + 1 });
          showOsd(alt.name, '原频道无信号 · 已自动切到最近的好频道');
          return;
        }
      }
      p.status = '';
      p.error = '该频道所有备线均无法连接，按上/下键换台，或按菜单键选频道 / 修改信号源';
      p.errFocused = false;
      updateStatus();
    }
  }
  function startUrl(url) {
    var p = S.player; if (!p || !url) return;
    var token = ++seq;
    clearWd(p);
    p.token = token; p.mediaRecover = 0; p.errFocused = false;
    p.stalled = false; p.stallCount = 0; p.lastFragAt = Date.now(); p.lastTickTime = 0;
    p.status = '正在连接备线 ' + (p.urlIdx + 1) + '/' + p.ch.urls.length + '…'; p.error = '';
    destroyHls();
    updateStatus();
    var v = document.getElementById('video');
    if (!v) return;
    // 单路超时保护：迟迟没有数据就自动切下一条备线
    p.wd = setTimeout(function () {
      if (S.player !== p || p.token !== token) return;
      if (v.readyState < 1) { recordDiag('备线 ' + (p.urlIdx + 1) + ' 起播超时'); nextLine(p, token); }
    }, LINE_TIMEOUT);
    v.onplaying = function () {
      if (S.player !== p || p.token !== token) return;
      clearWd(p); p.status = ''; p.error = ''; p.autoFallback = false; updateStatus();
      p.lastFragAt = Date.now();
      p.lastFrames = frameCount(v);
      p.lastTickTime = v.currentTime || 0;
      p.w = v.videoWidth || 0; p.h = v.videoHeight || 0;
      if (p.w && p.h) recordDiag('备线 ' + (p.urlIdx + 1) + ' 起播 ' + p.w + '×' + p.h);
      armStall(p, token);
      markGood(p.ch);
    };
    v.onwaiting = function () { if (S.player === p && p.token === token && !p.status && !p.error) { p.status = '缓冲中…'; updateStatus(); } };
    v.onerror = function () { recordDiag('备线 ' + (p.urlIdx + 1) + ' 视频错误'); nextLine(p, token); };
    // 直播分片动辄 5–10MB，不能经原生桥 base64 回传（旧 WebView 会因超大 eval 字符串卡死/OOM）；
    // 页面是 file:// 且已开 universal access + 允许混合内容，hls.js 直接用 WebView 自带 XHR 拉流最稳。
    if (/\.m3u8(\?|$)/i.test(url) && window.Hls && window.Hls.isSupported()) {
      var cfg = {
        enableWorker: false, lowLatencyMode: false, backBufferLength: 30,
        manifestLoadingTimeOut: 8000, levelLoadingTimeOut: 8000, fragLoadingTimeOut: 10000
      };
      var hls = new Hls(cfg);
      p.hls = hls;
      hls.on(window.Hls.Events.MANIFEST_PARSED, function () {
        if (S.player === p && p.token === token) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
      });
      hls.on(window.Hls.Events.FRAG_BUFFERED, function () {
        if (S.player === p && p.token === token) p.lastFragAt = Date.now();
      });
      hls.on(window.Hls.Events.ERROR, function (ev, data) {
        if (S.player !== p || p.token !== token || !data) return;
        if (!data.fatal) {
          // 画面还没起来就出现网络类非致命错误：这条备线不通，直接换下一条
          if (v.readyState < 1 && data.type === window.Hls.ErrorTypes.NETWORK_ERROR &&
              (data.details === 'fragLoadTimeOut' || data.details === 'fragLoadError' || data.details === 'levelLoadTimeOut')) {
            recordDiag('备线 ' + (p.urlIdx + 1) + ' ' + data.details);
            nextLine(p, token);
          }
          return;
        }
        recordDiag('备线 ' + (p.urlIdx + 1) + ' 致命错误 ' + (data.details || data.type || ''));
        if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && p.mediaRecover < 2) {
          p.mediaRecover++;
          p.status = '解码异常，正在恢复…'; updateStatus(); hls.recoverMediaError();
        } else nextLine(p, token);
      });
      hls.loadSource(url);
      hls.attachMedia(v);
    } else {
      try { v.src = url; v.load(); var pr2 = v.play(); if (pr2 && pr2.catch) pr2.catch(function () {}); }
      catch (e) { nextLine(p, token); }
    }
  }
  function playChannelObj(ch, preferUrl, opts) {
    if (!ch || !ch.urls || !ch.urls.length) { toast('该频道暂无可用地址'); return; }
    if (S.menuOpen) closeMenu(false);
    closeDialog();
    S.menuOpen = false;
    stopPreview();
    closeSettings();
    var url = preferUrl && ch.urls.indexOf(preferUrl) >= 0 ? preferUrl : ch.urls[0];
    var urlIdx = Math.max(0, ch.urls.indexOf(url));
    saveLast(ch, url);
    destroyHls();
    hideOsd();
    S.player = { ch: ch, urlIdx: urlIdx, status: '', error: '', hls: null, token: 0, wd: 0, stallWd: 0, stallCount: 0,
      stalled: false, lastFragAt: 0, lastTickTime: 0, w: 0, h: 0, diag: [], mediaRecover: 0, errFocused: false,
      autoFallback: !!(opts && opts.autoFallback), autoTried: (opts && opts.autoTried) ? opts.autoTried.slice() : [], hops: (opts && opts.hops) || 0 };
    clearDigit();
    renderPlayer();
    startUrl(url);
  }

  // 当前分类下的频道（换台范围）；未筛选分类时为全部频道
  function visibleChannels() {
    if (!S.group) return S.channels;
    var out = [];
    for (var i = 0; i < S.channels.length; i++) if (S.channels[i].group === S.group) out.push(S.channels[i]);
    return out;
  }
  function switchChannel(dir) {
    var list = visibleChannels();
    if (!list.length) return;
    var cur = S.player && S.player.ch;
    var at = -1;
    if (cur) {
      for (var k = 0; k < list.length; k++) {
        if (list[k].name === cur.name && list[k].group === cur.group) { at = k; break; }
      }
    }
    if (list.length === 1) { showOsd(list[0].name, '当前分类只有这一个频道'); return; }
    var next = list[at < 0 ? 0 : (at + dir + list.length) % list.length];
    playChannelObj(next);
    var ni = 0;
    for (var j = 0; j < list.length; j++) if (list[j] === next) { ni = j; break; }
    showOsd(next.name, next.group + ' · 频道 ' + (ni + 1) + '/' + list.length + (S.group ? ' · 分类：' + S.group : ''));
  }
  function switchLine(dir) {
    var p = S.player; if (!p) return;
    p.autoFallback = false;
    var n = p.ch.urls.length;
    if (n <= 1) { showOsd(p.ch.name, '该频道只有一路信号'); return; }
    p.urlIdx = (p.urlIdx + dir + n) % n;
    saveLast(p.ch, p.ch.urls[p.urlIdx]);
    startUrl(p.ch.urls[p.urlIdx]);
    showOsd(p.ch.name, '更换片源 · 备线 ' + (p.urlIdx + 1) + '/' + n);
  }

  // 启动/进入 TV 时选频道：优先上次关闭前的频道，否则第一个频道
  function findLastChannel() {
    for (var i = 0; i < S.channels.length; i++) {
      if (S.channels[i].name === S.last.name && S.channels[i].group === S.last.group) return S.channels[i];
    }
    return { name: S.last.name, group: S.last.group || '上次频道', logo: '', urls: [S.last.url] };
  }
  function pickStartChannel() {
    if (S.last && S.last.url) {
      var ch = findLastChannel();
      if (ch && ch.urls && ch.urls.length) return { ch: ch, url: S.last.url };
    }
    if (S.channels.length) return { ch: S.channels[0], url: S.channels[0].urls[0] };
    return null;
  }

  // ---------- 进入 / 离开 TV 页面（观看态） ----------
  function enter() {
    if (S.inTv) {
      if (S.menuOpen) renderMenu();
      return;
    }
    S.inTv = true;
    try { rootEl().classList.add('tv-watching'); } catch (e) {}
    closeDialog();
    ensure();
    if (S.loaded && S.channels.length && !S.error) {
      var st = pickStartChannel();
      if (st) { playChannelObj(st.ch, st.url, { autoFallback: true }); return; }
    }
    openMenu();
  }
  function leave() {
    if (!S.inTv) return;
    S.inTv = false;
    closeDialog();
    closeSettings();
    closeEpg();
    closeDiag();
    clearDigit();
    S.menuOpen = false;
    S.sideOpen = false;
    S.prioMenu = false;
    S.searchOpen = false;
    S.query = '';
    stopPreview();
    var mh = document.getElementById('tvMenuHost'); if (mh) mh.innerHTML = '';
    var sh = document.getElementById('tvSideHost'); if (sh) sh.innerHTML = '';
    stopMain();
    try { rootEl().classList.remove('tv-watching'); } catch (e) {}
  }

  // ---------- 数字键选台 ----------
  function handleDigit(d) {
    if (!/^[0-9]$/.test(d || '')) return;
    clearDigit();
    if (d === '0') { toast('频道号从 1 开始'); return; }
    S.digitBuf = d.slice(0, 3);
    var list = visibleChannels();
    showOsd('频道 ' + S.digitBuf + '…', '继续输入数字或等待 1.5 秒自动跳台');
    S.digitTimer = setTimeout(function () {
      S.digitTimer = 0;
      var buf = S.digitBuf; S.digitBuf = '';
      var n = parseInt(buf, 10), ch = list[n - 1];
      if (ch) {
        playChannelObj(ch);
        showOsd(ch.name, '数字键选台 · ' + buf);
      } else {
        showOsd('频道 ' + buf, '当前范围只有 ' + list.length + ' 个频道');
      }
    }, DIGIT_TIMEOUT);
  }
  // 频道卡片长按确定键：收藏 / 取消收藏
  function longOk() {
    if (!S.menuOpen) return;
    var card = document.querySelector('.tv-channel.tv-focus');
    if (!card) return;
    var idx = parseInt(card.dataset.i, 10);
    var ch = S.channels[idx];
    if (!ch) return;
    var on = toggleFav(ch);
    toast((on ? '★ 已收藏 ' : '已取消收藏 ') + ch.name);
    renderMenu();
    focusSel('.tv-channel[data-i="' + idx + '"]');
  }

  // 遥控器按键在观看态下的直通处理（由 tv.js 在导航前调用；返回 true 表示已消费）
  function remote(act, arg) {
    if (!S.inTv) return false;
    // 左侧透明频道列表打开时：上下选择、确定切换、返回 / 左键关闭、菜单键去频道预览界面
    if (S.sideOpen) {
      if (act === 'up') { sideMove(-1); return true; }
      if (act === 'down') { sideMove(1); return true; }
      if (act === 'ok') { sidePick(); return true; }
      if (act === 'digit') { closeSide(); handleDigit(arg); return true; }
      if (act === 'menu') { closeSide(false); openMenu(); return true; }
      if (act === 'left' || act === 'right' || act === 'cancel') { closeSide(); return true; }
      return true;
    }
    if (act === 'menu') {
      if (isEpgOpen()) { closeEpg(); return true; }
      if (isDiagOpen()) { closeDiag(); return true; }
      if (S.dialog || S.prioMenu) return false;
      if (isSettingsOpen()) return false;
      if (S.menuOpen) { closeMenu(true); return true; }
      if (S.player) { openMenu(); return true; }
      return false;
    }
    if (S.menuOpen || S.prioMenu || S.dialog || isSettingsOpen() || isEpgOpen() || isDiagOpen()) return false;
    if (act === 'digit') { handleDigit(arg); return true; }
    if (!S.player) return false;
    // 频道所有备线均失败时仍保留上下换台；左右/确定交给错误区按钮（重试 / 切换备线 / 频道列表）
    if (S.player.error) {
      if (act === 'up') { switchChannel(-1); return true; }
      if (act === 'down') { switchChannel(1); return true; }
      return false;
    }
    switch (act) {
      case 'up': switchChannel(-1); return true;
      case 'down': switchChannel(1); return true;
      case 'left': switchLine(-1); return true;
      case 'right': switchLine(1); return true;
      case 'ok': openSide(); return true;   // 2.6.5：确定键呼出左侧透明频道列表（不再切走频道选择页）
      default: return false;
    }
  }

  // ---------- 事件 ----------
  function handle(act, t, e) {
    switch (act) {
      case 'tv-cat':
        S.group = t.dataset.g || '';
        renderMenu();
        break;
      case 'tv-search':
        S.searchOpen = true; S.query = '';
        renderMenu();
        focusSel('#tvSearchInput');
        toast('按确定键输入频道名');
        break;
      case 'tv-search-clear': {
        S.query = '';
        var si = document.getElementById('tvSearchInput');
        if (si) si.value = '';
        var box = document.getElementById('tvMenuList');
        if (box) box.innerHTML = menuListHtml();
        focusSel('#tvSearchInput');
        break;
      }
      case 'tv-search-close':
        S.searchOpen = false; S.query = '';
        renderMenu();
        focusSel('[data-act="tv-search"]');
        break;
      case 'tv-epg': openEpg(); break;
      case 'tv-epg-close':
      case 'tv-epg-mask':
        if (act === 'tv-epg-close' || e.target === t) closeEpg();
        break;
      case 'tv-epg-prev': epgStep(-1); break;
      case 'tv-epg-next': epgStep(1); break;
      case 'tv-epg-refresh':
        loadEpg(true).then(function () {
          if (isEpgOpen()) { epgHost().innerHTML = epgHtml(); focusSel('[data-act="tv-epg-close"]'); }
        });
        break;
      case 'tv-epg-settings':
        closeEpg(); openSettings(); break;
      case 'tv-diag': openDiag(); break;
      case 'tv-diag-close':
      case 'tv-diag-mask':
        if (act === 'tv-diag-close' || e.target === t) closeDiag();
        break;
      case 'tv-source-add': {
        var inpAdd = document.getElementById('tvSourceInput');
        saveSource(inpAdd ? inpAdd.value.trim() : '', true);
        break;
      }
      case 'tv-source-use': {
        var ui = parseInt(t.dataset.i, 10);
        if (S.sources[ui]) useSource(S.sources[ui].url);
        break;
      }
      case 'tv-source-del': {
        var di = parseInt(t.dataset.i, 10);
        if (S.sources[di]) {
          var removed = S.sources.splice(di, 1)[0];
          lsSet(K.sources, S.sources);
          if (removed.url === S.source) {
            var next = S.sources.length ? S.sources[0].url : DEF_SOURCE;
            saveSource(next);
          } else openSettings('[data-act="tv-source-del"][data-i="' + Math.max(0, di - 1) + '"]');
        }
        break;
      }
      case 'tv-import-file': pickLocalFile('m3u'); break;
      case 'tv-epg-save': {
        var ein = document.getElementById('tvEpgInput');
        var eu = ein ? ein.value.trim() : '';
        if (eu && !/^https?:\/\//i.test(eu)) { toast('EPG 地址需以 http:// 或 https:// 开头'); break; }
        S.epgUrl = eu; S.epgData = null;
        if (eu) lsSet(K.epg, eu); else lsDel(K.epg);
        toast(eu ? '已保存 EPG 地址，打开节目单时按需加载' : '已清空 EPG 地址');
        openSettings('[data-act="tv-epg-save"]');
        break;
      }
      case 'tv-epg-clear':
        S.epgUrl = ''; S.epgData = null; lsDel(K.epg);
        toast('已清空 EPG 地址');
        openSettings('[data-act="tv-epg-clear"]');
        break;
      case 'tv-backup-export': exportBackup(); break;
      case 'tv-backup-import': {
        var bb = bridge();
        if (bb && bb.loadBackup) { try { bb.loadBackup(); } catch (e) { toast('读取备份失败'); } }
        else toast('当前环境不支持备份恢复');
        break;
      }
      case 'tv-backup-pick': pickLocalFile('bak'); break;
      case 'tv-refresh':
      case 'tv-retry':
      case 'tv-menu-refresh':
        fetchSource(); break;
      case 'tv-channel': {
        var i = parseInt(t.dataset.i, 10);
        if (!isNaN(i) && S.channels[i]) playChannelObj(S.channels[i]);
        break;
      }
      case 'tv-side-ch': {
        var si2 = parseInt(t.dataset.i, 10);
        if (!isNaN(si2)) sidePick(si2);
        break;
      }
      case 'tv-menu-home':
        closeDialog(); leaveToHome(); break;
      case 'tv-settings':
        S.prioMenu = false;
        openSettings(); break;
      case 'tv-settings-close':
        closeSettings(); break;
      case 'tv-settings-mask':
        if (e.target === t) closeSettings();
        break;
      case 'tv-settings-save': {
        var inp = document.getElementById('tvSourceInput');
        saveSource(inp ? inp.value.trim() : '');
        break;
      }
      case 'tv-settings-default':
        saveSource(DEF_SOURCE); break;
      case 'tv-priority-toggle':
        S.prioMenu = !S.prioMenu;
        openSettings('[data-act="tv-priority-toggle"]');
        break;
      case 'tv-priority-opt': {
        var pv = t.dataset.v === 'tv' ? 'tv' : 'media';
        S.priority = pv;
        S.prioMenu = false;
        lsSet(K.priority, pv);
        toast(pv === 'tv' ? '已设为 TV优先：启动直接打开上次的 TV 频道' : '已设为 影视优先：启动进入影视首页');
        openSettings('[data-act="tv-priority-toggle"]');
        break;
      }
      case 'tv-settings-clearlast':
        S.last = null; lsDel(K.last);
        toast('已清除上次频道记录');
        if (isSettingsOpen()) openSettings('[data-act="tv-settings-clearlast"]');
        break;
      case 'tv-upd-check':
        checkTvUpdate();
        break;
      case 'tv-upd-ignore':
        if (U.latest) lsSet(IGNORE_KEY, U.latest.version);
        refreshUpdUi();
        focusSel('[data-act="tv-upd-check"]');
        break;
      case 'tv-upd-clearignore':
        lsDel(IGNORE_KEY);
        refreshUpdUi();
        focusSel('[data-act="tv-upd-check"]');
        break;
      case 'tv-upd-open': {
        var nb = bridge();
        var u = (U.latest && (U.latest.page || U.latest.url)) || '';
        if (nb && nb.openUrl && u) {
          try { nb.openUrl(u); } catch (err) { toast('无法打开浏览器，请在手机或电脑访问 GitHub 下载'); }
        } else toast('当前环境不支持打开外部链接');
        break;
      }
      case 'tv-player-retry':
        if (S.player) startUrl(S.player.ch.urls[S.player.urlIdx]);
        break;
      case 'tv-player-nextline':
        if (S.player && S.player.ch.urls.length > 1) switchLine(1);
        else toast('该频道只有一路信号');
        break;
      case 'tv-player-menu':
        openMenu(); break;
      case 'tv-ch-prev':
        switchChannel(-1); break;
      case 'tv-ch-next':
        switchChannel(1); break;
      case 'tv-ch-list':
        if (S.sideOpen) closeSide(); else openSide(); break;
      case 'tv-confirm-cancel':
        closeDialog(); break;
      case 'tv-confirm-home':
        closeDialog(); leaveToHome(); break;
      case 'tv-confirm-mask':
        if (e.target === t) closeDialog();
        break;
      default: break;
    }
  }
  function handleEscape() {
    // 左侧透明频道列表：返回关闭列表回全屏
    if (S.sideOpen) { closeSide(); return true; }
    // 返回键按弹层层级从高到低逐层关闭（诊断可从设置里打开，必须先关诊断再关设置）
    if (isDiagOpen()) { closeDiag(); return true; }
    if (S.dialog) { closeDialog(); return true; }
    if (isSettingsOpen()) { closeSettings(); return true; }
    if (isEpgOpen()) { closeEpg(); return true; }
    if (S.menuOpen) {
      if (S.searchOpen) { S.searchOpen = false; S.query = ''; renderMenu(); focusSel('[data-act="tv-search"]'); return true; }
      if (S.player) { closeMenu(true); return true; }
      openDialog(); return true;
    }
    // 2.6.5：全屏观看时返回键 → 频道预览界面（原「返回影视页？」确认框不再弹出；退出影视页用预览界面右上角「影视首页」）
    if (S.inTv) { openMenu(); return true; }
    return false;
  }


  // ---------- 手机混合包触屏语义（无遥控器）----------
  // 点中可操作控件（data-act / 按钮 / 输入框）= 确定；点其他空白位置 = 取消 / 返回
  function phoneTap(e) {
    if (!PHONE_TV || !S.inTv) return;
    var t = e.target;
    var el = t && t.closest ? t : (t && t.parentElement);
    // 左侧频道列表打开：点列表外任意位置 = 返回关闭
    if (S.sideOpen) {
      if (el && el.closest && el.closest('.tv-side')) return;   // 列表内交由 data-act 正常处理
      closeSide();
      e.stopPropagation(); e.preventDefault();
      return;
    }
    // 弹层（设置 / EPG / 诊断 / 确认框 / 优先级菜单）已有遮罩点击关闭
    if (isSettingsOpen() || isEpgOpen() || isDiagOpen() || S.dialog || S.prioMenu) return;
    var ctrl = el && el.closest ? el.closest('[data-act], button, input, select, textarea, a, label') : null;
    // 频道菜单打开：点空白处 = 取消返回（恢复观看）
    if (S.menuOpen) {
      if (ctrl) return;
      if (S.player) { closeMenu(true); e.stopPropagation(); }
      return;
    }
    // 全屏观看：点按钮/错误区按钮照常；点画面其他位置 = 返回（回到频道菜单）
    if (S.player && !ctrl) {
      openMenu();
      e.preventDefault();
    }
  }
  if (PHONE_TV) document.addEventListener('click', phoneTap, true);

  // 原生文件选择 / 备份回调
  window.__mujianFileResult = function (id, b64) { handlePickedFile(id, b64); };
  window.__mujianBackupResult = function (kind, a, b) {
    if (kind === 'save') toast(a === '1' ? ('已导出设置：' + b) : '导出设置失败');
    else if (kind === 'load') {
      if (a) applyBackup(b64ToUtf8(a));
      else toast('本机没有备份文件，请先导出设置');
    }
  };

  function onAppReady() {
    startUpdWatch();
    if (S.priority !== 'tv') return;
    if (window.M && window.M.go) window.M.go('tv');
    else enter();
  }

  window.TvSource = {
    render: function () { return ''; },
    ensure: ensure, onAppReady: onAppReady,
    handle: handle, escape: handleEscape, remote: remote, onFocus: onFocus, longOk: longOk,
    enter: enter, leave: leave,
    isPlaying: function () { return !!S.player; },
    closePlayer: function () { if (S.menuOpen) closeMenu(true); else stopMain(); }
  };
})();
