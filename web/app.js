/*
 * 暮见 · 界面逻辑（共享 Web 客户端，Electron / Android WebView / 浏览器通用）
 */
(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };
  var view = $('#view'), overlay = $('#overlay'), splash = $('#splash'), topbar = $('#topbar'), tabbar = $('#tabbar');

  var UA = navigator.userAgent || '';
  var IS_TV = /MujianTV/.test(UA);
  // 独立安卓手机包（app.mujian.phonetv）：手机版极简影视 + TV 版看电视功能
  // 保留 AND_LITE 手机交互，进入「电视」页时才临时启用 html.tv 电视样式
  var PHONE_TV = /MujianPhoneTV/.test(UA);
  if (PHONE_TV) document.documentElement.classList.add('phone-tv');
  // 安卓手机版精简：只留「首页 / 我的」两栏，去掉筛选页、下方搜索页及入口；
  // 顶栏搜索框保留，点开弹出下拉历史记录（TV 版与桌面端不受影响）
  // 手机精简版：Android 手机壳 + iOS 壳（iPhone / iPad，WKWebView 注入 mujianIOS）共用同一套「无详情页、直通播放」界面
  var AND_LITE = !!(window.Api && (Api.platform === 'android' || Api.platform === 'ios')) && !IS_TV;
  (function applyAndroidLite() {
    if (!AND_LITE) return;
    document.documentElement.classList.add('and-lite');
    // iOS 壳（iPhone / iPad）额外加 html.ios：安全区留白与 iPad 宽屏适配样式（web/ios.css）
    if (Api.platform === 'ios') document.documentElement.classList.add('ios');
    var rm = document.querySelectorAll('#nav [data-s="filter"], #nav [data-s="search"], #tabbar [data-s="filter"], #tabbar [data-s="search"]');
    for (var i = 0; i < rm.length; i++) if (rm[i].parentNode) rm[i].parentNode.removeChild(rm[i]);
    // 顶栏搜索框下拉容器
    var sb = document.querySelector('.searchbox');
    if (sb && !document.getElementById('searchDrop')) {
      var dd = document.createElement('div');
      dd.id = 'searchDrop';
      dd.className = 'search-drop hidden';
      sb.appendChild(dd);
    }
  })();

  // iOS 折叠屏（iPhone Duo）：原生桥把窗口几何推给页面（window.mujianIOS.layout，更新时派发 mujianlayout 事件）：
  //   { w, h, safe:{t,r,b,l}, occl:[{x,y,w,h,active}], div:[{x,y,w,h,active}], hinge:{available,status,angle}, flex }
  // 页面把安全区 / 遮挡区 / 折叠平分带写成 html 上的 CSS 变量与类（web/ios.css）：
  //   --mj-st/sr/sb/sl（安全区 + 未被安全区覆盖的遮挡区）、--mj-vw/vh（窗口宽高）、--mj-div-x/y/w/h（半折时的折叠带）
  //   html.duo（折叠屏设备：布局随窗口尺寸走，不锁方向）、html.duo-fold-v / -h（半折竖带 / 横带）
  var DUO = null;
  (function initDuo() {
    if (Api.platform !== 'ios') return;
    var root = document.documentElement;
    function px(v) { return (Math.round(v * 100) / 100) + 'px'; }
    function setVar(k, v) { root.style.setProperty(k, px(v)); }
    var sticky = false;
    try { sticky = sessionStorage.getItem('mujian.duo') === '1'; } catch (e) {}
    var state = { active: sticky, safe: { t: 0, r: 0, b: 0, l: 0 }, fold: null, hinge: null, flex: sticky, vw: 0, vh: 0 };
    if (sticky) root.classList.add('duo');

    function updateChromeVars() {
      var tb = document.getElementById('topbar'), tab = document.getElementById('tabbar');
      if (tb) setVar('--mj-top-h', tb.getBoundingClientRect().height);
      if (tab) setVar('--mj-tab-h', tab.offsetHeight);
    }

    function apply(layout) {
      if (!layout) return;
      var hingeAvail = !!(layout.hinge && layout.hinge.available);
      var flex = hingeAvail || !!layout.flex || sticky;
      if (flex) {
        sticky = true;
        root.classList.add('duo');
        try { sessionStorage.setItem('mujian.duo', '1'); } catch (e) {}
      }
      var W = +layout.w || window.innerWidth, H = +layout.h || window.innerHeight;
      var s = layout.safe || {};
      var st = +s.t || 0, sr = +s.r || 0, sb = +s.b || 0, sl = +s.l || 0;
      // 遮挡区（摄像头 / 竖排状态栏等）：
      //   ① 整块落在某一侧安全区留白内（如右侧 84pt 竖条）→ 已避开，不动；
      //   ② 贴边（距某条边 ≤2pt）但超出安全区留白 → 并入该侧留白；
      //   ③ 悬浮在内部的遮挡区（如 iPad 窗口顶部的多任务胶囊）→ 不撑大整侧留白，交给具体控件自身避让
      var oc = layout.occl || [];
      for (var i = 0; i < oc.length; i++) {
        var r = oc[i]; if (!r.active || !(r.w > 0) || !(r.h > 0)) continue;
        var x1 = r.x, y1 = r.y, x2 = r.x + r.w, y2 = r.y + r.h;
        if (y2 <= st + 1 || W - x1 <= sr + 1 || H - y1 <= sb + 1 || x2 <= sl + 1) continue;
        var dt = y1, dr = W - x2, db = H - y2, dl = x1;
        var k = 't', mv = dt;
        if (dr < mv) { k = 'r'; mv = dr; }
        if (db < mv) { k = 'b'; mv = db; }
        if (dl < mv) { k = 'l'; mv = dl; }
        if (mv > 2) continue;
        if (k === 't') st = Math.max(st, y2);
        else if (k === 'r') sr = Math.max(sr, W - x1);
        else if (k === 'b') sb = Math.max(sb, H - y1);
        else sl = Math.max(sl, x2);
      }
      state.flex = flex;
      state.hinge = layout.hinge || null;
      state.safe = { t: st, r: sr, b: sb, l: sl };
      state.vw = W; state.vh = H;
      setVar('--mj-st', st); setVar('--mj-sr', sr); setVar('--mj-sb', sb); setVar('--mj-sl', sl);
      setVar('--mj-vw', W); setVar('--mj-vh', H);
      // 折叠平分带：仅半折（active）时生效；高大于宽 → 竖带（左右两半屏），否则横带（上下两半屏）
      var fold = null, dv = layout.div || [];
      for (var j = 0; j < dv.length; j++) {
        if (dv[j].active && dv[j].w > 0 && dv[j].h > 0) { fold = dv[j]; break; }
      }
      state.fold = fold;
      root.classList.toggle('duo-fold-v', !!(fold && fold.h > fold.w));
      root.classList.toggle('duo-fold-h', !!(fold && fold.w >= fold.h));
      setVar('--mj-div-x', fold ? fold.x : 0); setVar('--mj-div-y', fold ? fold.y : 0);
      setVar('--mj-div-w', fold ? fold.w : 0); setVar('--mj-div-h', fold ? fold.h : 0);
      updateChromeVars();
      try { if (typeof S !== 'undefined' && S && S.player && typeof ppApplyLayout === 'function') ppApplyLayout(false); } catch (e) {}
    }

    window.addEventListener('mujianlayout', function (e) {
      apply(e && e.detail ? e.detail : (window.mujianIOS && window.mujianIOS.layout));
    });
    window.addEventListener('resize', function () { updateChromeVars(); });
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { updateChromeVars(); });
      var tb0 = document.getElementById('topbar'), tab0 = document.getElementById('tabbar');
      if (tb0) ro.observe(tb0);
      if (tab0) ro.observe(tab0);
    }
    DUO = { state: state, apply: apply, refresh: updateChromeVars };
    window.mujianDuo = DUO;
    if (window.mujianIOS && window.mujianIOS.layout) apply(window.mujianIOS.layout);
  })();

  // Windows 侧栏版：Electron 桌面壳（Windows 包）生效；Android 手机 / TV / 普通浏览器不触发
  // 播放时进入左右分栏（左固定播放器 + 右 372px「边看边找」），样式全部在 side.css（html.win-side 前缀）
  var WIN_SIDE = !!(window.mujianElectron) && !IS_TV;
  (function applyWinSide() {
    if (!WIN_SIDE) return;
    document.documentElement.classList.add('win-side');
  })();

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function attr(s) { return esc(s); }

  // ---------- 本地存储 ----------
  var KEY = { history: 'mujian.history', favorites: 'mujian.favorites', searchHistory: 'mujian.searchHistory' };
  function load(key, def) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : def; } catch (e) { return def; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  // ---------- 全局状态 ----------
  var S = {
    section: 'home',
    channels: [],
    selectedChannel: 0,           // 0 = 推荐
    hot: null, topics: null, homeLoading: false, homeError: null,
    channel: {},                  // channelId -> 频道页模型
    filter: { inited: false, loadingInit: false, groups: [], sorts: [], sel: { channelId: '2' }, sort: '2', items: [], nextVal: '', hasNext: false, loading: false, loadingMore: false, error: null, inited2: false, collapsed: false, fold: { channelChildTypeId: true, areaId: true, year: true, sort: true } },
    search: { inited: false, initData: null, field: '', keyword: '', searched: false, items: [], pageNo: 1, hasNext: false, loading: false, loadingMore: false, error: null },
    history: [], favorites: [], searchHistory: [],
    detail: { vodId: 0, data: null, loading: false, error: null, lineIdx: 0, guesses: [], guessNextVal: '', guessHasNext: false, guessLoading: false, introOpen: false },
    player: null,
    topic: null
  };
  S.history = load(KEY.history, []);
  S.favorites = load(KEY.favorites, []);
  S.searchHistory = load(KEY.searchHistory, []);

  var toastTimer = null;
  function toast(msg) {
    var old = document.querySelector('.toast');
    if (old) old.remove();
    var d = document.createElement('div');
    d.className = 'toast';
    d.textContent = msg;
    document.body.appendChild(d);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { if (d.parentNode) d.remove(); }, 2000);
  }

  // ---------- 小工具 ----------
  function cover(v) { return v && v.coverImg ? String(v.coverImg) : ''; }
  function cornerText(v) {
    if (v.remark) return v.remark;
    if (v.iconList && v.iconList.length && v.iconList[0].iconText) return v.iconList[0].iconText;
    return '';
  }
  function metaLine(v) {
    var parts = String(v.flags || '').split('/').map(function (s) { return s.trim(); }).filter(Boolean);
    if (parts.length >= 2) return parts[0] + ' · ' + parts[1];
    return v.flags || '';
  }
  function cardHtml(v, extra, act) {
    var cv = cover(v), ct = cornerText(v), sc = v.score ? String(v.score) : '';
    var rm = extra === 'fav'
      ? '<button class="fav-remove" data-act="fav-remove" data-id="' + attr(v.vodId) + '">取消收藏</button>'
      : (extra === 'hist' ? '<button class="fav-remove" data-act="hist-remove" data-id="' + attr(v.vodId) + '">移出</button>' : '');
    return '<div class="card" data-act="' + attr(act || 'card') + '" data-id="' + attr(v.vodId) + '" data-cov="' + attr(cv) + '">' +
      '<div class="poster"><div class="ph">▶</div>' +
      (cv ? '<img loading="lazy" src="' + attr(cv) + '" alt="" onerror="this.style.display=\'none\'">' : '') +
      (ct ? '<span class="corner">' + esc(ct) + '</span>' : '') +
      (sc ? '<span class="score">' + esc(sc) + '</span>' : '') +
      rm +
      '</div>' +
      '<div class="name">' + esc(v.vodName || '') + '</div>' +
      '<div class="meta">' + esc(metaLine(v)) + '</div>' +
      '</div>';
  }
  function gridHtml(list, extra) {
    if (!list || !list.length) return '<div class="state"><div class="big">◌</div><div class="t">这里还没有内容</div><div class="m">换个分类或稍后再来看看</div></div>';
    return '<div class="grid">' + list.map(function (v) { return cardHtml(v, extra); }).join('') + '</div>';
  }
  function dedupeAppend(oldList, newList) {
    var seen = {};
    oldList.forEach(function (v) { seen[v.vodId] = 1; });
    newList.forEach(function (v) { if (!seen[v.vodId]) { seen[v.vodId] = 1; oldList.push(v); } });
    return oldList;
  }
  function loadingHtml(text) { return '<div class="loading-row"><span class="spinner"></span>' + esc(text || '加载中…') + '</div>'; }
  function errorHtml(msg, act) {
    return '<div class="state"><div class="big">⚠</div><div class="t">加载失败</div><div class="m">' + esc(msg || '线路连接失败，请稍后重试') + '</div>' +
      (act ? '<button class="btn primary" data-act="' + act + '">重试</button>' : '') + '</div>';
  }

  // ---------- 顶栏 / 导航 ----------
  function setNav() {
    // 安卓精简版：搜索结果页不在底栏里，高亮来源页面（默认首页）
    var cur = S.section;
    if (AND_LITE && cur === 'search') cur = S._searchFrom || 'home';
    Array.prototype.forEach.call(document.querySelectorAll('#nav button, #tabbar button'), function (b) {
      b.classList.toggle('on', b.dataset.s === cur);
    });
  }

  // ---------- 首页 / 频道 ----------
  function renderHome() {
    if (S.homeLoading && !S.hot) return loadingHtml('正在连接服务…');
    if (S.homeError && !S.hot) return errorHtml(S.homeError, 'retry-home');
    var isTv = document.documentElement.classList.contains('tv');
    // 电视版首页去掉「推荐 / 短剧 / …」整排频道标签，直接进入热门推荐与专题
    var h = isTv ? '' : '<div class="chips scroll home-chips" data-sk="home-chips">' +
      '<button class="chip' + (S.selectedChannel === 0 ? ' on' : '') + '" data-act="channel" data-id="0">推荐</button>' +
      S.channels.map(function (c) {
        return '<button class="chip' + (S.selectedChannel === c.channelId ? ' on' : '') + '" data-act="channel" data-id="' + attr(c.channelId) + '">' + esc(c.channelName) + '</button>';
      }).join('') + '</div>';

    if (S.selectedChannel === 0) {
      var hot = (S.hot && S.hot.hotVodList) || [];
      h += '<div class="section"><div class="section-head"><h3>热门推荐</h3></div>' +
        (hot.length ? '<div class="grid">' + hot.map(function (v) { return cardHtml(v); }).join('') + '</div>' : loadingHtml('正在加载推荐…')) + '</div>';
      if (S.topics && S.topics.length) {
        S.topics.forEach(function (t) {
          h += '<div class="section"><div class="section-head"><h3>' + esc(t.topicName || '') + '</h3>' +
            '<button class="more" data-act="topic" data-id="' + attr(t.vodTopicId) + '">更多 ›</button></div>' +
            '<div class="row-scroll">' + (t.vodList || []).slice(0, 12).map(function (v) { return cardHtml(v); }).join('') + '</div></div>';
        });
      } else if (!S.homeLoading) {
        h += loadingHtml('专题片单加载中…');
      }
      return h;
    }

    var cid = S.selectedChannel;
    var m = S.channel[cid];
    if (!m || (!m.inited && !m.loading)) { loadChannel(cid, true); }
    if (!m) return h + loadingHtml('正在加载频道…');
    // 子分类 / 排序标签条始终先输出：切排序或子分类时只换下方影片，标签条不消失、位置不乱跳
    h += '<div class="chips scroll" id="childChips" data-sk="child-chips-' + attr(cid) + '" style="margin-bottom:6px">' +
      '<button class="chip' + (!m.childId ? ' on' : '') + '" data-act="child" data-id="0">全部</button>' +
      (m.children || []).map(function (c) {
        return '<button class="chip' + (m.childId === c.channelId ? ' on' : '') + '" data-act="child" data-id="' + attr(c.channelId) + '">' + esc(c.channelName) + '</button>';
      }).join('') + '</div>';
    h += '<div class="chips scroll" data-sk="sort-chips" style="margin-bottom:16px">' +
      [[1, '最新'], [2, '人气'], [3, '评分'], [4, '热搜']].map(function (x) {
        return '<button class="chip' + (m.sort === x[0] ? ' on' : '') + '" data-act="csort" data-id="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div>';
    if (m.loading && !m.items.length) return h + loadingHtml('正在加载频道…');
    if (m.error && !m.items.length) return h + errorHtml(m.error, 'retry-channel');
    h += gridHtml(m.items);
    if (m.loadingMore) h += loadingHtml('加载更多…');
    else if (m.hasNext) h += '<div style="text-align:center;margin-top:18px"><button class="btn" data-act="cmore">加载更多</button></div>';
    return h;
  }

  function ensureChannel(cid) { return S.channel[cid] || (S.channel[cid] = { cid: cid, inited: false, loading: false, loadingMore: false, children: [], childId: 0, sort: 2, items: [], nextVal: '', hasNext: false, error: null }); }

  function loadChannel(cid, reset) {
    var m = ensureChannel(cid);
    if (m.loading || m.loadingMore) return;
    if (reset) { m.inited = true; m.loading = true; m.items = []; m.nextVal = ''; m.hasNext = false; m.error = null; }
    else m.loadingMore = true;
    if (reset) render();
    var tasks = [];
    tasks.push(Api.childList(cid).then(function (d) { m.children = (d && d.childChannelList) || []; }).catch(function () {}));
    var conds = [{ filerName: 'channelId', filerValue: String(cid) }];
    if (m.childId) conds.push({ filerName: 'childChannelId', filerValue: String(m.childId) });
    tasks.push(Api.queryNow(conds, m.sort, reset ? '' : m.nextVal, 21).then(function (p) {
      var items = (p && p.items) || [];
      if (reset) m.items = items; else dedupeAppend(m.items, items);
      m.nextVal = (p && p.nextVal) || '';
      m.hasNext = !!(p && p.hasNext);
    }).catch(function (e) { if (reset) m.error = e.message || '加载失败'; }));
    Promise.all(tasks).then(function () {
      m.loading = false; m.loadingMore = false;
      if (S.section === 'home' && S.selectedChannel === cid) render();
    });
  }

  function pickChannel(id) {
    if (S.selectedChannel === id) return;
    S.selectedChannel = id;
    if (id === 0) { render(); return; }
    var m = ensureChannel(id);
    if (m.inited && m.items.length) { render(); } else { loadChannel(id, true); }
  }

  // ---------- 筛选 ----------
  function ensureFilter(force) {
    if (S.filter.loadingInit) return;
    if (S.filter.inited && !force) { render(); return; }
    var firstLoad = !S.filter.inited;
    S.filter.loadingInit = true;
    if (firstLoad) render();
    Api.searchFilter(S.filter.sel.channelId || '').then(function (d) {
      S.filter.groups = ((d && d.filterList) || []).filter(function (g) { return g.filterName !== 'playPower' && g.filterValueList && g.filterValueList.length; });
      S.filter.sorts = (d && d.sortList) || [];
      S.filter.inited = true;
      // 换了频道后，旧频道里选过的类型/地区/年份可能不存在了，清掉失效项
      Object.keys(S.filter.sel).forEach(function (name) {
        if (name === 'channelId') return;
        var g = S.filter.groups.find(function (x) { return x.filterName === name; });
        var cur = String(S.filter.sel[name]);
        if (!g || !g.filterValueList.some(function (o) { return String(o.id) === cur; })) delete S.filter.sel[name];
      });
      var def = S.filter.sorts.find(function (s) { return s.hasDefault === true; });
      if (def && def.sortType) S.filter.sort = String(def.sortType);
    }).catch(function (e) { S.filter.error = e.message; }).then(function () {
      S.filter.loadingInit = false;
      if (S.section !== 'filter') return;
      if (S.filter.inited) {
        S.filter.loading = false;
        updateFilterSide();
        loadFilter(false);
      } else {
        render();
      }
    });
  }
  function filterConditions() {
    return ['channelId', 'areaId', 'year', 'channelChildTypeId'].map(function (name) {
      var v = S.filter.sel[name];
      return v ? { filerName: name, filerValue: String(v) } : null;
    }).filter(Boolean);
  }
  function loadFilter(more) {
    var f = S.filter;
    if (f.loading || f.loadingMore) return;
    if (!more) { f.loading = true; f.items = []; f.nextVal = ''; f.hasNext = false; f.error = null; }
    else f.loadingMore = true;
    // 只刷新右栏结果，左栏筛选框保持原 DOM 与滚动位置不动
    updateFilterResults();
    Api.queryNow(filterConditions(), f.sort, more ? f.nextVal : '', 21).then(function (p) {
      var items = (p && p.items) || [];
      if (!more) f.items = items; else dedupeAppend(f.items, items);
      f.nextVal = (p && p.nextVal) || '';
      f.hasNext = !!(p && p.hasNext);
    }).catch(function (e) { if (!more) f.error = e.message || '加载失败'; }).then(function () {
      f.loading = false; f.loadingMore = false;
      if (S.section === 'filter') updateFilterResults();
    });
  }
  function filterLabel(name) { return { channelId: '频道', areaId: '地区', year: '年份', channelChildTypeId: '类型' }[name] || name; }

  // 右栏结果区（独立刷新，不重建左栏）
  function filterResultsHtml() {
    var f = S.filter;
    var h = '';
    if (f.loading && !f.items.length) h += loadingHtml('正在筛选…');
    else if (f.error && f.inited) h += errorHtml(f.error, 'retry-filter-results');
    else {
      h += gridHtml(f.items);
      if (f.loadingMore) h += loadingHtml('加载更多…');
      else if (f.hasNext) h += '<div class="load-more"><button class="btn" data-act="fmore">加载更多</button></div>';
    }
    return h;
  }
  function updateFilterResults() {
    if (S.section !== 'filter') return;
    var box = document.getElementById('filterResults');
    if (!box) { render(); return; }
    box.innerHTML = filterResultsHtml();
  }
  // 同步左栏标签选中态（原地改 class，不重建 DOM、不丢焦点、不跳滚动条）
  function syncFilterChips() {
    var side = document.getElementById('filterSide');
    if (!side) return;
    var f = S.filter;
    Array.prototype.forEach.call(side.querySelectorAll('[data-act="fpick"]'), function (b) {
      var g = b.dataset.g, v = b.dataset.v || '';
      var cur = f.sel[g] === undefined ? '' : String(f.sel[g]);
      b.classList.toggle('on', cur === v);
    });
    Array.prototype.forEach.call(side.querySelectorAll('[data-act="fsort"]'), function (b) {
      b.classList.toggle('on', String(f.sort) === b.dataset.t);
    });
  }
  function applyFilterCollapse() {
    var wrap = document.getElementById('filterWrap');
    if (!wrap) { render(); return; }
    var f = S.filter;
    if (f.collapsed) wrap.classList.add('collapsed'); else wrap.classList.remove('collapsed');
    var btn = wrap.querySelector('[data-act="ftoggle"]');
    if (btn) btn.textContent = f.collapsed ? '展开筛选 ›' : '‹ 收起筛选';
  }

  // 左栏筛选框内容（频道 → 类型 → 地区 → 年份；类型放前面，最常用）
  function filterSideInnerHtml() {
    var f = S.filter;
    var h = '';
    var order = ['channelId', 'channelChildTypeId', 'areaId', 'year'];
    var groups = f.groups.slice().sort(function (a, b) {
      var ia = order.indexOf(a.filterName), ib = order.indexOf(b.filterName);
      if (ia < 0) ia = 99; if (ib < 0) ib = 99;
      return ia - ib;
    });
    groups.forEach(function (g) {
      var cur = f.sel[g.filterName] === undefined ? '' : String(f.sel[g.filterName]);
      var name = g.filterName, foldable = name !== 'channelId';
      var folded = !!(foldable && f.fold && f.fold[name]);
      h += '<div class="filter-group' + (folded ? ' folded' : '') + '" data-group="' + attr(name) + '">' +
        '<div class="fg-head"><div class="fg-title">' + esc(filterLabel(name)) + '</div>' +
        (foldable ? '<button class="fg-toggle" data-act="gfold" data-g="' + attr(name) + '">' + (folded ? '展开' : '收起') + '</button>' : '') +
        '</div><div class="chips">';
      if (foldable) {
        h += '<button class="chip' + (!cur ? ' on' : '') + '" data-act="fpick" data-g="' + attr(name) + '" data-v="">全部</button>';
      }
      h += g.filterValueList.map(function (v) {
        return '<button class="chip' + (cur === String(v.id) ? ' on' : '') + '" data-act="fpick" data-g="' + attr(name) + '" data-v="' + attr(v.id) + '">' + esc(v.name) + '</button>';
      }).join('');
      h += '</div></div>';
    });
    if (f.sorts.length) {
      var sf = !!(f.fold && f.fold.sort);
      h += '<div class="filter-group' + (sf ? ' folded' : '') + '" data-group="sort">' +
        '<div class="fg-head"><div class="fg-title">排序</div>' +
        '<button class="fg-toggle" data-act="gfold" data-g="sort">' + (sf ? '展开' : '收起') + '</button>' +
        '</div><div class="chips">' +
        f.sorts.map(function (s) {
          var st = String(s.sortType);
          return '<button class="chip' + (String(f.sort) === st ? ' on' : '') + '" data-act="fsort" data-t="' + attr(st) + '">' + esc(s.sortName || '') + '</button>';
        }).join('') + '</div></div>';
    }
    return h;
  }
  // 仅重建左栏内部内容（切频道时分组变了），保留左栏位置与滚动进度
  function updateFilterSide() {
    var side = document.getElementById('filterSide');
    if (!side) { render(); return; }
    var top = side.scrollTop || 0;
    side.innerHTML = filterSideInnerHtml();
    side.scrollTop = top;
  }

  function renderFilter() {
    var f = S.filter;
    var h = '<div class="page-title">筛选 <span class="sub">按频道、类型、地区、年份组合查找</span></div>';
    if (f.loadingInit && !f.inited && !f.groups.length) return h + loadingHtml('正在加载筛选项…');
    if (f.error && !f.items.length && f.inited === false) return h + errorHtml(f.error, 'retry-filter');
    h += '<div class="filter-wrap' + (f.collapsed ? ' collapsed' : '') + '" id="filterWrap">';
    if (f.inited) h += '<aside class="filter-side" id="filterSide">' + filterSideInnerHtml() + '</aside>';
    h += '<section class="filter-main"><div class="fm-head"><button class="btn small fm-toggle" data-act="ftoggle">' +
      (f.collapsed ? '展开筛选 ›' : '‹ 收起筛选') + '</button></div>' +
      '<div id="filterResults">' + filterResultsHtml() + '</div></section></div>';
    return h;
  }

  // ---------- 搜索 ----------
  function ensureSearchInit() {
    if (S.search.inited) return;
    S.search.inited = true;
    Api.searchInit().then(function (d) { S.search.initData = d; if (S.section === 'search' && !S.search.searched) render(); }).catch(function () {});
  }
  function suggestions() {
    var d = S.search.initData || {};
    var out = (d.guessKeywordList || []).slice();
    if (d.hotKeyword && out.indexOf(d.hotKeyword) < 0) out.unshift(d.hotKeyword);
    return out;
  }
  function addSearchHistory(kw) {
    S.searchHistory = [kw].concat(S.searchHistory.filter(function (x) { return x !== kw; })).slice(0, 16);
    save(KEY.searchHistory, S.searchHistory);
  }
  function submitSearch(raw) {
    var kw = String(raw || '').trim();
    if (!kw) return;
    // Windows 侧栏版：播放中提交顶栏搜索 = 结束播放并进搜索页
    if (WIN_SIDE && S.player) { closePlayer(); sbCancelScroll(); }
    if (S.section !== 'search') S._searchFrom = S.section;
    S.section = 'search';
    S.search.field = kw; S.search.keyword = kw; S.search.searched = true;
    addSearchHistory(kw);
    closeSearchDrop();
    if (AND_LITE) { var ti = $('#topSearch'); if (ti) { ti.value = kw; ti.blur(); } }
    setNav();
    fetchSearch(true);
  }
  // 安卓精简版：顶栏搜索框下拉（历史记录；输入时按关键字过滤）
  var dropOpen = false;
  function renderSearchDrop() {
    var box = document.getElementById('searchDrop');
    if (!box) return;
    var inp = $('#topSearch');
    var q = String((inp && inp.value) || '').trim().toLowerCase();
    var all = S.searchHistory || [];
    var list = all.filter(function (k) { return !q || String(k).toLowerCase().indexOf(q) >= 0; });
    var h = '<div class="sd-head"><span>搜索历史</span>' + (all.length ? '<button data-act="sd-clear">清空</button>' : '') + '</div>';
    if (list.length) {
      h += '<div class="sd-list">' + list.map(function (k) {
        return '<button class="sd-item" data-act="sd-pick" data-k="' + attr(k) + '"><span class="sd-ico">⌕</span><span class="sd-k">' + esc(k) + '</span></button>';
      }).join('') + '</div>';
    } else {
      h += '<div class="sd-empty">' + (all.length ? '没有匹配的历史记录' : '暂无搜索历史') + '</div>';
    }
    box.innerHTML = h;
  }
  function openSearchDrop() {
    var box = document.getElementById('searchDrop');
    if (!box) return;
    dropOpen = true;
    renderSearchDrop();
    box.classList.remove('hidden');
  }
  function closeSearchDrop() {
    var box = document.getElementById('searchDrop');
    if (!box || !dropOpen) return false;
    dropOpen = false;
    box.classList.add('hidden');
    return true;
  }
  function fetchSearch(reset) {
    var s = S.search;
    if (reset) { s.loading = true; s.error = null; s.pageNo = 1; s.items = []; }
    else s.loadingMore = true;
    render();
    Api.search(s.keyword, s.pageNo, 21).then(function (p) {
      var items = (p && p.items) || [];
      if (reset) s.items = items; else dedupeAppend(s.items, items);
      s.hasNext = !!(p && p.hasNext);
      s.pageNo += 1;
      s.error = null;
    }).catch(function (e) { if (!s.loadingMore || !s.items.length) s.error = e.message || '加载失败'; }).then(function () {
      s.loading = false; s.loadingMore = false;
      if (S.section === 'search') render();
    });
  }
  function renderSearch() {
    var s = S.search;
    var h = '';
    if (AND_LITE) {
      // 安卓精简版：不再有独立的搜索页输入区，只展示搜索结果，返回来源页面
      h += '<div class="page-title sd-res-title"><button class="chip sd-back" data-act="search-back">‹ 返回</button>搜索「' + esc(s.keyword) + '」</div>';
    } else {
      h += '<div class="page-title">搜索</div>';
      h += '<div class="search-big"><input id="searchInput" type="search" placeholder="搜索电影、电视剧、综艺、动漫" value="' + attr(s.field) + '" autocomplete="off">' +
        '<button class="btn primary" data-act="do-search">搜索</button></div>';
    }
    if (!AND_LITE && !s.searched) {
      if (S.searchHistory.length) {
        h += '<div class="kw-block"><h4>搜索历史 <button data-act="clear-sh">清空</button></h4><div class="chips">' +
          S.searchHistory.map(function (k) { return '<button class="chip" data-act="kw" data-k="' + attr(k) + '">' + esc(k) + '</button>'; }).join('') + '</div></div>';
      }
      var sug = suggestions();
      if (sug.length) {
        h += '<div class="kw-block"><h4>大家都在搜</h4><div class="chips">' +
          sug.map(function (k, i) { return '<button class="chip' + (i === 0 ? ' on' : '') + '" data-act="kw" data-k="' + attr(k) + '">' + esc(k) + '</button>'; }).join('') + '</div></div>';
      }
      var hots = (s.initData && s.initData.hotChannelList) || [];
      if (hots.length) {
        h += '<div class="kw-block"><h4>热门频道</h4><div class="chips">' +
          hots.filter(function (x) { return x.channelId > 0; }).map(function (x, i) {
            return '<button class="chip' + (i === 0 ? ' on' : '') + '" data-act="hotchannel" data-id="' + attr(x.channelId) + '">' + esc(x.channelName || '') + '</button>';
          }).join('') + '</div></div>';
      }
      if (!S.searchHistory.length && !sug.length && !hots.length) h += loadingHtml('正在加载热门搜索…');
      return h;
    }
    if (s.loading) return h + loadingHtml('正在搜索「' + s.keyword + '」…');
    if (s.error && !s.items.length) return h + errorHtml(s.error, 'retry-search');
    if (!s.items.length) return h + '<div class="state"><div class="big">⌕</div><div class="t">没有找到相关影片</div><div class="m">换个关键词试试，比如更短的片名</div></div>';
    h += gridHtml(s.items);
    if (s.loadingMore) h += loadingHtml('加载更多…');
    else if (s.hasNext) h += '<div style="text-align:center;margin-top:18px"><button class="btn" data-act="smore">加载更多</button></div>';
    return h;
  }

  // ---------- 检查更新（Android 手机版 / iOS 版：手动点选检测 GitHub Releases，有新版本则下载并安装） ----------
  var REPO_RELEASES = 'https://api.github.com/repos/Chris8929/mujian/releases?per_page=30';
  // 静态更新清单：每次发版把 update.json 作为 Release 附件上传（releases/latest/download 永远指向最新 Release），
  // 同时提交到仓库 main 分支供 jsDelivr 镜像；日常检测走这两条，不走 GitHub API，不受匿名 60 次/小时按 IP 限流影响。
  // 前两条都拿不到时才退回 GitHub API 兜底。
  var UPDATE_MANIFEST_URLS = [
    'https://github.com/Chris8929/mujian/releases/latest/download/update.json',
    'https://cdn.jsdelivr.net/gh/Chris8929/mujian@main/web/update.json',
    'https://raw.githubusercontent.com/Chris8929/mujian/main/web/update.json'
  ];
  var REPO_RELEASES_PAGE = 'https://github.com/Chris8929/mujian/releases/latest';
  // phase: idle | checking | latest | available | downloading | ready | installing | permission | error
  var UPD = { phase: 'idle', latest: null, error: '', pct: 0, done: 0, total: 0, msg: '', open: false, dot: false, auto: false };
  /** 「我的」页签上的新版本绿点（后台检测到有更新时亮起，进入「我的」页签后熄灭） */
  function updDotSync() {
    var d = document.getElementById('tabDot');
    if (d) d.classList.toggle('on', !!UPD.dot);
  }

  function updSupported() { return !!(AND_LITE && (Api.platform === 'android' || Api.platform === 'ios')); }
  function updPlatform() { return Api.platform === 'ios' ? 'ios' : 'android'; }
  function fmtSize(n) {
    n = Number(n) || 0;
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return n + ' B';
  }
  /** 版本号比较（只比前 3 段数字）：a > b 返回 1，相等 0，小于 -1 */
  function verCmp(a, b) {
    var x = String(a || '').replace(/^v/i, '').split(/[.\-+]/), y = String(b || '').replace(/^v/i, '').split(/[.\-+]/);
    for (var i = 0; i < 3; i++) {
      var n = parseInt(x[i], 10) || 0, m = parseInt(y[i], 10) || 0;
      if (n !== m) return n > m ? 1 : -1;
    }
    return 0;
  }
  /** 从 GitHub Releases 列表里挑出本平台（Android 手机 apk / iOS ipa）比当前版本新的最高版本 */
  function pickUpdate(releases) {
    if (!Array.isArray(releases)) return null;
    var plat = updPlatform();
    var re = plat === 'ios'
      ? /^Mujian-([0-9]+(?:\.[0-9]+)+)-ios-unsigned\.ipa$/i
      : (PHONE_TV
        ? /^Mujian-([0-9]+(?:\.[0-9]+)+)-android-phone-tv\.apk$/i
        : /^Mujian-([0-9]+(?:\.[0-9]+)+)-android\.apk$/i);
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
        if (verCmp(ver, APP_VERSION) <= 0) continue;
        if (best && verCmp(ver, best.version) <= 0) continue;
        best = {
          version: ver, url: a.browser_download_url || '', name: a.name || '', size: a.size || 0,
          notes: String(r.body || '').trim(), page: r.html_url || '', tag: r.tag_name || ('v' + ver),
          published: r.published_at || ''
        };
      }
    }
    return best;
  }

  /** 当前设备在更新清单里对应的键：android / ios / phone-tv */
  function updKey() { return updPlatform() === 'ios' ? 'ios' : (PHONE_TV ? 'phone-tv' : 'android'); }

  /** 从静态更新清单里挑出本平台比当前版本新的条目（字段与 pickUpdate 返回保持一致） */
  function pickFromManifest(m) {
    var r = m && m.releases && m.releases[updKey()];
    if (!r || !r.version || !r.url) return null;
    if (verCmp(r.version, APP_VERSION) <= 0) return null;
    return {
      version: String(r.version), url: r.url || '', name: r.name || '', size: Number(r.size) || 0,
      notes: String(r.notes || '').trim(), page: r.page || '', tag: r.tag || ('v' + r.version), published: r.published || ''
    };
  }

  /**
   * 取更新数据：静态清单三条地址并行请求、谁先成功用谁（任一地址卡住不拖慢整体）；
   * 2.5 秒内清单都没回来、或清单全部失败时，再放 GitHub API 兜底。
   */
  function loadUpdateSource() {
    var urls = UPDATE_MANIFEST_URLS;
    return new Promise(function (resolve, reject) {
      var failed = 0, done = false, lastErr = null, apiStarted = false;
      function ok(src) { if (done) return; done = true; resolve(src); }
      function fail(e) {
        if (done) return;
        lastErr = e || lastErr; failed++;
        if (!apiStarted && failed >= urls.length) startApi();
        else if (apiStarted && failed >= urls.length + 1) { done = true; reject(lastErr || new Error('网络异常')); }
      }
      function startApi() {
        apiStarted = true;
        Api.getText(REPO_RELEASES + '&t=' + Date.now()).then(function (t) {
          var d = JSON.parse(t);
          if (d && !Array.isArray(d)) throw new Error((d && d.message) || '返回数据异常');
          ok({ list: d });
        }).catch(fail);
      }
      urls.forEach(function (u) {
        Api.getText(u + (u.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now()).then(function (t) {
          var d = JSON.parse(t);
          if (!d || !d.releases) throw new Error('清单数据异常');
          ok({ manifest: d });
        }).catch(fail);
      });
      setTimeout(function () { if (!done && !apiStarted) startApi(); }, 2500);
    });
  }

  /** 把底层英文报错翻译成用户能看懂的中文（GitHub 匿名限流最常见） */
  function updFriendlyError(msg) {
    var s = String(msg || '');
    if (/rate limit/i.test(s)) return 'GitHub 接口访问过于频繁，已被限流（共享出口 IP 用完了每小时匿名额度）。请稍后重试，或点「打开发布页」手动下载安装。';
    if (/timeout|network|Failed to fetch|NetworkError|Load failed/i.test(s)) return '网络连接失败，请检查网络后重试。';
    return s || '网络异常，请稍后再试';
  }

  function updOpenPage() {
    var nb = nativeBridge();
    if (nb && nb.openUrl) { try { nb.openUrl(REPO_RELEASES_PAGE); return; } catch (e) {} }
    try { window.open(REPO_RELEASES_PAGE, '_blank'); } catch (e) {}
  }

  function updLabel() {
    if (!updSupported()) return '';
    switch (UPD.phase) {
      case 'checking': return '检测中…';
      case 'latest': return '已是最新 v' + APP_VERSION;
      case 'available': return '发现新版本 v' + (UPD.latest ? UPD.latest.version : '');
      case 'downloading': return '下载中 ' + UPD.pct + '%';
      case 'ready': return '下载完成 · 点击安装';
      case 'installing': return '等待安装…';
      case 'permission': return '继续安装';
      default: return '检查更新';
    }
  }
  function updBtnClass() {
    return 'upd-btn' + (UPD.phase === 'available' ? ' hot' : '') + (UPD.phase === 'checking' || UPD.phase === 'downloading' ? ' busy' : '');
  }

  function updRemove() { var m = document.getElementById('updModal'); if (m && m.parentNode) m.parentNode.removeChild(m); }
  function updClose() { UPD.open = false; updRemove(); }
  function updRefreshUi() {
    var b = document.getElementById('updBtn');
    if (b) { b.textContent = updLabel(); b.className = updBtnClass(); }
    updDotSync();
    if (UPD.open) updPaint(); else updRemove();
  }

  /** 重新渲染更新弹窗（下载进度 / 状态变化时只改弹窗内部） */
  function updPaint() {
    if (!updSupported() || !UPD.open) { updRemove(); return; }
    var m = document.getElementById('updModal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'updModal'; m.className = 'sheet-mask upd-mask'; m.setAttribute('data-act', 'upd-mask');
      m.innerHTML = '<div class="sheet upd-sheet" id="updSheet"></div>';
      document.body.appendChild(m);
    }
    var sh = document.getElementById('updSheet');
    var L = UPD.latest || {};
    var h = '';
    if (UPD.phase === 'checking') {
      h = '<div class="upd-title">检查更新</div><div class="upd-sub">正在从 GitHub 获取最新版本…</div>';
    } else if (UPD.phase === 'error' && !L.version) {
      h = '<div class="upd-title">检查更新失败</div><div class="upd-sub">' + esc(UPD.error || '网络异常，请稍后再试') + '</div>' +
        '<div class="upd-actions"><button class="btn" data-act="upd-later">关闭</button><button class="btn" data-act="upd-page">打开发布页</button><button class="btn primary" data-act="upd-retry">重试</button></div>';
      sh.innerHTML = h; return;
    } else {
      h = '<button class="close" data-act="upd-later" aria-label="关闭">×</button>' +
        '<div class="upd-title">发现新版本 <em>v' + esc(L.version) + '</em></div>' +
        '<div class="upd-sub">当前 v' + esc(APP_VERSION) + (L.size ? ' · 安装包 ' + fmtSize(L.size) : '') +
        (L.published ? ' · ' + esc(String(L.published).slice(0, 10)) + ' 发布' : '') + '</div>';
      var notes = L.notes || '';
      if (notes.length > 1200) notes = notes.slice(0, 1200) + '…';
      h += '<div class="upd-notes' + (notes ? '' : ' empty') + '">' + (notes ? esc(notes) : '该版本没有附带更新说明。') + '</div>';
      if (UPD.phase === 'downloading') {
        h += '<div class="upd-prog"><div class="upd-bar"><i style="width:' + Math.max(2, Math.min(100, UPD.pct)) + '%"></i></div>' +
          '<div class="upd-pmsg">正在下载安装包 ' + UPD.pct + '%' + (UPD.total ? '（' + fmtSize(UPD.done) + ' / ' + fmtSize(UPD.total) + '）' : '') + '</div></div>';
      } else if (UPD.phase === 'ready') {
        h += '<div class="upd-pmsg ok">下载完成' + (UPD.total ? '（' + fmtSize(UPD.total) + '）' : '') + '，正在打开系统安装界面…</div>';
      } else if (UPD.phase === 'installing') {
        h += '<div class="upd-pmsg ok">已打开系统安装界面，请按提示完成安装。</div>';
      } else if (UPD.phase === 'permission') {
        h += '<div class="upd-pmsg warn">' + esc(UPD.msg || '请在系统设置中允许「暮见」安装未知应用，授权后返回点击「继续安装」。') + '</div>';
      } else if (UPD.phase === 'error') {
        h += '<div class="upd-pmsg warn">' + esc(UPD.msg || '下载或安装失败，请重试。') + '</div>';
      }
      h += '<div class="upd-actions">';
      if (UPD.phase === 'downloading') {
        h += '<button class="btn" data-act="upd-later">后台下载</button>';
      } else if (UPD.phase === 'ready') {
        h += '<button class="btn" data-act="upd-later">关闭</button><button class="btn primary" data-act="upd-now">立即安装</button>';
      } else if (UPD.phase === 'installing') {
        h += '<button class="btn" data-act="upd-now">重新打开安装界面</button><button class="btn primary" data-act="upd-later">完成</button>';
      } else if (UPD.phase === 'permission') {
        h += '<button class="btn" data-act="upd-later">稍后</button><button class="btn primary" data-act="upd-now">继续安装</button>';
      } else if (UPD.phase === 'error') {
        h += '<button class="btn" data-act="upd-later">关闭</button><button class="btn primary" data-act="upd-now">重试</button>';
      } else if (updPlatform() === 'ios') {
        h += '<button class="btn" data-act="upd-later">稍后</button><button class="btn primary" data-act="upd-now">前往下载</button>';
      } else {
        h += '<button class="btn" data-act="upd-later">稍后</button><button class="btn primary" data-act="upd-now">下载并安装</button>';
      }
      h += '</div>';
      if (updPlatform() === 'ios') h += '<div class="upd-tip">iOS 版新包是未签名 ipa，点击后会在 Safari 打开 GitHub 下载页，下载完需按原有方式签名安装（旧版本可继续使用）。</div>';
    }
    sh.innerHTML = h;
  }

  /**
   * 拉取 GitHub Releases 与当前版本比较。
   * manual=true：用户手动点「检查更新」→ 弹窗 / toast 提示结果；
   * manual=false：启动后后台静默检测 → 不弹窗不打扰，有更新只在「我的」页签亮绿点。
   */
  function checkUpdate(manual) {
    if (!updSupported()) return;
    if (UPD.phase === 'checking') return;
    if (UPD.phase === 'downloading' || UPD.phase === 'ready' || UPD.phase === 'installing' || UPD.phase === 'permission') { if (manual) { UPD.open = true; updRefreshUi(); } return; }
    UPD.phase = 'checking'; UPD.error = ''; UPD.msg = '';
    if (!manual) UPD.open = false;
    updRefreshUi();
    var feed = window.MUJIAN_UPDATE_FEED;   // 自测钩子：可用假数据替代 GitHub 返回
    var p = Array.isArray(feed)
      ? Promise.resolve({ list: feed })
      : loadUpdateSource();
    p.then(function (src) {
      var best;
      if (src.manifest) best = pickFromManifest(src.manifest);
      else {
        var data = src.list;
        if (data && !Array.isArray(data)) throw new Error((data && data.message) || '返回数据异常');
        best = pickUpdate(data);
      }
      if (best) {
        UPD.latest = best; UPD.phase = 'available'; UPD.open = !!manual;
        if (!manual) UPD.dot = S.section !== 'mine';
      } else {
        UPD.latest = null; UPD.phase = 'latest'; UPD.open = false; UPD.dot = false;
        if (manual) toast('已是最新版本 v' + APP_VERSION);
      }
      updRefreshUi();
    }).catch(function (e) {
      var msg = updFriendlyError((e && e.message) || '网络异常');
      if (!manual) { UPD.phase = 'idle'; UPD.error = msg; updRefreshUi(); return; }
      UPD.phase = 'error'; UPD.error = msg; UPD.open = !!manual;
      updRefreshUi();
      toast('检查更新失败：' + UPD.error);
    });
  }

  function updPrimary() {
    if (UPD.phase === 'available' || (UPD.phase === 'error' && UPD.latest)) {
      if (UPD.phase === 'available' && updPlatform() === 'ios') {
        var url = (UPD.latest && (UPD.latest.page || UPD.latest.url)) || '';
        var nb = nativeBridge();
        if (url && nb && nb.openUrl) { try { nb.openUrl(url); } catch (e) {} }
        updClose(); toast('已在 Safari 打开下载页面');
      } else updDownload();
      return;
    }
    if (UPD.phase === 'ready' || UPD.phase === 'permission' || UPD.phase === 'installing') { updInstall(); return; }
    if (UPD.phase === 'error') {
      if (UPD.latest) updDownload(); else checkUpdate(true);
    }
  }
  function updDownload() {
    var L = UPD.latest; if (!L || !L.url) return;
    var nb = nativeBridge();
    if (!nb || !nb.downloadUpdate) {
      UPD.phase = 'error'; UPD.msg = '当前环境不支持应用内下载更新'; updRefreshUi(); return;
    }
    UPD.phase = 'downloading'; UPD.pct = 0; UPD.done = 0; UPD.total = L.size || 0; UPD.msg = ''; UPD.open = true;
    updRefreshUi();
    try { nb.downloadUpdate(L.url, L.name || ('Mujian-' + L.version + '-android.apk'), L.size || 0); }
    catch (e) { UPD.phase = 'error'; UPD.msg = '启动下载失败'; updRefreshUi(); }
  }
  function updInstall() {
    var nb = nativeBridge();
    if (nb && nb.installUpdate) { try { nb.installUpdate(); } catch (e) {} }
  }
  function onUpdateBtn() {
    if (!updSupported() || UPD.phase === 'checking') return;
    if (UPD.phase === 'downloading' || UPD.phase === 'ready' || UPD.phase === 'permission' || UPD.phase === 'installing') { updInstall(); UPD.open = true; updRefreshUi(); return; }
    if (UPD.phase === 'available' && UPD.latest) { UPD.open = true; updRefreshUi(); return; }
    checkUpdate(true);
  }
  // 原生下载 / 安装回调（Android DownloadManager 轮询进度 + 状态）
  window.__mujianUpdateProgress = function (pct, done, total) {
    UPD.phase = 'downloading';
    UPD.pct = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    UPD.done = Number(done) || 0;
    if (Number(total) > 0) UPD.total = Number(total);
    updRefreshUi();
  };
  window.__mujianUpdateState = function (state, msg) {
    if (state === 'downloading') { UPD.phase = 'downloading'; }
    else if (state === 'ready') { UPD.phase = 'ready'; UPD.msg = msg || ''; }
    else if (state === 'installing') { UPD.phase = 'installing'; UPD.msg = msg || ''; }
    else if (state === 'permission') { UPD.phase = 'permission'; UPD.msg = msg || ''; UPD.open = true; }
    else if (state === 'failed') { UPD.phase = 'error'; UPD.msg = msg || '下载或安装失败'; }
    updRefreshUi();
  };

  // ---------- 我的 ----------
  function mineTab() { return S._mineTab || 0; }
  function renderMine() {
    var tab = mineTab();
    var list = tab === 0 ? S.history : S.favorites;
    var h = '<div class="mine-head"><img src="assets/logo.png" alt="暮见"><div>' +
      '<div class="ttl">好戏，这就开场</div>' +
      '<div class="pills"><span class="pill">' + (Api.platform === 'ios' ? 'macOS / Windows / Android / iOS / TV' : 'macOS / Windows / Android / TV') + '</span><span class="pill mint">v' + APP_VERSION + '</span>' +
      (updSupported() ? '<button class="' + updBtnClass() + '" id="updBtn" data-act="check-update">' + esc(updLabel()) + '</button>' : '') +
      '<button class="cl-btn" data-act="open-changelog">更新日志</button>' +
      '<span class="upd-note">无广告 · 免登录 · 记录仅存本机</span></div></div></div>';
    h += '<div class="mine-tabs">' +
      '<button class="mt' + (tab === 0 ? ' on' : '') + '" data-act="mine-tab" data-i="0">观看历史 (' + S.history.length + ')</button>' +
      '<button class="mt' + (tab === 1 ? ' on' : '') + '" data-act="mine-tab" data-i="1">我的收藏 (' + S.favorites.length + ')</button>' +
      '<span class="sp"></span>' +
      (list.length ? '<button class="btn small danger" data-act="mine-clear">' + (tab === 0 ? '清空历史' : '清空收藏') + '</button>' : '') + '</div>';
    if (!list.length) {
      h += '<div class="state"><div class="big">' + (tab === 0 ? '◷' : '♡') + '</div><div class="t">' + (tab === 0 ? '还没有观看记录' : '还没有收藏') + '</div>' +
        '<div class="m">' + (tab === 0 ? '播放过的影片会出现在这里，记录仅保存在本机' : '在影片详情页点击「收藏」即可加入，收藏仅保存在本机') + '</div></div>';
    } else {
      h += '<div class="grid">' + list.map(function (v) { return cardHtml(v, tab === 0 ? 'hist' : 'fav'); }).join('') + '</div>';
    }
    return h;
  }

  // ---------- 详情 ----------
  function openDetail(vodId, coverUrl) {
    // 安卓手机版：不展示详情页，点卡片直接按第一条线路 + 第一档清晰度播放
    if (AND_LITE) { openPhonePlay(vodId, coverUrl); return; }
    var d = S.detail;
    var keepCov = (d.vodId === vodId && d.cover) ? d.cover : '';
    d.vodId = vodId; d.data = null; d.loading = true; d.error = null; d.lineIdx = 0;
    d.cover = coverUrl || keepCov;   // 主界面卡片封面先记下，详情返回后以 data.coverImg 为准（电视版播放缓冲背景用）
    d.guesses = []; d.guessNextVal = ''; d.guessHasNext = false; d.introOpen = false;
    renderOverlay();
    Api.vodDetail(vodId).then(function (data) {
      if (d.vodId !== vodId) return;
      d.data = data; d.loading = false;
      if (data && data.coverImg) d.cover = data.coverImg;
      renderDetailHost();
      loadGuesses(false);
    }).catch(function (e) {
      if (d.vodId !== vodId) return;
      d.loading = false; d.error = e.message || '加载失败';
      renderDetailHost();
    });
  }
  function closeDetail() {
    closePlayer();
    S.detail.vodId = 0; S.detail.data = null; S.detail.cover = '';
    renderDetailHost();
  }
  // 安卓手机版直通播放：静默拉详情 → 立刻起播，不渲染详情界面
  function openPhonePlay(vodId, coverUrl) {
    var d = S.detail;
    d.vodId = vodId; d.data = null; d.loading = true; d.error = null; d.lineIdx = 0;
    d.cover = coverUrl || '';
    renderPlayerHost();
    Api.vodDetail(vodId).then(function (data) {
      if (d.vodId !== vodId) return;
      d.data = data; d.loading = false;
      if (data && data.coverImg) d.cover = data.coverImg;
      var lines = (data && data.playerList) || [];
      var okLine = 0;
      for (var i = 0; i < lines.length; i++) { if (lines[i] && (lines[i].epList || []).length) { okLine = i; break; } }
      if (!lines.length || !(lines[okLine].epList || []).length) {
        d.data = null; d.error = '这部影片暂无可播放线路';
        renderPlayerHost();
        return;
      }
      openPlayer(okLine, 0);
    }).catch(function (e) {
      if (d.vodId !== vodId) return;
      d.loading = false; d.data = null; d.error = e.message || '加载失败';
      renderPlayerHost();
    });
  }
  function cancelPhonePlay() {
    playToken++;
    S.detail.vodId = 0; S.detail.data = null; S.detail.loading = false; S.detail.error = null; S.detail.cover = '';
    renderPlayerHost();
  }
  function detailGuessesHtml(d) {
    return '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px"><h4 style="margin:0">猜你喜欢</h4>' +
      (d.guessHasNext ? '<button class="btn small" data-act="guess-more">换一批</button>' : '') + '</div>' +
      (d.guesses.length ? '<div class="grid">' + d.guesses.map(function (x) { return cardHtml(x); }).join('') + '</div>' : (d.guessLoading ? loadingHtml('正在推荐…') : ''));
  }
  function loadGuesses(more) {
    var d = S.detail, v = d.data;
    if (!v || d.guessLoading) return;
    d.guessLoading = true;
    Api.guessYouLike(v.vodId, more ? d.guessNextVal : '', 12).then(function (p) {
      if (S.detail.vodId !== v.vodId) return;
      var items = (p && p.items) || [];
      if (!more) d.guesses = items; else dedupeAppend(d.guesses, items);
      d.guessNextVal = (p && p.nextVal) || '';
      d.guessHasNext = !!(p && p.hasNext);
    }).catch(function () {}).then(function () {
      d.guessLoading = false;
      if (S.detail.vodId !== v.vodId) return;
      // 详情已渲染：只刷新「猜你喜欢」容器，不重建弹层（否则入场动画会重播，看起来像详情弹了两次）
      var box = $('#detailGuesses');
      if (box && !d.loading && d.data === v) { box.innerHTML = detailGuessesHtml(d); return; }
      renderDetailHost();
    });
  }
  function isFav(id) { return S.favorites.some(function (v) { return v.vodId === id; }); }
  // 收藏 / 取消收藏（主详情与侧栏详情共用）；返回切换后的收藏状态
  function toggleFavorite(v) {
    if (!v || !v.vodId) return false;
    var fav;
    if (isFav(v.vodId)) {
      S.favorites = S.favorites.filter(function (x) { return x.vodId !== v.vodId; });
      fav = false;
      toast('已取消收藏');
    } else {
      S.favorites = [{ vodId: v.vodId, vodName: v.vodName, coverImg: v.coverImg || null, score: v.score || null, remark: v.updateRemark || null, flags: [v.year, v.areaName].filter(Boolean).join(' / ') }].concat(S.favorites).slice(0, 200);
      fav = true;
      toast('已收藏');
    }
    save(KEY.favorites, S.favorites);
    return fav;
  }
  // 电视版影片信息加载提示：不弹居中的加载对话框，只在屏幕右下角显示「加载影片信息」+ 动态省略号
  function tvInfoTip(on) {
    var el = $('#tvInfoTip');
    if (!on) { if (el && el.parentNode) el.parentNode.removeChild(el); return; }
    if (el) return;
    el = document.createElement('div');
    el.id = 'tvInfoTip';
    el.className = 'tv-loadtip';
    el.innerHTML = '<span class="tv-loadtip-txt">加载影片信息</span><span class="tv-loadtip-dots"><i></i><i></i><i></i></span>';
    (document.body || document.documentElement).appendChild(el);
  }
  function renderDetailHost() {
    var d = S.detail;
    var host = $('#detailHost');
    if (!host) return;
    tvInfoTip(false);
    // 安卓手机版取消了详情页：任何情况下都不渲染详情浮层
    if (AND_LITE) { host.innerHTML = ''; return; }
    // Windows 侧栏版：播放中收起详情浮层，不显示任何详情遮罩
    if (WIN_SIDE && document.documentElement.classList.contains('side-playing')) { host.innerHTML = ''; return; }
    if (!d.vodId) { host.innerHTML = ''; return; }
    var h = '<div class="sheet-mask" data-act="detail-mask"><div class="sheet" data-stop="1">';
    if (d.loading) {
      // 电视版：加载中不弹对话框，保持首页画面，只在角落提示；数据到位后再弹出详情
      if (IS_TV) { host.innerHTML = ''; tvInfoTip(true); return; }
      h += '<button class="close" data-act="detail-close">✕</button>' + loadingHtml('正在加载影片详情…');
      host.innerHTML = h + '</div></div>';
      return;
    }
    if (d.error || !d.data) {
      h += '<button class="close" data-act="detail-close">✕</button>' + errorHtml(d.error, 'detail-retry');
      host.innerHTML = h + '</div></div>';
      return;
    }
    var v = d.data;
    var intro = String(v.intro || '').replace(/&nbsp;/g, ' ').replace(/nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim();
    var lines = v.playerList || [];
    if (d.lineIdx >= lines.length) d.lineIdx = 0;
    var line = lines[d.lineIdx];
    var eps = (line && line.epList) || [];
    var fav = isFav(v.vodId);
    var people = function (label, arr) {
      var names = (arr || []).map(function (x) { return x.vodWorkerName; }).filter(Boolean);
      return names.length ? '<div class="detail-people"><b>' + label + '：</b>' + esc(names.join(' / ')) + '</div>' : '';
    };
    h += '<button class="close" data-act="detail-close">✕</button>';
    h += '<div class="detail-top"><div class="poster">' + (cover(v) ? '<img src="' + attr(cover(v)) + '" alt="">' : '') + '</div><div class="detail-info">';
    h += '<h2>' + esc(v.vodName) + '</h2><div class="detail-meta">';
    if (v.score) h += '<span class="pill gold">★ ' + esc(v.score) + '</span>';
    if (v.year) h += '<span>' + esc(v.year) + '</span>';
    if (v.areaName) h += '<span>' + esc(v.areaName) + '</span>';
    if (v.updateRemark) h += '<span>' + esc(v.updateRemark) + '</span>';
    (v.tagList || []).slice(0, 6).forEach(function (t) { h += '<span class="pill">' + esc(t) + '</span>'; });
    h += '</div>';
    if (intro) h += '<div class="detail-intro' + (d.introOpen ? '' : ' clamp') + '">' + esc(intro) + '</div>' +
      (intro.length > 90 ? '<button class="btn small" style="margin-top:6px" data-act="intro-toggle">' + (d.introOpen ? '收起' : '展开全部') + '</button>' : '');
    h += people('导演', v.directorList) + people('主演', v.actorList);
    h += '<div class="detail-actions"><button class="btn primary" data-act="detail-play"' + (eps.length ? '' : ' disabled') + '>▶ 立即播放</button>' +
      '<button class="btn" data-act="detail-fav">' + (fav ? '♥ 已收藏' : '♡ 收藏') + '</button></div>';
    h += '</div></div>';

    if (lines.length) {
      h += '<div class="detail-block"><h4>播放线路</h4><div class="chips">' +
        lines.map(function (l, i) {
          return '<button class="chip' + (i === d.lineIdx ? ' on' : '') + '" data-act="dline" data-i="' + i + '">' + esc(l.playerName || ('线路' + (i + 1))) + (l.totalEpCount ? ' · ' + l.totalEpCount + '集' : '') + '</button>';
        }).join('') + '</div></div>';
      h += '<div class="detail-block"><h4>选集 <span style="font-weight:400;color:var(--text-3);font-size:12px">共 ' + eps.length + ' 集' + (line && line.remark ? ' · ' + esc(line.remark) : '') + '</span></h4>';
      if (eps.length) {
        h += '<div class="ep-grid">' + eps.map(function (e, i) {
          return '<button class="ep" data-act="play" data-line="' + d.lineIdx + '" data-ep="' + i + '">' + esc(e.epName || ('第' + (i + 1) + '集')) + '</button>';
        }).join('') + '</div>';
      } else h += '<div style="color:var(--text-3);font-size:12.5px">该线路暂无剧集，换一条线路试试</div>';
      h += '</div>';
    } else {
      h += '<div class="detail-block"><div style="color:var(--text-3);font-size:12.5px">暂无可用播放线路</div></div>';
    }

    // 猜你喜欢单独放一个容器：推荐数据后到时只局部刷新这一块，不重建整个详情（避免弹层再播一次入场动画、像弹了两次）
    h += '<div class="detail-block" id="detailGuesses">' + detailGuessesHtml(d) + '</div>';
    h += '</div></div>';
    host.innerHTML = h;
    // 详情数据渲染完成后通知电视端：把焦点从加载期的「关闭」移到「立即播放」
    try { if (window.__mujianDetailReady) window.__mujianDetailReady(); } catch (e) {}
  }

  // ---------- 播放器 ----------
  var playToken = 0;
  var hlsInstance = null;
  // 安卓手机版全屏播放器 HUD 状态
  var ppHudTimer = null, ppHudOn = false, ppSheetOpen = false, ppFsState = null;
  var ppPending = null, ppPendingTimer = null;

  function closePlayer() {
    var wasSide = WIN_SIDE && document.documentElement.classList.contains('side-playing');
    playToken++;
    if (S.player) recordHistory(S.player.vod);
    S.player = null;
    destroyHls();
    if (AND_LITE) ppTeardown();
    if (IS_TV) tpTeardown();
    if (WIN_SIDE) sbTeardown();
    var host = $('#playerHost'); if (host) host.innerHTML = '';
    if (wasSide) {
      // 退出侧栏分栏：回到主界面原栏目，详情浮层保持关闭，恢复进入播放前的主列表滚动位置
      document.documentElement.classList.remove('side-playing');
      renderDetailHost();
      var y = SB.mainScroll || 0;
      var tok = ++SB.scrollTok;
      requestAnimationFrame(function () { if (SB.scrollTok === tok) window.scrollTo(0, y); });
    }
  }
  function destroyHls() {
    if (hlsInstance) { try { hlsInstance.destroy(); } catch (e) {} hlsInstance = null; }
  }
  function recordHistory(vod) {
    if (!vod || !vod.vodId) return;
    S.history = [vod].concat(S.history.filter(function (v) { return v.vodId !== vod.vodId; })).slice(0, 120);
    save(KEY.history, S.history);
  }

  function openPlayer(lineIdx, epIdx) {
    var d = S.detail, v = d.data;
    if (!v) return;
    var lines = v.playerList || [];
    var line = lines[lineIdx];
    if (!line || !(line.epList || []).length) { toast('该线路暂无可播剧集，换一条线路试试'); return; }
    S.player = {
      vod: { vodId: v.vodId, vodName: v.vodName, coverImg: v.coverImg || d.cover || null, score: v.score || null, remark: v.updateRemark || null, flags: [v.year, v.areaName].filter(Boolean).join(' / ') },
      lines: lines, lineIdx: lineIdx, epIdx: epIdx || 0,
      status: '正在解析播放地址…', error: null, refIdx: 0, token: ++playToken
    };
    if (WIN_SIDE) sbEnterPlayback();
    renderPlayerHost();
    resolveAndPlay();
  }

  function resolveAndPlay() {
    var p = S.player;
    if (!p) return;
    var token = ++playToken; p.token = token;
    p.error = null; p.status = '正在解析播放地址…'; p.refIdx = 0;
    updatePlayerStatus();
    var line = p.lines[p.lineIdx];
    var ep = (line.epList || [])[p.epIdx];
    (async function () {
      var urlStr = null, resName = '';
      try {
        if (ep && ep.epId) {
          var opts = await Api.epDetail(ep.epId);
          var usable = (opts || []).filter(function (o) { return o && o.canPlay !== false; });
          if (usable.length) {
            var def = usable.find(function (o) { return o.defaultSelect === true; }) || usable[0];
            var order = [def].concat(usable.filter(function (o) { return o !== def; }));
            p.resList = order;
            if (AND_LITE) ppRefresh();
            if (IS_TV) tpRefreshHud();
            for (var i = 0; i < order.length; i++) {
              if (!S.player || p.token !== token) return;
              try {
                var res = await Api.playUrl(ep.epId, order[i].vodResolution);
                if (res && res.playUrl) { urlStr = res.playUrl; resName = order[i].showName || ''; p.resIdx = i; break; }
              } catch (e) {}
            }
          }
        }
      } catch (e) {}
      if (!S.player || p.token !== token) return;
      if (!urlStr && line.checkM3u8) { urlStr = line.checkM3u8; resName = '线路直连'; }
      if (!urlStr) { p.status = ''; p.error = '没有可用的播放地址，试试切换线路或清晰度'; updatePlayerStatus(); return; }
      p.resName = resName;
      if (AND_LITE) ppRefresh();
      if (IS_TV) tpRefreshHud();
      var finalUrl = await Api.preferH264(urlStr);
      if (!S.player || p.token !== token) return;
      p.finalUrl = finalUrl;
      startPlayback(finalUrl, p, token);
    })();
  }

  function startPlayback(url, p, token) {
    var v = document.getElementById('video');
    if (!v) return;
    destroyHls();
    p.status = '正在缓冲…'; updatePlayerStatus();
    var recover = { n: 0 };

    v.onplaying = function () { if (S.player === p && p.token === token) { p.status = ''; updatePlayerStatus(); } };
    v.onwaiting = function () { if (S.player === p && p.token === token && !p.status) { p.status = '缓冲中…'; updatePlayerStatus(); } };
    v.onerror = function () { onPlayFail(p, token, url); };

    if (Api.platform === 'ios') {
      // iOS（WKWebView）：直接交给系统原生 HLS（AVPlayer）播放 m3u8；不走 MSE / hls.js，切后台与画中画交给系统
      try { v.src = url; v.load(); v.play().catch(function () {}); } catch (e) { onPlayFail(p, token, url); }
      return;
    }
    if (Api.platform === 'android') {
      // Android：优先 hls.js + 原生桥载入分片（走 IPv4 的原生 HTTP 栈，比 WebView 直连更稳）；
      // 若 WebView 不支持 MSE 再退回原生 HLS
      if (window.Hls && Hls.isSupported()) { useHls(url, p, token, true); return; }
      try { v.src = url; v.load(); v.play().catch(function () {}); } catch (e) { onPlayFail(p, token, url); }
      return;
    }
    useHls(url, p, token);
  }

  // Android 原生桥 loader：hls.js 的播放列表与分片都通过 AndroidBridge 取（主进程/原生层是 IPv4，绕开 WebView 的 IPv6 连接问题）
  var AndroidBridgeLoader = function () {
    function Loader(config) { this.context = config; this.stats = { aborted: false, loaded: 0, retry: 0, total: 0, chunkCount: 0, bwEstimate: 0, loading: { start: 0, first: 0, end: 0 }, parsing: { start: 0, end: 0 }, buffering: { start: 0, first: 0, end: 0 } }; }
    Loader.prototype.destroy = function () {};
    Loader.prototype.abort = function () {};
    Loader.prototype.load = function (context, config, callbacks) {
      var t0 = performance.now();
      var isText = context.responseType === 'text' || context.responseType === undefined;
      var stats = this.stats;
      stats.loading.start = t0;
      Api.getBinary(context.url).then(function (bytes) {
        var now = performance.now();
        stats.loaded = bytes.length; stats.total = bytes.length; stats.chunkCount = 1;
        stats.loading.first = now; stats.loading.end = now;
        stats.parsing.start = now; stats.parsing.end = now;
        callbacks.onSuccess({
          url: context.url,
          data: isText ? new TextDecoder('utf-8').decode(bytes) : bytes.buffer
        }, stats, context);
      }).catch(function (err) {
        console.log('[hls] fail ' + (err && err.message) + ' ' + context.url);
        callbacks.onError({ code: 0, text: 'network' }, context);
      });
    };
    return Loader;
  };

  function useHls(url, p, token, viaBridge) {
    var v = document.getElementById('video');
    if (!v) return;
    if (window.Hls && Hls.isSupported()) {
      var cfg = { enableWorker: !viaBridge, lowLatencyMode: false, backBufferLength: 30 };
      if (viaBridge) {
        cfg.loader = AndroidBridgeLoader();
        cfg.workerPath = undefined;
        cfg.enableWorker = false;
      }
      var hls = new Hls(cfg);
      hlsInstance = hls;
      p._hls = hls;
      hls.loadSource(url);
      hls.attachMedia(v);
      hls.on(Hls.Events.MANIFEST_PARSED, function () { if (S.player === p && p.token === token) v.play().catch(function () {}); });
      hls.on(Hls.Events.ERROR, function (ev, data) {
        if (S.player !== p || p.token !== token || !data || !data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          p.status = '网络波动，正在重试…'; updatePlayerStatus();
          setTimeout(function () { if (hlsInstance === hls) hls.startLoad(); }, 800);
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          p.status = '解码异常，正在恢复…'; updatePlayerStatus();
          hls.recoverMediaError();
        } else {
          onPlayFail(p, token, url);
        }
      });
    } else {
      // 原生 HLS（Safari / 部分 WebView）
      v.src = url; v.load(); v.play().catch(function () {});
    }
  }

  function onPlayFail(p, token, url) {
    if (S.player !== p || p.token !== token) return;
    // 某些 WebView 不支持 MSE：退回原生 HLS 再试一次
    if (Api.platform === 'android' && !p._hlsTried) {
      p._hlsTried = true;
      var vv = document.getElementById('video');
      if (vv) {
        p.status = '正在切换解码方式…'; updatePlayerStatus();
        try { destroyHls(); vv.src = url; vv.load(); vv.play().catch(function () {}); return; } catch (e) {}
      }
    }
    // 再尝试下一个清晰度 / 线路直连地址
    if (p.resList && p.refIdx + 1 < p.resList.length) {
      p.refIdx += 1;
      p.status = '当前清晰度不可用，正在更换…'; updatePlayerStatus();
      Api.playUrl(p.lines[p.lineIdx].epList[p.epIdx].epId, p.resList[p.refIdx].vodResolution).then(function (res) {
        if (!res || !res.playUrl) throw new Error('no url');
        return Api.preferH264(res.playUrl);
      }).then(function (u) {
        if (S.player !== p || p.token !== token) return;
        p.resName = p.resList[p.refIdx].showName || '';
        updatePlayerHead();
        startPlayback(u, p, token);
      }).catch(function () { onPlayFail(p, token, url); });
      return;
    }
    p.status = ''; p.error = '播放失败：该清晰度/线路暂时无法播放，试试切换线路或清晰度';
    updatePlayerStatus();
  }

  function currentLine() { return S.player ? S.player.lines[S.player.lineIdx] : null; }
  function currentEp() { var l = currentLine(); return l ? (l.epList || [])[S.player.epIdx] : null; }

  // ---------- 安卓手机版全屏播放器（无详情页；HUD 3.5 秒自动隐藏、底部进度线常驻；横屏自动全屏） ----------
  function ppSvg(kind) {
    if (kind === 'pause') return '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>';
    if (kind === 'play') return '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l11-6.8c.6-.4.6-1.4 0-1.8l-11-6.8c-.7-.4-1.6.1-1.6.9z"/></svg>';
    if (kind === 'back') return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
    return '';
  }
  function ppFsIcon(land) {
    return land
      ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>'
      : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  }
  function phonePlayerHtml(p) {
    var line = currentLine(), ep = currentEp();
    var sub = [ep && ep.epName, p.resName].filter(Boolean).join(' · ');
    var cov = cover(p.vod);
    return '<div class="pp" id="phonePlayer">' +
      '<div class="pp-stage" id="playerStage" data-act="pp-stage">' +
        '<video id="video" playsinline webkit-playsinline preload="auto"></video>' +
        '<div class="pp-bg" aria-hidden="true">' + (cov ? '<img src="' + attr(cov) + '" alt="" onerror="this.style.display=\'none\'">' : '') + '</div>' +
        '<div class="pp-status" id="playerStatus"></div>' +
      '</div>' +
      '<div class="pp-hud" id="ppHud" data-act="pp-stage">' +
        '<div class="pp-top"><button class="pp-back" data-act="pp-back" aria-label="返回">' + ppSvg('back') + '</button>' +
          '<div class="pp-title"><span id="playerTitle">' + esc(p.vod.vodName) + '</span><small id="playerSub">' + esc(sub) + '</small></div></div>' +
        '<button class="pp-play" id="ppToggle" data-act="pp-toggle" aria-label="播放/暂停">' + ppSvg('pause') + '</button>' +
        '<div class="pp-bottom">' +
          '<div class="pp-prog" id="ppProg">' +
            '<div class="pp-prog-track" id="ppProgTrack" data-act="pp-prog">' +
              '<i class="pp-prog-buf" id="ppProgBuf"></i><i class="pp-prog-play" id="ppProgPlay"></i><i class="pp-prog-thumb" id="ppProgThumb"></i>' +
            '</div>' +
            '<div class="pp-prog-meta"><span id="ppCur">00:00</span><i class="pp-prog-sep">/</i><span id="ppDur">--:--</span></div>' +
          '</div>' +
          '<button class="pp-chip" id="ppSrc" data-act="pp-sheet">线路</button>' +
          '<button class="pp-chip" id="ppRes" data-act="pp-sheet">清晰度</button>' +
          '<button class="pp-chip" id="ppEp" data-act="pp-sheet" style="display:none">选集</button>' +
          '<button class="pp-chip pp-fs" id="ppFs" data-act="pp-fs">' + ppFsIcon(false) + '<span>全屏</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="pp-mini-prog" id="ppMiniProg" aria-hidden="true"><i id="ppMiniBuf"></i><i id="ppMiniPlay"></i></div>' +
      '<div class="pp-sheet-wrap hidden" id="ppSheetWrap">' +
        '<div class="pp-mask" data-act="pp-mask"></div>' +
        '<div class="pp-sheet"><div class="pp-sheet-head"><b>视频源与清晰度</b><button data-act="pp-sheet-close" aria-label="关闭">✕</button></div><div class="pp-sheet-body" id="ppSheetBody"></div></div>' +
      '</div>' +
    '</div>';
  }
  function ppSyncPlayIcon() {
    var b = document.getElementById('ppToggle'); if (!b) return;
    var v = document.getElementById('video');
    var playing = !!(v && !v.paused && !v.ended);
    var st = playing ? 'pause' : 'play';
    if (b.__st === st) return;
    b.__st = st;
    b.innerHTML = ppSvg(st);
  }
  // ---------- 播放器进度条（常驻底部细线 + 控制层内可拖动条与时间） ----------
  function ppFmtTime(s) {
    if (!isFinite(s) || s < 0) s = 0;
    s = Math.floor(s);
    var hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
    return (hh ? (hh + ':' + ('0' + mm).slice(-2)) : ('0' + mm).slice(-2)) + ':' + ('0' + ss).slice(-2);
  }
  function ppProgUpdate() {
    var v = document.getElementById('video'); if (!v) return;
    var dur = v.duration, cur = v.currentTime || 0;
    var ok = isFinite(dur) && dur > 0;
    var pct = ok ? Math.max(0, Math.min(100, cur / dur * 100)) : 0;
    var end = 0;
    if (ok && v.buffered && v.buffered.length) {
      for (var i = 0; i < v.buffered.length; i++) {
        if (v.buffered.start(i) <= cur + 0.5 && v.buffered.end(i) >= cur - 0.5) { end = v.buffered.end(i); break; }
        if (i === 0) end = v.buffered.end(0);
      }
    }
    var bpct = ok ? Math.max(0, Math.min(100, end / dur * 100)) : 0;
    function w(id, val) { var el = document.getElementById(id); if (el) el.style.width = val; }
    w('ppProgPlay', pct + '%'); w('ppProgBuf', bpct + '%');
    w('ppMiniPlay', pct + '%'); w('ppMiniBuf', bpct + '%');
    var th = document.getElementById('ppProgThumb'); if (th) th.style.left = pct + '%';
    var c = document.getElementById('ppCur'), d = document.getElementById('ppDur');
    if (c) c.textContent = ppFmtTime(cur);
    if (d) d.textContent = ok ? ppFmtTime(dur) : '--:--';
    var box = document.getElementById('ppProg'); if (box) box.style.display = ok ? '' : 'none';
  }
  var ppProgDragging = false;
  function ppProgSeekAt(tr, clientX) {
    var v = document.getElementById('video');
    if (!v || !isFinite(v.duration) || v.duration <= 0) return;
    var r = tr.getBoundingClientRect(); if (!r.width) return;
    var ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    try { v.currentTime = ratio * v.duration; } catch (e) {}
    ppProgUpdate();
  }
  function ppProgBind() {
    var tr = document.getElementById('ppProgTrack'); if (!tr || tr.__bound) return;
    tr.__bound = true;
    tr.addEventListener('touchstart', function (e) {
      var v = document.getElementById('video');
      if (!v || !isFinite(v.duration) || v.duration <= 0) return;
      e.preventDefault(); e.stopPropagation();
      ppProgDragging = true; tr.classList.add('scrubbing');
      clearTimeout(ppHudTimer); ppHudTimer = null; ppHudOn = true;
      var h = document.getElementById('ppHud'); if (h) h.classList.add('show');
      ppProgSeekAt(tr, e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : 0);
    }, { passive: false });
    tr.addEventListener('mousedown', function (e) {
      var v = document.getElementById('video');
      if (!v || !isFinite(v.duration) || v.duration <= 0) return;
      e.preventDefault(); e.stopPropagation();
      ppProgDragging = true; tr.classList.add('scrubbing');
      clearTimeout(ppHudTimer); ppHudTimer = null; ppHudOn = true;
      var h = document.getElementById('ppHud'); if (h) h.classList.add('show');
      ppProgSeekAt(tr, e.clientX);
    });
  }
  document.addEventListener('touchmove', function (e) {
    if (!ppProgDragging) return;
    var tr = document.getElementById('ppProgTrack'); if (!tr) return;
    e.preventDefault(); e.stopPropagation();
    if (e.changedTouches && e.changedTouches[0]) ppProgSeekAt(tr, e.changedTouches[0].clientX);
  }, { passive: false });
  document.addEventListener('mousemove', function (e) {
    if (!ppProgDragging) return;
    var tr = document.getElementById('ppProgTrack'); if (tr) ppProgSeekAt(tr, e.clientX);
  });
  function ppProgEndDrag() {
    if (!ppProgDragging) return;
    ppProgDragging = false;
    var tr = document.getElementById('ppProgTrack'); if (tr) tr.classList.remove('scrubbing');
    ppShowHud(true);
  }
  document.addEventListener('touchend', ppProgEndDrag);
  document.addEventListener('touchcancel', ppProgEndDrag);
  document.addEventListener('mouseup', ppProgEndDrag);
  function ppRefresh() {
    var p = S.player; if (!AND_LITE || !p) return;
    var line = currentLine(), ep = currentEp();
    var eps = (line && line.epList) || [];
    var src = document.getElementById('ppSrc'), res = document.getElementById('ppRes'), epb = document.getElementById('ppEp'), fs = document.getElementById('ppFs');
    if (src) src.textContent = '线路：' + ((line && (line.playerName || ('线路' + (p.lineIdx + 1)))) || '—');
    if (res) {
      var showRes = !!(p.resList && p.resList.length > 1);
      res.style.display = showRes ? '' : 'none';
      var rr = p.resList && p.resList[p.resIdx];
      var rn = p.resName || (rr && (rr.showName || (rr.vodResolution ? rr.vodResolution + 'P' : ''))) || '';
      res.textContent = '清晰度：' + (rn || '自动');
    }
    if (epb) {
      epb.style.display = eps.length > 1 ? '' : 'none';
      epb.textContent = (ep && (ep.epName || ('第' + (p.epIdx + 1) + '集'))) || '选集';
    }
    var el = document.getElementById('phonePlayer');
    if (fs && el) {
      if (ppIsFlexible()) fs.innerHTML = ppFsIcon(false) + '<span>全屏</span>';
      else { var land = el.classList.contains('land'); fs.innerHTML = ppFsIcon(land) + '<span>' + (land ? '竖屏' : '全屏') + '</span>'; }
    }
    var sub = document.getElementById('playerSub'); if (sub) sub.textContent = [ep && ep.epName, p.resName].filter(Boolean).join(' · ');
    if (ppSheetOpen) ppRenderSheet();
  }
  function ppRenderSheet() {
    var box = document.getElementById('ppSheetBody'); if (!box) return;
    var p = S.player; if (!p) return;
    var line = currentLine(), eps = (line && line.epList) || [];
    var h = '<div class="pp-sec"><h4>视频源（线路）</h4><div class="chips">' +
      p.lines.map(function (l, i) {
        return '<button class="chip' + (i === p.lineIdx ? ' on' : '') + '" data-act="pline" data-i="' + i + '">' + esc(l.playerName || ('线路' + (i + 1))) + '</button>';
      }).join('') + '</div></div>';
    if (p.resList && p.resList.length > 1) {
      h += '<div class="pp-sec"><h4>清晰度</h4><div class="chips">' + p.resList.map(function (r, i) {
        return '<button class="chip' + (i === p.resIdx ? ' on' : '') + '" data-act="pres" data-i="' + i + '">' + esc(r.showName || (r.vodResolution ? r.vodResolution + 'P' : '清晰度' + (i + 1))) + '</button>';
      }).join('') + '</div></div>';
    }
    if (eps.length > 1) {
      h += '<div class="pp-sec"><h4>选集（共 ' + eps.length + ' 集）</h4><div class="chips pp-eps">' + eps.map(function (e, i) {
        return '<button class="chip' + (i === p.epIdx ? ' on' : '') + '" data-act="pep" data-i="' + i + '">' + esc(e.epName || ('第' + (i + 1) + '集')) + '</button>';
      }).join('') + '</div></div>';
    }
    box.innerHTML = h;
  }
  function ppOpenSheet() {
    if (!S.player) return;
    var wrap = document.getElementById('ppSheetWrap'); if (!wrap) return;
    ppSheetOpen = true;
    ppRenderSheet();
    wrap.classList.remove('hidden');
    ppShowHud(false);
  }
  function ppCloseSheet() {
    ppSheetOpen = false;
    var wrap = document.getElementById('ppSheetWrap'); if (wrap) wrap.classList.add('hidden');
  }
  function ppShowHud(autoHide) {
    var h = document.getElementById('ppHud'); if (!h) return;
    ppHudOn = true;
    h.classList.add('show');
    clearTimeout(ppHudTimer); ppHudTimer = null;
    if (autoHide !== false) ppHudTimer = setTimeout(ppHideHud, 3500);
  }
  function ppHideHud() {
    clearTimeout(ppHudTimer); ppHudTimer = null;
    ppHudOn = false;
    var h = document.getElementById('ppHud'); if (h) h.classList.remove('show');
  }
  function ppToggleHud() {
    if (ppSheetOpen) return;
    if (ppHudOn) { ppHideHud(); }
    else { ppShowHud(true); ppSyncPlayIcon(); }
  }
  function ppAfterPick() {
    if (!AND_LITE || !ppSheetOpen) return;
    ppCloseSheet(); ppShowHud(true); ppRefresh(); ppSyncPlayIcon();
  }
  // 原生壳桥：Android 为 window.AndroidBridge，iOS 为 window.mujianIOS（都提供 setOrientation / setFullscreen）
  function nativeBridge() { try { return window.mujianIOS || window.AndroidBridge || null; } catch (e) { return null; } }
  // iPad：窗口可自由缩放 / 分屏，不强制旋转窗口；「全屏」交给系统视频全屏播放器，控制层保持当前窗口布局
  function ppIsPad() { var nb = nativeBridge(); return Api.platform === 'ios' && !!(nb && nb.idiom === 'pad'); }
  // 可折叠设备（iPhone Duo，html.duo）：与 iPad 一样跟随窗口尺寸布局——不强制旋转 / 不隐藏系统状态栏，
  // 「全屏」交给系统视频全屏播放器（webkitEnterFullscreen）；半折时由 CSS 变量避让折叠带
  function ppIsFlexible() { return ppIsPad() || document.documentElement.classList.contains('duo'); }
  function ppIsLandscape() { return window.innerWidth > window.innerHeight; }
  function ppApplyLayout(force) {
    var el = document.getElementById('phonePlayer'); if (!el) return;
    if (ppIsFlexible()) { if (el.classList.contains('land')) el.classList.remove('land'); return; }   // iPad / 折叠屏：窗口尺寸由系统决定，不切换横竖屏状态、不隐藏状态栏
    var land = ppIsLandscape();
    if (ppPending) {
      if (land === (ppPending === 'landscape')) { ppPending = null; clearTimeout(ppPendingTimer); }
      else return;
    }
    var was = el.classList.contains('land');
    el.classList.toggle('land', land);
    if (force || ppFsState !== land) {
      ppFsState = land;
      try { var nbFs = nativeBridge(); if (nbFs && nbFs.setFullscreen) nbFs.setFullscreen(land); } catch (e) {}
    }
    var fs = document.getElementById('ppFs');
    if (fs) fs.innerHTML = ppFsIcon(land) + '<span>' + (land ? '竖屏' : '全屏') + '</span>';
    if (was !== land) { ppHideHud(); if (ppSheetOpen) ppCloseSheet(); }
  }
  function ppToggleFullscreen() {
    var el = document.getElementById('phonePlayer'); if (!el) return;
    if (ppIsFlexible()) {
      // iPad / 折叠屏：交给系统视频全屏播放器（AVPlayerViewController 全屏，自带播放控制，退出后回到当前窗口继续播放）
      var vpad = document.getElementById('video');
      if (vpad && vpad.webkitEnterFullscreen) { try { vpad.webkitEnterFullscreen(); } catch (e) {} }
      return;
    }
    var land = ppIsLandscape() || el.classList.contains('land');
    var goingLand = !land;
    el.classList.toggle('land', goingLand);
    ppFsState = goingLand;
    ppPending = goingLand ? 'landscape' : 'portrait';
    clearTimeout(ppPendingTimer);
    ppPendingTimer = setTimeout(function () { ppPending = null; }, 2500);
    if (ppSheetOpen) ppCloseSheet();
    try {
      var nbTog = nativeBridge();
      if (nbTog) {
        if (nbTog.setFullscreen) nbTog.setFullscreen(goingLand);
        if (nbTog.setOrientation) nbTog.setOrientation(goingLand ? 'landscape' : 'portrait');
      }
    } catch (e) {}
    var fs = document.getElementById('ppFs');
    if (fs) fs.innerHTML = ppFsIcon(goingLand) + '<span>' + (goingLand ? '竖屏' : '全屏') + '</span>';
    ppShowHud(true);
  }
  function ppAfterRender() {
    clearTimeout(ppHudTimer); ppHudTimer = null; ppHudOn = false; ppSheetOpen = false; ppFsState = null; ppPending = null;
    // 播放期间交给传感器：转成横屏自动进全屏（不依赖系统自动旋转开关）；iPad / 折叠屏不请求旋转
    try { var nbSens = nativeBridge(); if (nbSens && nbSens.setOrientation && !ppIsFlexible()) nbSens.setOrientation('sensor'); } catch (e) {}
    var v = document.getElementById('video');
    if (v) {
      v.addEventListener('play', ppSyncPlayIcon);
      v.addEventListener('pause', ppSyncPlayIcon);
      v.addEventListener('playing', ppSyncPlayIcon);
      v.addEventListener('ended', ppSyncPlayIcon);
      var progEvents = ['timeupdate', 'loadedmetadata', 'durationchange', 'progress', 'seeked', 'play', 'pause', 'ended'];
      for (var pi = 0; pi < progEvents.length; pi++) v.addEventListener(progEvents[pi], ppProgUpdate);
      // iPad 系统视频全屏（video.webkitEnterFullscreen）：进入即记「退出后继续播放」；全屏期间用户自己按了暂停则不续播。
      // 时序（模拟器实测）：退出时 webkitendfullscreen 先到（此刻仍在播），约 0.4s 后系统才补发 pause 把页面内视频停住，
      // 所以不能只在 endfullscreen 里续播——改为记下「退出后想续播」，等系统那次 pause 到来时再恢复播放。
      function ppResumeSoon(p0, vv) {
        if (p0._fsTimer) return;
        p0._fsTimer = setTimeout(function () {
          p0._fsTimer = null;
          var p1 = S.player; if (!p1 || p1 !== p0) return;
          if (!p1._fsWantResume || p1._fsUserPaused || vv.ended || vv.webkitDisplayingFullscreen) { ppSyncPlayIcon(); return; }
          // 此刻还没被系统停住（仍在播）就什么都不做，保留待办等系统那次 pause 到来时再恢复
          if (vv.paused) {
            try { var pr = vv.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
            p1._fsWantResume = false;
          }
          ppSyncPlayIcon();
        }, 80);
      }
      v.addEventListener('webkitbeginfullscreen', function () { var p0 = S.player; if (p0) { p0._fsResume = true; p0._fsUserPaused = false; p0._fsPausedAt = 0; p0._fsWantResume = false; } });
      v.addEventListener('pause', function () {
        var p0 = S.player; if (!p0) return;
        if (v.webkitDisplayingFullscreen && !v.ended) { p0._fsUserPaused = true; p0._fsPausedAt = Date.now(); return; }
        if (p0._fsWantResume && !p0._fsUserPaused && !v.ended && Date.now() - p0._fsExitAt < 3000) ppResumeSoon(p0, v);
      });
      v.addEventListener('play', function () { var p0 = S.player; if (p0 && v.webkitDisplayingFullscreen) p0._fsUserPaused = false; });
      v.addEventListener('webkitendfullscreen', function () {
        var p0 = S.player;
        if (!p0 || !p0._fsResume) { ppSyncPlayIcon(); return; }
        if (p0._fsPausedAt && Date.now() - p0._fsPausedAt < 350) p0._fsUserPaused = false;  // 退出瞬间系统补发的 pause，不算用户暂停
        p0._fsExitAt = Date.now();
        p0._fsWantResume = !p0._fsUserPaused && !v.ended;
        ppSyncPlayIcon();
        ppResumeSoon(p0, v);   // 兜底：若系统未补发 pause（页面内视频已暂停），也照样续播
      });
    }
    ppRefresh();
    ppApplyLayout(true);
    ppSyncPlayIcon();
    ppProgBind();
    ppProgUpdate();
  }
  function ppTeardown() {
    clearTimeout(ppHudTimer); ppHudTimer = null; ppHudOn = false; ppSheetOpen = false; ppFsState = null; ppPending = null;
    clearTimeout(ppPendingTimer);
    try {
      var nbEnd = nativeBridge();
      if (nbEnd) {
        if (nbEnd.setFullscreen) nbEnd.setFullscreen(false);
        // 退出播放：锁回竖屏，列表界面不再随陀螺仪转动
        if (nbEnd.setOrientation) nbEnd.setOrientation('portrait');
      }
    } catch (e) {}
  }

  // ---------- 电视版点播播放器（html.tv）：主画面最大化 + 确定键呼出控制层 ----------
  // 进入播放即整屏只留视频（HUD 默认隐藏）；按确定键呼出控制层：上方片名、正中暂停/播放、下方「数据源 / 清晰度 / 选集」。
  // 焦点在主画面（#tpStage）时确定键呼出控制层；控制层内从暂停键再按「上」回到主画面；播放中 5 秒无操作自动隐藏并归位焦点；
  // 底部选项按确定键弹出选择面板（面板内方向 / 确定走 tv.js 通用焦点导航，选完 / 返回回到原选项）。
  var tpState = { hud: false, sheet: '', focus: 'stage', lastPill: 'line', errFocus: false };
  var tpHudTimer = null, tpOsdTimer = null;
  function tpIsPaused() {
    var v = document.getElementById('video');
    return !v || v.paused || v.ended;
  }
  function tpSyncPlayIcon() {
    var b = document.getElementById('tpPlay'); if (!b) return;
    var st = tpIsPaused() ? 'play' : 'pause';
    if (b.dataset.st === st) return;
    b.dataset.st = st;
    b.innerHTML = ppSvg(st);
  }
  function tpHudButtons(on) {
    var hud = document.getElementById('tpHud'); if (!hud) return;
    var bs = hud.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) bs[i].disabled = !on;
  }
  function tpShowOsd(text) {
    var el = document.getElementById('tpOsd'); if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(tpOsdTimer);
    tpOsdTimer = setTimeout(function () { var x = document.getElementById('tpOsd'); if (x) x.classList.remove('show'); }, 1400);
  }
  function tpHudPillSel(kind) { return kind === 'line' ? '#tpOptLine' : (kind === 'res' ? '#tpOptRes' : '#tpOptEp'); }
  function tpSheetTitle(kind) {
    var p = S.player, line = currentLine();
    if (kind === 'line') return '数据源（共 ' + (((p && p.lines) || []).length) + ' 个）';
    if (kind === 'res') return '清晰度';
    return '选集（共 ' + (((line && line.epList) || []).length) + ' 集）';
  }
  function tpRenderSheet(kind) {
    var p = S.player; if (!p) return;
    var box = document.getElementById('tpSheetChips'); if (!box) return;
    var ttl = document.getElementById('tpSheetTitle'); if (ttl) ttl.textContent = tpSheetTitle(kind);
    var h = '';
    if (kind === 'line') {
      h = (p.lines || []).map(function (l, i) {
        return '<button class="tvp-chip' + (i === p.lineIdx ? ' on' : '') + '" data-act="pline" data-i="' + i + '">' + esc(l.playerName || ('线路' + (i + 1))) + '</button>';
      }).join('');
    } else if (kind === 'res') {
      if (p.resList && p.resList.length) {
        h = p.resList.map(function (r, i) {
          return '<button class="tvp-chip' + (i === p.resIdx ? ' on' : '') + '" data-act="pres" data-i="' + i + '">' + esc(r.showName || (r.vodResolution ? r.vodResolution + 'P' : ('清晰度' + (i + 1)))) + '</button>';
        }).join('');
      } else h = '<div class="tvp-empty">正在获取清晰度…</div>';
    } else {
      var line = currentLine(), eps = (line && line.epList) || [];
      h = eps.length ? eps.map(function (e, i) {
        return '<button class="tvp-chip tvp-ep' + (i === p.epIdx ? ' on' : '') + '" data-act="pep" data-i="' + i + '">' + esc(e.epName || ('第' + (i + 1) + '集')) + '</button>';
      }).join('') : '<div class="tvp-empty">该线路暂无可选剧集</div>';
    }
    box.innerHTML = h;
  }
  function tpProgUpdate() {
    var v = document.getElementById('video'); if (!v) return;
    var dur = v.duration, cur = v.currentTime || 0;
    var ok = isFinite(dur) && dur > 0;
    var pct = ok ? Math.max(0, Math.min(100, cur / dur * 100)) : 0;
    var end = 0;
    if (ok && v.buffered && v.buffered.length) {
      for (var i = 0; i < v.buffered.length; i++) {
        if (v.buffered.start(i) <= cur + 0.5 && v.buffered.end(i) >= cur - 0.5) { end = v.buffered.end(i); break; }
        if (i === 0) end = v.buffered.end(0);
      }
    }
    var bpct = ok ? Math.max(0, Math.min(100, end / dur * 100)) : 0;
    function w(id, val) { var el = document.getElementById(id); if (el) el.style.width = val; }
    w('tpProgPlay', pct + '%'); w('tpProgBuf', bpct + '%');
    w('tpMiniPlay', pct + '%'); w('tpMiniBuf', bpct + '%');
    var th = document.getElementById('tpProgThumb'); if (th) th.style.left = pct + '%';
    var c = document.getElementById('tpCur'), d = document.getElementById('tpDur');
    if (c) c.textContent = ppFmtTime(cur);
    if (d) d.textContent = ok ? ppFmtTime(dur) : '--:--';
    var box = document.getElementById('tpProg'); if (box) box.style.display = ok ? '' : 'none';
  }
  function tpRefreshHud() {
    var p = S.player;
    if (!IS_TV || !p || !document.getElementById('tvPlayer')) return;
    var line = currentLine(), ep = currentEp();
    var title = document.getElementById('tpTitle'); if (title) title.textContent = p.vod.vodName || '';
    var sub = document.getElementById('tpSub');
    if (sub) sub.textContent = [ep && ep.epName, p.resName].filter(Boolean).join(' · ');
    var lv = document.getElementById('tpOptLineV');
    if (lv) lv.textContent = (line && (line.playerName || ('线路' + (p.lineIdx + 1)))) || '—';
    var rv = document.getElementById('tpOptResV');
    if (rv) {
      var rr = p.resList && p.resList[p.resIdx];
      rv.textContent = p.resName || (rr && (rr.showName || (rr.vodResolution ? rr.vodResolution + 'P' : ''))) || '自动';
    }
    var ev = document.getElementById('tpOptEpV');
    if (ev) ev.textContent = (ep && (ep.epName || ('第' + (p.epIdx + 1) + '集'))) || '—';
    tpSyncPlayIcon();
    if (tpState.sheet) tpRenderSheet(tpState.sheet);
    tpProgUpdate();
  }
  function tpSetFocus(kind) {
    tpState.focus = kind;
    if (kind === 'line' || kind === 'res' || kind === 'ep') tpState.lastPill = kind;
    var sel = kind === 'stage' ? '#tpStage' : (kind === 'play' ? '#tpPlay' : (kind === 'prog' ? '#tpProg' : tpHudPillSel(kind)));
    try { if (window.__mujianFocus) window.__mujianFocus(sel); } catch (e) {}
  }
  function tpHideHud() {
    clearTimeout(tpHudTimer); tpHudTimer = null;
    var hud = document.getElementById('tpHud'); if (!hud) return;
    tpState.hud = false;
    hud.classList.remove('show');
    hud.setAttribute('aria-hidden', 'true');
    tpHudButtons(false);
    if (!tpState.sheet && tpState.focus !== 'stage') tpSetFocus('stage');
  }
  function tpShowHud(auto) {
    var hud = document.getElementById('tpHud'); if (!hud) return;
    tpState.hud = true;
    hud.classList.add('show');
    hud.removeAttribute('aria-hidden');
    tpHudButtons(true);
    tpRefreshHud();
    clearTimeout(tpHudTimer); tpHudTimer = null;
    if (auto !== false && !tpIsPaused()) tpHudTimer = setTimeout(tpHideHud, 5000);
  }
  function tpTouchHud() {
    clearTimeout(tpHudTimer); tpHudTimer = null;
    if (tpState.hud && !tpState.sheet && !tpIsPaused()) tpHudTimer = setTimeout(tpHideHud, 5000);
  }
  function tpTogglePlay() {
    var v = document.getElementById('video'); if (!v) return;
    if (v.paused || v.ended) {
      try { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
    } else { try { v.pause(); } catch (e) {} }
    tpSyncPlayIcon();
    tpShowOsd(tpIsPaused() ? '已暂停' : '继续播放');
    tpTouchHud();
  }
  function tpSeek(d) {
    var v = document.getElementById('video'); if (!v) return;
    try {
      var t = (v.currentTime || 0) + d;
      if (isFinite(v.duration) && v.duration > 0) t = Math.min(v.duration - 0.5, t);
      v.currentTime = Math.max(0, t);
      tpShowOsd((d > 0 ? '快进 ' : '快退 ') + Math.abs(d) + ' 秒');
    } catch (e) {}
  }
  function tpOpenSheet(kind) {
    var p = S.player; if (!p || !tpState.hud || p.error) return;
    tpState.sheet = kind;
    tpRenderSheet(kind);
    var w = document.getElementById('tpSheetWrap'); if (!w) return;
    w.classList.remove('hidden');
    var root = document.getElementById('tvPlayer'); if (root) root.classList.add('sheet-open');
    clearTimeout(tpHudTimer); tpHudTimer = null;
    var on = w.querySelector('.tvp-chip.on') || w.querySelector('.tvp-chip') || w.querySelector('.tvp-sheet-close');
    try { if (on && window.__mujianFocusEl) window.__mujianFocusEl(on); } catch (e) {}
  }
  function tpCloseSheetDom() {
    tpState.sheet = '';
    var w = document.getElementById('tpSheetWrap'); if (w) w.classList.add('hidden');
    var root = document.getElementById('tvPlayer'); if (root) root.classList.remove('sheet-open');
  }
  // 面板选完 / 返回：收起面板，控制层保留，焦点回到打开面板的那个底部选项
  function tpAfterPick() {
    if (!IS_TV || !tpState.sheet) return;
    var kind = tpState.sheet;
    tpCloseSheetDom();
    tpShowHud(true);
    tpSetFocus(kind);
  }
  function tpPillOrder() { return ['line', 'res', 'ep']; }
  function tpHudKey(act) {
    var p = S.player;
    if (!IS_TV || !p || !document.getElementById('tvPlayer')) return false;
    if (p.error) return false;           // 错误态：焦点交给通用导航（重试 / 返回详情）
    if (tpState.sheet) return false;     // 选择面板打开：方向 / 确定走通用焦点导航，返回走 tpPlayerBack
    if (act === 'playpause') { tpTogglePlay(); return true; }
    if (act === 'play') { if (tpIsPaused()) tpTogglePlay(); return true; }
    if (act === 'pause') { if (!tpIsPaused()) tpTogglePlay(); return true; }
    if (act === 'cancel') return tpPlayerBack();
    if (act === 'ok') {
      if (!tpState.hud || tpState.focus === 'stage') { tpShowHud(true); tpSetFocus('play'); }
      else if (tpState.focus === 'play') { tpTogglePlay(); }
      else if (tpState.focus === 'prog') {
        var cv = document.getElementById('tpCur'), dv = document.getElementById('tpDur');
        tpShowOsd('当前 ' + ((cv && cv.textContent) || '00:00') + ' / ' + ((dv && dv.textContent) || '--:--'));
        tpTouchHud();
      }
      else { tpOpenSheet(tpState.focus); }
      return true;
    }
    if (act === 'up') {
      if (!tpState.hud || tpState.focus === 'stage') { tpShowHud(true); tpSetFocus('play'); }
      else if (tpState.focus === 'play') { tpHideHud(); }                 // 暂停键再往上：回到主画面
      else if (tpState.focus === 'prog') { tpSetFocus('play'); tpTouchHud(); }
      else { tpSetFocus('prog'); tpTouchHud(); }
      return true;
    }
    if (act === 'down') {
      if (!tpState.hud || tpState.focus === 'stage') { tpShowHud(true); tpSetFocus('play'); }
      else if (tpState.focus === 'play') { tpSetFocus('prog'); tpTouchHud(); }
      else if (tpState.focus === 'prog') { tpSetFocus(tpState.lastPill || 'line'); tpTouchHud(); }
      return true;
    }
    if (act === 'left' || act === 'right') {
      if (!tpState.hud || tpState.focus === 'stage') { tpSeek(act === 'right' ? 10 : -10); return true; }
      if (tpState.focus === 'prog') { tpSeek(act === 'right' ? 10 : -10); tpTouchHud(); return true; }
      if (tpState.focus === 'play') return true;
      var order = tpPillOrder(), i = order.indexOf(tpState.focus);
      if (i < 0) i = 0;
      i += (act === 'right' ? 1 : -1);
      if (i >= 0 && i < order.length) { tpSetFocus(order[i]); tpTouchHud(); }
      return true;
    }
    return false;
  }
  function tpPlayerBack() {
    if (!IS_TV || !S.player || !document.getElementById('tvPlayer')) return false;
    if (tpState.sheet) { tpAfterPick(); return true; }   // 先关选择面板回到底部选项
    if (tpState.hud) { tpHideHud(); return true; }       // 再收控制层回主画面；主画面下返回才退出播放
    return false;
  }
  function tpAfterRender() {
    clearTimeout(tpHudTimer); tpHudTimer = null;
    clearTimeout(tpOsdTimer); tpOsdTimer = null;
    tpState = { hud: false, sheet: '', focus: 'stage', lastPill: 'line', errFocus: false };
    var hud = document.getElementById('tpHud');
    if (hud) { hud.classList.remove('show'); hud.setAttribute('aria-hidden', 'true'); }
    tpHudButtons(false);
    var v = document.getElementById('video');
    if (v) {
      var sync = function () {
        tpSyncPlayIcon();
        if (!tpState.hud || tpState.sheet) return;
        if (tpIsPaused()) { clearTimeout(tpHudTimer); tpHudTimer = null; }
        else tpTouchHud();
      };
      v.addEventListener('play', sync);
      v.addEventListener('pause', sync);
      v.addEventListener('playing', sync);
      v.addEventListener('ended', sync);
      var progEvents = ['timeupdate', 'loadedmetadata', 'durationchange', 'progress', 'seeked', 'play', 'pause', 'ended'];
      for (var pi = 0; pi < progEvents.length; pi++) v.addEventListener(progEvents[pi], tpProgUpdate);
    }
    tpRefreshHud();
  }
  function tpTeardown() {
    clearTimeout(tpHudTimer); tpHudTimer = null;
    clearTimeout(tpOsdTimer); tpOsdTimer = null;
    tpState = { hud: false, sheet: '', focus: 'stage', lastPill: 'line', errFocus: false };
  }
  window.__mujianTvPlayerKey = tpHudKey;
  window.__mujianTvPlayerBack = tpPlayerBack;

  // ---------- Windows 侧栏版：播放时右侧「边看边找」栏（推荐 / 频道 / 搜索 / 侧栏详情 / 直接换片） ----------
  // 状态独立于 S（不写 S.detail / S.search / S.channel），只在本栏内流转；仅 WIN_SIDE 生效
  var SB = {
    view: 'list',                 // 'list' | 'detail'
    tab: 0,                       // 0 = 推荐；>0 = channelId
    channel: {},                  // cid -> { inited, loading, loadingMore, children, childId, sort, items, nextVal, hasNext, error }
    search: { active: false, field: '', keyword: '', items: [], pageNo: 1, hasNext: false, loading: false, loadingMore: false, error: null },
    detail: { vodId: 0, data: null, loading: false, error: null, lineIdx: 0, epIdx: 0, introOpen: false, cover: '' },
    scroll: {},                   // 'list:<tab>' / 'search:<kw>' / 'detail' -> scrollTop
    reqSeq: {},                   // 每类请求序号，过期响应丢弃
    mainScroll: 0,                // 进入播放前主列表滚动位置
    scrollTok: 0                  // 退出播放后恢复滚动的令牌（切栏目时作废）
  };

  function sbResetAll() {
    SB.view = 'list'; SB.tab = 0; SB.channel = {};
    SB.search = { active: false, field: '', keyword: '', items: [], pageNo: 1, hasNext: false, loading: false, loadingMore: false, error: null };
    SB.detail = { vodId: 0, data: null, loading: false, error: null, lineIdx: 0, epIdx: 0, introOpen: false, cover: '' };
    SB.scroll = {}; SB.reqSeq = {};
  }
  function sbTeardown() { sbResetAll(); }
  function sbCancelScroll() { SB.scrollTok = (SB.scrollTok || 0) + 1; }

  // 进入播放：记主列表滚动位置、收起主详情浮层（清空 S.detail 与 #detailHost 残留遮罩）、右栏回推荐
  function sbEnterPlayback() {
    SB.mainScroll = window.scrollY || 0;
    S.detail.vodId = 0; S.detail.data = null; S.detail.cover = '';
    renderDetailHost();
    sbResetAll();
    document.documentElement.classList.add('side-playing');
  }

  // 换片：构造与 openPlayer 同形的 S.player，左栏重建并解析播放，右栏回列表（保留原 tab / 已加载项 / 滚动位置）
  function sbPlay(v, lineIdx, epIdx) {
    if (!v) return;
    var lines = v.playerList || [];
    var line = lines[lineIdx];
    if (!line || !(line.epList || []).length) { toast('该线路暂无可播剧集'); return; }
    var cov = v.coverImg || SB.detail.cover || null;
    var old = S.player;
    if (old) { recordHistory(old.vod); destroyHls(); }
    S.player = {
      vod: { vodId: v.vodId, vodName: v.vodName, coverImg: cov, score: v.score || null, remark: v.updateRemark || null, flags: [v.year, v.areaName].filter(Boolean).join(' / ') },
      lines: lines, lineIdx: lineIdx, epIdx: epIdx || 0,
      status: '正在解析播放地址…', error: null, refIdx: 0, token: ++playToken
    };
    SB.view = 'list';
    SB.reqSeq.detail = (SB.reqSeq.detail || 0) + 1;
    SB.detail = { vodId: 0, data: null, loading: false, error: null, lineIdx: 0, epIdx: 0, introOpen: false, cover: '' };
    renderPlayerHost();
    resolveAndPlay();
  }

  function sbPlayerHtml(p) {
    var line = currentLine(), ep = currentEp();
    var sub = [ep && ep.epName, p.resName].filter(Boolean).join(' · ');
    return '<div class="sw-root">' +
      '<div class="sw-left">' +
        '<div class="player">' +
          '<div class="player-head"><button class="back" data-act="player-back">‹ 返回</button>' +
            '<div class="pt" id="playerTitle">' + esc(p.vod.vodName) + '<small id="playerSub">' + esc(sub) + '</small></div></div>' +
          '<div class="player-stage" id="playerStage">' +
            '<video id="video" controls playsinline webkit-playsinline preload="auto"></video>' +
            '<div class="player-status" id="playerStatus"></div>' +
          '</div>' +
          '<div class="player-panel" id="playerPanel">' + playerPanelHtml(p) + '</div>' +
        '</div>' +
      '</div>' +
      '<aside class="sw-right" id="sideBrowse"></aside>' +
      '</div>';
  }

  function sbScrollKey() {
    if (SB.view === 'detail') return 'detail';
    if (SB.search.active) return 'search:' + SB.search.keyword;
    return 'list:' + SB.tab;
  }
  // 重绘右栏：先按旧的滚动 key 记下当前位置，换内容后恢复到新 key 记下的位置
  function sbPaint() {
    var el = document.getElementById('sideBrowse');
    if (!el) return;
    var prev = el.__skey;
    if (prev) SB.scroll[prev] = el.scrollTop;
    var key = sbScrollKey();
    el.__skey = key;
    el.innerHTML = sbRender();
    el.scrollTop = SB.scroll[key] || 0;
    sbAfterRender();
  }
  function sbCardHtml(v) { return cardHtml(v, undefined, 'sb-card'); }
  function sbGridHtml(list) {
    return '<div class="sb-grid">' + list.map(function (v) { return sbCardHtml(v); }).join('') + '</div>';
  }
  function sbIntroText(s) {
    return String(s || '').replace(/&nbsp;/g, ' ').replace(/nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').trim();
  }

  function sbRender() {
    if (SB.view === 'detail') return sbDetailHtml();
    var h = sbHeaderHtml();
    if (SB.search.active) return h + sbSearchHtml();
    return h + sbTabsHtml() + sbListHtml();
  }

  function sbHeaderHtml() {
    var q = SB.search.active ? SB.search.keyword : SB.search.field;
    var showClear = !!(SB.search.field || SB.search.active);
    return '<div class="sb-head">' +
      '<div class="sb-head-row"><b class="sb-title">边看边找</b><span class="sb-hint">点影片看详情，播放即换片</span></div>' +
      '<div class="sb-search"><span class="sb-ico">⌕</span>' +
        '<input id="sbSearch" type="search" placeholder="搜影片、演员…" value="' + attr(q) + '" autocomplete="off">' +
        '<button class="sb-clear' + (showClear ? '' : ' hidden') + '" data-act="sb-clear" aria-label="清空搜索">✕</button>' +
      '</div></div>';
  }

  function sbTabsHtml() {
    var h = '<div class="sb-chips sb-tabs">' +
      '<button class="sb-chip' + (SB.tab === 0 ? ' on' : '') + '" data-act="sb-tab" data-id="0">推荐</button>';
    (S.channels || []).forEach(function (c) {
      h += '<button class="sb-chip' + (SB.tab === c.channelId ? ' on' : '') + '" data-act="sb-tab" data-id="' + attr(c.channelId) + '">' + esc(c.channelName) + '</button>';
    });
    return h + '</div>';
  }

  function sbListHtml() {
    if (SB.tab === 0) {
      var hot = (S.hot && S.hot.hotVodList) || [];
      if (!hot.length) {
        return '<div class="sb-body"><div class="sb-state">' + (S.homeLoading ? loadingHtml('正在加载推荐…') : '暂无推荐内容，试试搜索或切换到其他分类') + '</div></div>';
      }
      return '<div class="sb-body"><div class="sb-sec-t">热门推荐</div>' + sbGridHtml(hot) + '</div>';
    }
    var cid = SB.tab;
    var m = SB.channel[cid];
    if (!m || (!m.inited && !m.loading)) sbLoadChannel(cid, true, true);
    m = SB.channel[cid];
    if (!m) return '<div class="sb-body">' + loadingHtml('正在加载…') + '</div>';
    var h = '<div class="sb-body">';
    if ((m.children || []).length) {
      h += '<div class="sb-chips sb-sub">' +
        '<button class="sb-chip sm' + (!m.childId ? ' on' : '') + '" data-act="sb-child" data-id="0">全部</button>' +
        m.children.map(function (c) {
          return '<button class="sb-chip sm' + (m.childId === c.channelId ? ' on' : '') + '" data-act="sb-child" data-id="' + attr(c.channelId) + '">' + esc(c.channelName) + '</button>';
        }).join('') + '</div>';
    }
    h += '<div class="sb-chips sb-sub">' +
      [[1, '最新'], [2, '人气'], [3, '评分'], [4, '热搜']].map(function (x) {
        return '<button class="sb-chip sm' + (m.sort === x[0] ? ' on' : '') + '" data-act="sb-sort" data-id="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div>';
    if (m.loading && !m.items.length) {
      h += loadingHtml('正在加载…');
    } else if (m.error && !m.items.length) {
      h += errorHtml(m.error, 'sb-retry-ch');
    } else if (!m.items.length) {
      h += '<div class="sb-state">这个分类暂时没有内容</div>';
    } else {
      h += sbGridHtml(m.items);
      if (m.loadingMore) h += loadingHtml('加载更多…');
      else if (m.error) h += '<div class="sb-more"><button class="sb-link" data-act="sb-more">加载失败，点击重试</button></div>';
      else if (m.hasNext) h += '<div class="sb-more"><button class="btn small" data-act="sb-more">加载更多</button></div>';
      else h += '<div class="sb-end">已经到底啦</div>';
    }
    return h + '</div>';
  }

  function sbSearchHtml() {
    var s = SB.search;
    var h = '<div class="sb-body"><div class="sb-sec-t"><span class="sb-kw">“' + esc(s.keyword) + '”的结果</span>' + (s.items.length ? '<span class="sb-cnt">' + s.items.length + ' 部</span>' : '') + '</div>';
    if (s.loading && !s.items.length) {
      h += loadingHtml('正在搜索…');
    } else if (s.error && !s.items.length) {
      h += errorHtml(s.error, 'sb-retry-search');
    } else if (!s.items.length) {
      h += '<div class="sb-state">没有找到相关影片，换个关键词试试</div>';
    } else {
      h += sbGridHtml(s.items);
      if (s.loadingMore) h += loadingHtml('加载更多…');
      else if (s.error) h += '<div class="sb-more"><button class="sb-link" data-act="sb-search-more">加载失败，点击重试</button></div>';
      else if (s.hasNext) h += '<div class="sb-more"><button class="btn small" data-act="sb-search-more">加载更多</button></div>';
      else h += '<div class="sb-end">已经到底啦</div>';
    }
    return h + '</div>';
  }

  function sbDetailHtml() {
    var d = SB.detail;
    var h = '<div class="sb-detail-head"><button class="sb-back" data-act="sb-back">‹ 返回列表</button><span class="sb-hint">换片</span></div>';
    if (d.loading || (!d.data && !d.error)) {
      return h + '<div class="sb-detail">' + loadingHtml('正在加载影片信息…') + '</div>';
    }
    if (d.error || !d.data) {
      return h + '<div class="sb-detail">' + errorHtml(d.error || '加载失败', 'sb-detail-retry') +
        '<div style="text-align:center"><button class="btn small" data-act="sb-back">返回列表</button></div></div>';
    }
    var v = d.data;
    var lines = v.playerList || [];
    if (d.lineIdx >= lines.length) d.lineIdx = 0;
    var line = lines[d.lineIdx];
    var eps = (line && line.epList) || [];
    if (d.epIdx >= eps.length) d.epIdx = 0;
    var cov = v.coverImg || d.cover || '';
    var fav = isFav(v.vodId);
    var intro = sbIntroText(v.intro);
    h += '<div class="sb-detail">';
    h += '<div class="sb-dtop"><div class="sb-poster">' + (cov ? '<img src="' + attr(cov) + '" alt="" onerror="this.style.display=\'none\'">' : '') + '</div><div class="sb-dinfo">';
    h += '<div class="sb-dname">' + esc(v.vodName || '') + '</div><div class="sb-dmeta">';
    if (v.score) h += '<span class="sb-score">★ ' + esc(v.score) + '</span>';
    if (v.year) h += '<span class="pill mint">' + esc(v.year) + '</span>';
    if (v.areaName) h += '<span class="pill">' + esc(v.areaName) + '</span>';
    h += '</div>';
    if (v.updateRemark) h += '<div class="sb-remark">' + esc(v.updateRemark) + '</div>';
    h += '<button class="btn small sb-fav" data-act="sb-fav">' + (fav ? '♥ 已收藏' : '♡ 收藏') + '</button>';
    h += '</div></div>';
    if (intro) {
      h += '<div class="sb-intro' + (d.introOpen ? '' : ' clamp') + '">' + esc(intro) + '</div>';
      if (intro.length > 80) h += '<button class="sb-link" data-act="sb-intro">' + (d.introOpen ? '收起' : '展开全部') + '</button>';
    }
    h += '<div class="sb-sep"></div>';
    if (!lines.length) {
      h += '<div class="sb-note">暂时没有可用播放源，请稍后再试</div>';
    } else if (line) {
      if (lines.length > 1) {
        h += '<div class="sb-lab">线路</div><div class="sb-chips sb-lines">' + lines.map(function (l, i) {
          var n = l.totalEpCount || ((l.epList || []).length);
          var title = (l.playerName || ('线路' + (i + 1))) + (n > 1 ? ' · ' + n + '集' : '');
          return '<button class="sb-chip sm' + (i === d.lineIdx ? ' on' : '') + '" data-act="sb-line" data-i="' + i + '">' + esc(title) + '</button>';
        }).join('') + '</div>';
      }
      h += '<div class="sb-lab">' + (eps.length > 1 ? '选集 · 共 ' + eps.length + ' 集' : '播放') + '</div>';
      if (eps.length) {
        if (eps.length > 1) {
          h += '<div class="sb-ep-grid">' + eps.map(function (e, i) {
            return '<button class="sb-ep' + (i === d.epIdx ? ' on' : '') + '" data-act="sb-ep" data-i="' + i + '">' + esc(e.epName || ('第' + (i + 1) + '集')) + '</button>';
          }).join('') + '</div>';
        }
        var curEp = eps[d.epIdx] || eps[0];
        var epName = (curEp && curEp.epName) || ('第' + (d.epIdx + 1) + '集');
        h += '<button class="btn primary sb-go" data-act="sb-go">▶ 播放 ' + esc(epName) + '</button>';
        if (eps.length > 1) h += '<div class="sb-note">点击选集或播放按钮，左侧画面立即切换；本片继续在左侧播放。</div>';
      } else {
        h += '<button class="btn primary sb-go" disabled>▶ 播放</button><div class="sb-note">该线路暂无剧集，换一条线路试试</div>';
      }
    }
    return h + '</div>';
  }

  function sbAfterRender() {
    var el = document.getElementById('sideBrowse');
    if (!el) return;
    el.onscroll = sbOnScroll;
    var inp = document.getElementById('sbSearch');
    if (!inp) return;
    inp.onkeydown = function (e) {
      if (e.key === 'Enter') { e.preventDefault(); sbSubmitSearch(inp.value); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); sbEscSearch(); }
    };
    inp.oninput = function () {
      SB.search.field = inp.value;
      var btn = el.querySelector('.sb-clear');
      if (btn) btn.classList.toggle('hidden', !(inp.value || SB.search.active));
      if (SB.search.active && !inp.value.trim()) sbClearSearch();
    };
  }
  function sbEscSearch() {
    var inp = document.getElementById('sbSearch');
    if (SB.search.active || (inp && inp.value)) sbClearSearch();
    else if (inp) inp.blur();
  }
  function sbOnScroll() {
    var el = document.getElementById('sideBrowse');
    if (!el || SB.view !== 'list') return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) sbLoadMoreIfNeeded();
  }
  function sbLoadMoreIfNeeded() {
    if (SB.view !== 'list') return;
    if (SB.search.active) {
      var s = SB.search;
      if (s.hasNext && !s.loading && !s.loadingMore && !s.error) sbFetchSearch(false);
      return;
    }
    if (SB.tab === 0) return;
    var m = SB.channel[SB.tab];
    if (m && m.hasNext && !m.loading && !m.loadingMore && !m.error) sbLoadChannel(SB.tab, false);
  }

  function sbLoadChannel(cid, reset, silent) {
    var m = SB.channel[cid];
    if (!m) { m = SB.channel[cid] = { inited: false, loading: false, loadingMore: false, children: [], childId: 0, sort: 2, items: [], nextVal: '', hasNext: false, error: null }; }
    if (reset) { if (m.loading) return; }
    else if (m.loading || m.loadingMore) return;
    if (reset) { m.inited = true; m.loading = true; m.loadingMore = false; m.items = []; m.nextVal = ''; m.hasNext = false; m.error = null; }
    else { m.loadingMore = true; m.error = null; }
    var key = 'ch' + cid;
    var seq = (SB.reqSeq[key] = (SB.reqSeq[key] || 0) + 1);
    var tasks = [];
    if (reset && !m.children.length) {
      tasks.push(Api.childList(cid).then(function (d) {
        if (seq === SB.reqSeq[key]) m.children = (d && d.childChannelList) || [];
      }).catch(function () {}));
    }
    var conds = [{ filerName: 'channelId', filerValue: String(cid) }];
    if (m.childId) conds.push({ filerName: 'childChannelId', filerValue: String(m.childId) });
    tasks.push(Api.queryNow(conds, m.sort, reset ? '' : m.nextVal, 21).then(function (p) {
      if (seq !== SB.reqSeq[key]) return;
      var items = (p && p.items) || [];
      if (reset) m.items = items; else { dedupeAppend(m.items, items); if (!items.length) m.hasNext = false; }
      m.nextVal = (p && p.nextVal) || '';
      m.hasNext = !!(p && p.hasNext) && !(reset === false && !items.length);
      m.error = null;
    }).catch(function (e) {
      if (seq !== SB.reqSeq[key]) return;
      var msg = (e && e.message) || '加载失败';
      // 服务端对空结果用 result:false +「没有找到相关内容」表示，按空列表处理而非报错
      if (msg.indexOf('没有找到') >= 0) { m.error = null; m.hasNext = false; return; }
      m.error = msg;
    }));
    if (reset && !silent) sbPaint();
    Promise.all(tasks).then(function () {
      if (seq !== SB.reqSeq[key]) return;
      m.loading = false; m.loadingMore = false;
      if (SB.view === 'list' && !SB.search.active && SB.tab === cid) sbPaint();
    });
  }

  function sbResetSearch() {
    SB.reqSeq.search = (SB.reqSeq.search || 0) + 1;
    SB.search = { active: false, field: '', keyword: '', items: [], pageNo: 1, hasNext: false, loading: false, loadingMore: false, error: null };
  }
  function sbClearSearch() {
    sbResetSearch();
    SB.tab = 0;
    sbPaint();
  }
  function sbSubmitSearch(raw) {
    var kw = String(raw || '').trim();
    if (!kw) { sbClearSearch(); return; }
    var s = SB.search;
    s.active = true; s.field = kw; s.keyword = kw;
    addSearchHistory(kw);
    sbFetchSearch(true);
  }
  function sbFetchSearch(reset) {
    var s = SB.search;
    if (reset) { s.loading = true; s.loadingMore = false; s.error = null; s.items = []; s.pageNo = 1; s.hasNext = false; }
    else {
      if (s.loading || s.loadingMore || !s.hasNext) return;
      s.loadingMore = true; s.error = null;
    }
    var seq = (SB.reqSeq.search = (SB.reqSeq.search || 0) + 1);
    var kw = s.keyword;
    if (SB.view === 'list' && s.active) sbPaint();
    Api.search(kw, s.pageNo, 21).then(function (p) {
      if (seq !== SB.reqSeq.search) return;
      var items = (p && p.items) || [];
      if (reset) s.items = items; else { dedupeAppend(s.items, items); if (!items.length) s.hasNext = false; }
      s.hasNext = !!(p && p.hasNext) && !(!reset && !items.length);
      s.pageNo += 1;
      s.error = null;
    }).catch(function (e) {
      if (seq !== SB.reqSeq.search) return;
      var msg = (e && e.message) || '加载失败';
      // 服务端对空结果用 result:false +「没有找到相关内容」表示，按空结果处理（显示「没有找到相关影片」）
      if (msg.indexOf('没有找到') >= 0) { s.items = []; s.hasNext = false; s.error = null; return; }
      s.error = msg;
    }).then(function () {
      if (seq !== SB.reqSeq.search) return;
      s.loading = false; s.loadingMore = false;
      if (SB.view === 'list' && SB.search.active) sbPaint();
    });
  }

  function sbOpenDetail(vodId, coverUrl) {
    var d = SB.detail;
    var same = SB.view === 'detail' && d.vodId === vodId;
    var keepCov = (d.vodId === vodId && d.cover) ? d.cover : '';
    SB.view = 'detail';
    SB.detail = { vodId: vodId, data: null, loading: true, error: null, lineIdx: 0, epIdx: 0, introOpen: false, cover: coverUrl || keepCov };
    if (!same) SB.scroll.detail = 0;
    var seq = (SB.reqSeq.detail = (SB.reqSeq.detail || 0) + 1);
    sbPaint();
    Api.vodDetail(vodId).then(function (data) {
      if (seq !== SB.reqSeq.detail || SB.view !== 'detail' || SB.detail.vodId !== vodId) return;
      SB.detail.data = data; SB.detail.loading = false;
      if (data && data.coverImg) SB.detail.cover = data.coverImg;
      sbPaint();
    }).catch(function (e) {
      if (seq !== SB.reqSeq.detail || SB.view !== 'detail' || SB.detail.vodId !== vodId) return;
      SB.detail.loading = false; SB.detail.error = e.message || '加载失败';
      sbPaint();
    });
  }
  function sbBackList() {
    SB.reqSeq.detail = (SB.reqSeq.detail || 0) + 1;
    SB.view = 'list';
    SB.detail = { vodId: 0, data: null, loading: false, error: null, lineIdx: 0, epIdx: 0, introOpen: false, cover: '' };
    sbPaint();
  }

  // 电视版点播播放器 DOM：整屏主画面（视频 + 封面缓冲底图 + 状态）+ 控制层（片名 / 暂停键 / 底部选项）+ 选择面板
  function tvPlayerHtml(p) {
    var line = currentLine(), ep = currentEp();
    var sub = [ep && ep.epName, p.resName].filter(Boolean).join(' · ');
    var cov = cover(p.vod) || (S.detail && S.detail.cover) || '';
    return '<div class="tvp" id="tvPlayer">' +
      '<div class="tvp-stage" id="tpStage" data-act="tp-stage" tabindex="-1">' +
        '<video id="video" playsinline webkit-playsinline preload="auto"></video>' +
        '<div class="tvp-bg" aria-hidden="true">' + (cov ? '<img src="' + attr(cov) + '" alt="" onerror="this.style.display=\'none\'">' : '') + '</div>' +
        '<div class="tvp-status player-status" id="playerStatus"></div>' +
      '</div>' +
      '<div class="tvp-mini-prog" aria-hidden="true"><i id="tpMiniBuf"></i><i id="tpMiniPlay"></i></div>' +
      '<div class="tvp-hud" id="tpHud" aria-hidden="true">' +
        '<div class="tvp-top"><div class="tvp-title" id="tpTitle">' + esc(p.vod.vodName || '') + '</div><div class="tvp-sub" id="tpSub">' + esc(sub) + '</div></div>' +
        '<button class="tvp-play" id="tpPlay" data-act="tp-toggle" aria-label="播放或暂停">' + ppSvg('pause') + '</button>' +
        '<button class="tvp-prog" id="tpProg" data-act="tp-prog" aria-label="播放进度">' +
          '<span class="tvp-time" id="tpCur">00:00</span>' +
          '<span class="tvp-prog-track"><i class="tvp-prog-buf" id="tpProgBuf"></i><i class="tvp-prog-play" id="tpProgPlay"></i><i class="tvp-prog-thumb" id="tpProgThumb"></i></span>' +
          '<span class="tvp-time" id="tpDur">--:--</span>' +
        '</button>' +
        '<div class="tvp-bottom">' +
          '<button class="tvp-opt" id="tpOptLine" data-act="tp-open" data-p="line"><span class="k">数据源</span><b id="tpOptLineV">—</b></button>' +
          '<button class="tvp-opt" id="tpOptRes" data-act="tp-open" data-p="res"><span class="k">清晰度</span><b id="tpOptResV">—</b></button>' +
          '<button class="tvp-opt" id="tpOptEp" data-act="tp-open" data-p="ep"><span class="k">选集</span><b id="tpOptEpV">—</b></button>' +
        '</div>' +
      '</div>' +
      '<div class="tvp-osd" id="tpOsd" aria-hidden="true"></div>' +
      '<div class="tvp-sheet-wrap hidden" id="tpSheetWrap">' +
        '<div class="tvp-sheet-mask" data-act="tp-sheet-mask"></div>' +
        '<div class="tvp-sheet-panel">' +
          '<div class="tvp-sheet-head"><b id="tpSheetTitle">数据源</b><button class="tvp-sheet-close tv-nofocus" data-act="tp-sheet-close" aria-label="关闭">✕</button></div>' +
          '<div class="tvp-sheet-opts tvp-chips" id="tpSheetChips"></div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function phBgHtml(coverUrl) {
    return '<div class="ph-bg" aria-hidden="true">' + (coverUrl ? '<img src="' + attr(coverUrl) + '" alt="" onerror="this.style.display=\'none\'">' : '') + '</div>';
  }
  function renderPlayerHost() {
    var host = $('#playerHost'); if (!host) return;
    // 电视信号源频道播放占用同一宿主，互不覆盖
    if (window.TvSource && window.TvSource.isPlaying && window.TvSource.isPlaying()) return;
    var p = S.player;
    if (!p) {
      if (AND_LITE && S.detail.vodId && S.detail.loading) {
        host.innerHTML = '<div class="ph-load' + (S.detail.cover ? ' has-cover' : '') + '">' + phBgHtml(S.detail.cover) + '<button class="ph-back" data-act="ph-back" aria-label="返回">' + ppSvg('back') + '</button><span class="spinner"></span><div>正在加载影片…</div></div>';
      } else if (AND_LITE && S.detail.vodId && S.detail.error) {
        host.innerHTML = '<div class="ph-load' + (S.detail.cover ? ' has-cover' : '') + '">' + phBgHtml(S.detail.cover) + '<button class="ph-back" data-act="ph-back" aria-label="返回">' + ppSvg('back') + '</button><div class="ph-err"><div class="big">⚠</div><div class="t">' + esc(S.detail.error) + '</div><div class="ps-actions"><button class="btn small primary" data-act="ph-retry">重试</button><button class="btn small" data-act="ph-back">返回</button></div></div></div>';
      } else {
        host.innerHTML = '';
      }
      return;
    }
    if (AND_LITE) { host.innerHTML = phonePlayerHtml(p); ppAfterRender(); updatePlayerStatus(); return; }
    if (IS_TV) { host.innerHTML = tvPlayerHtml(p); tpAfterRender(); updatePlayerStatus(); return; }
    if (WIN_SIDE) {
      document.documentElement.classList.add('side-playing');
      host.innerHTML = sbPlayerHtml(p);
      updatePlayerStatus();
      sbPaint();
      return;
    }
    var line = currentLine(), ep = currentEp();
    var sub = [ep && ep.epName, p.resName].filter(Boolean).join(' · ');
    var h = '<div class="player">' +
      '<div class="player-head"><button class="back" data-act="player-back">‹ 返回</button>' +
      '<div class="pt" id="playerTitle">' + esc(p.vod.vodName) + '<small id="playerSub">' + esc(sub) + '</small></div></div>' +
      '<div class="player-stage" id="playerStage">' +
      '<video id="video" controls playsinline webkit-playsinline preload="auto"></video>' +
      '<div class="player-status" id="playerStatus"></div>' +
      '</div>' +
      '<div class="player-panel" id="playerPanel">' + playerPanelHtml(p) + '</div>' +
      '</div>';
    host.innerHTML = h;
    updatePlayerStatus();
  }

  function playerPanelHtml(p) {
    var h = '<div class="pline"><span class="lb">线路</span><div class="chips">' +
      p.lines.map(function (l, i) {
        return '<button class="chip' + (i === p.lineIdx ? ' on' : '') + '" data-act="pline" data-i="' + i + '">' + esc(l.playerName || ('线路' + (i + 1))) + '</button>';
      }).join('') + '</div></div>';
    var line = p.lines[p.lineIdx];
    var eps = (line && line.epList) || [];
    if (p.resList && p.resList.length > 1) {
      h += '<div class="pline"><span class="lb">清晰度</span><div class="chips">' +
        p.resList.map(function (r, i) {
          return '<button class="chip' + (i === p.resIdx ? ' on' : '') + '" data-act="pres" data-i="' + i + '">' + esc(r.showName || (r.vodResolution + 'P')) + '</button>';
        }).join('') + '</div></div>';
    }
    if (eps.length) {
      h += '<div class="pline"><span class="lb">选集</span><div class="chips ep-chips">' +
        eps.map(function (e, i) {
          return '<button class="chip' + (i === p.epIdx ? ' on' : '') + '" data-act="pep" data-i="' + i + '">' + esc(e.epName || ('第' + (i + 1) + '集')) + '</button>';
        }).join('') + '</div></div>';
    }
    return h;
  }

  function updatePlayerStatus() {
    var p = S.player; var el = document.getElementById('playerStatus');
    if (!el || !p) return;
    if (AND_LITE) {
      var pp = document.getElementById('phonePlayer');
      if (pp) pp.classList.toggle('is-loading', !!(p.status || p.error));
    }
    if (IS_TV) {
      var tpv = document.getElementById('tvPlayer');
      if (tpv) tpv.classList.toggle('is-loading', !!(p.status || p.error));
      var stg = document.getElementById('tpStage');
      if (stg) stg.setAttribute('aria-hidden', p.error ? 'true' : 'false');
      if (p.error) {
        if (tpState.hud) tpHideHud();
        if (!tpState.errFocus) {
          tpState.errFocus = true;
          setTimeout(function () {
            if (S.player === p && p.error && window.__mujianFocus) { try { window.__mujianFocus('#playerStatus .btn'); } catch (e) {} }
          }, 150);
        }
      } else {
        tpState.errFocus = false;
        // 从错误态恢复（重新解析）：焦点若还停在错误按钮上，收回主画面
        if (!tpState.hud && document.querySelector('#playerStatus .tv-focus') && window.__mujianFocus) {
          try { window.__mujianFocus('#tpStage'); } catch (e) {}
        }
      }
    }
    if (p.error) {
      el.style.display = 'flex';
      el.innerHTML = '<div style="font-size:26px">⚠</div><div>' + esc(p.error) + '</div><div class="ps-actions"><button class="btn small" data-act="pretry">重试</button><button class="btn small" data-act="player-back">' + (AND_LITE ? '返回' : '返回详情') + '</button></div>';
    } else if (p.status) {
      el.style.display = 'flex';
      el.innerHTML = '<span class="spinner"></span><div>' + esc(p.status) + '</div>';
    } else {
      el.style.display = 'none';
      el.innerHTML = '';
    }
  }
  function updatePlayerHead() {
    var p = S.player; if (!p) return;
    var sub = [currentEp() && currentEp().epName, p.resName].filter(Boolean).join(' · ');
    var s = document.getElementById('playerSub'); if (s) s.textContent = sub;
    if (AND_LITE) ppRefresh();
    if (IS_TV) tpRefreshHud();
  }
  function updatePlayerPanel() {
    var p = S.player;
    if (AND_LITE) { updatePlayerHead(); return; }
    if (IS_TV) { updatePlayerHead(); return; }
    var el = document.getElementById('playerPanel');
    if (el && p) el.innerHTML = playerPanelHtml(p);
    updatePlayerHead();
  }

  function switchPlayerLine(i) {
    var p = S.player; if (!p || i === p.lineIdx) return;
    var l = p.lines[i]; if (!l || !(l.epList || []).length) { toast('该线路暂无可播剧集'); return; }
    p.lineIdx = i; p.epIdx = 0; p.resList = null; p._hlsTried = false; p.resName = '';
    var host = $('#playerHost');
    if (host) {
      // 保留 video 元素，避免重建节点导致播放状态丢失
      var stage = document.getElementById('playerStage');
      var oldV = document.getElementById('video');
      if (oldV) { oldV.removeAttribute('src'); oldV.load(); }
    }
    updatePlayerPanel();
    resolveAndPlay();
  }
  function switchPlayerEp(i) {
    var p = S.player; if (!p || i === p.epIdx) return;
    p.epIdx = i; p.resList = null; p._hlsTried = false; p.resName = '';
    var oldV = document.getElementById('video'); if (oldV) { oldV.removeAttribute('src'); oldV.load(); }
    updatePlayerPanel();
    resolveAndPlay();
  }
  function switchPlayerRes(i) {
    var p = S.player; if (!p || !p.resList || i === p.resIdx) return;
    var ep = currentEp(); if (!ep) return;
    p._hlsTried = false;
    p.status = '正在切换清晰度…'; updatePlayerStatus();
    Api.playUrl(ep.epId, p.resList[i].vodResolution).then(function (res) {
      if (!res || !res.playUrl) throw new Error('no');
      return Api.preferH264(res.playUrl);
    }).then(function (u) {
      if (S.player !== p) return;
      p.resIdx = i; p.resName = p.resList[i].showName || '';
      updatePlayerPanel();
      startPlayback(u, p, p.token);
    }).catch(function () {
      if (S.player === p) { p.status = ''; updatePlayerStatus(); }
      toast('该清晰度暂时不可用');
    });
  }

  // ---------- 浮层编排 ----------
  function renderOverlay() {
    if (!document.getElementById('detailHost')) {
      overlay.innerHTML = '<div id="detailHost"></div><div id="playerHost"></div>';
    }
    renderDetailHost();
    renderPlayerHost();
  }
  function renderTopicHost() {
    var host = $('#topicHost');
    if (!host) return;
    var t = S.topic;
    if (!t) { host.innerHTML = ''; return; }
    host.innerHTML = '<div class="sheet-mask" data-act="topic-mask"><div class="sheet" data-stop="1">' +
      '<button class="close" data-act="topic-close">✕</button>' +
      '<h2 style="margin:0 0 6px;font-size:21px;font-weight:800">' + esc(t.topicName || '') + '</h2>' +
      (t.intro ? '<div class="detail-intro" style="margin-bottom:14px">' + esc(t.intro) + '</div>' : '') +
      '<div class="grid">' + (t.vodList || []).map(function (v) { return cardHtml(v); }).join('') + '</div>' +
      '</div></div>';
  }

  // ---------- 路由与渲染 ----------
  var APP_VERSION = '2.2.3';
  try { if (window.mujianElectron && window.mujianElectron.version) APP_VERSION = window.mujianElectron.version; } catch (e) {}
  try { var _tv = /Mujian(?:Phone)?TV\/([0-9.]+)/.exec(navigator.userAgent || ''); if (_tv) APP_VERSION = _tv[1]; } catch (e) {}
  try { var _ios = /MujianIOS\/([0-9.]+)/.exec(navigator.userAgent || ''); if (_ios) APP_VERSION = _ios[1]; } catch (e) {}
  try { var _and = /MujianAndroid\/([0-9.]+)/.exec(navigator.userAgent || ''); if (_and) APP_VERSION = _and[1]; } catch (e) {}

  var SEC_ORDER = AND_LITE ? ['home', 'mine'] : ['home', 'filter', 'search', 'mine'];
  if (IS_TV || PHONE_TV) SEC_ORDER.push('tv');
  var secPanes = {};

  // 横向滚动标签条位置保持：重绘前记住各条 .chips.scroll 的 scrollLeft，重绘后还原，
  // 避免选中频道/子分类后整块刷新把标签条弹回最左端（TV 版焦点导航自带滚动控制，不动）
  function chipSk(el, i) { return el.getAttribute('data-sk') || el.id || ('#' + i); }
  function captureChipsScroll(pane) {
    var map = {};
    if (IS_TV) return map;
    var list = pane.querySelectorAll('.chips.scroll');
    for (var i = 0; i < list.length; i++) {
      if (list[i].scrollLeft) map[chipSk(list[i], i)] = list[i].scrollLeft;
    }
    return map;
  }
  function restoreChipsScroll(pane, map) {
    var list = pane.querySelectorAll('.chips.scroll');
    for (var i = 0; i < list.length; i++) {
      var v = map[chipSk(list[i], i)];
      if (v) list[i].scrollLeft = v;
    }
  }

  function render() {
    setNav();
    if (S.section === 'mine' && UPD.dot) UPD.dot = false;
    updDotSync();
    var html = '';
    switch (S.section) {
      case 'home': html = renderHome(); break;
      case 'filter': html = renderFilter(); break;
      case 'search': html = renderSearch(); break;
      case 'mine': html = renderMine(); break;
      case 'tv': html = window.TvSource ? window.TvSource.render() : ''; break;
    }
    // 四个栏目各自持有持久 DOM：切页只切显示，已渲染过的页面不重建、海报不重载
    // 安卓精简版的搜索结果页不在 SEC_ORDER 里，按需临时追加
    var order = SEC_ORDER.slice();
    if (order.indexOf(S.section) < 0) order.push(S.section);
    for (var i = 0; i < order.length; i++) {
      var sec = order[i], pane = secPanes[sec];
      if (!pane) {
        pane = document.createElement('div');
        pane.className = 'sec-pane';
        pane.dataset.sec = sec;
        view.appendChild(pane);
        secPanes[sec] = pane;
      }
      if (sec === S.section) {
        if (pane.__html !== html) {
          var keepScroll = captureChipsScroll(pane);
          pane.innerHTML = html; pane.__html = html;
          restoreChipsScroll(pane, keepScroll);
        }
        pane.style.display = '';
      } else {
        pane.style.display = 'none';
      }
    }
    if (S.section === 'search' && !S.search.searched) {
      ensureSearchInit();
      var inp = $('#searchInput');
      if (inp) {
        if (!document.documentElement.classList.contains('tv')) inp.focus();
        inp.onkeydown = function (e) { if (e.key === 'Enter') submitSearch(inp.value); };
      }
    }
  }

  function boot() {
    // 启动页
    splash.classList.remove('hidden');
    topbar.classList.add('hidden'); view.classList.add('hidden'); tabbar.classList.add('hidden');
    $('#splashRetry').classList.add('hidden');
    $('#splashText').textContent = '正在连接服务…';
    $('#splash .spinner') && ($('#splash .spinner').style.display = 'inline-block');
    var tries = 0;
    function attempt() {
      tries++;
      Api.homeHeader().then(function (h) {
        S.channels = (h && h.channeList) || [];
        S.homeError = null;
        return Api.firstScreen().then(function (fs) { S.hot = fs || { hotVodList: [] }; })
          .catch(function (e) { S.hot = S.hot || { hotVodList: [] }; throw e; });
      }).then(function () {
        S.homeLoading = false;
        enterApp();
        // 专题行后台加载
        Api.homeBody().then(function (b) { S.topics = (b && b.vodTopicList || []).filter(function (t) { return (t.vodList || []).length; }); if (S.section === 'home') render(); })
          .catch(function () { if (!S.topics) { S.topics = []; if (S.section === 'home') render(); } });
      }).catch(function (e) {
        if (S.channels && S.channels.length && tries <= 1) { S.homeLoading = false; enterApp(); return; }
        if (tries < 2) { $('#splashText').textContent = '线路有点慢，正在重试…'; setTimeout(attempt, 600); return; }
        $('#splashText').textContent = (e && e.message) || '无法连接到服务';
        $('#splashRetry').classList.remove('hidden');
        var sp = $('#splash .spinner'); if (sp) sp.style.display = 'none';
      });
    }
    attempt();
  }
  function enterApp() {
    S.homeLoading = false;
    S.section = 'home';
    splash.classList.add('hidden');
    topbar.classList.remove('hidden'); view.classList.remove('hidden'); tabbar.classList.remove('hidden');
    applyHashHooks();
    render();
    // 启动后后台自动检查一次更新（静默：有更新只在「我的」页签亮绿点）
    if (updSupported() && !UPD.auto) {
      UPD.auto = true;
      setTimeout(function () { if (UPD.phase === 'idle') checkUpdate(false); }, 1500);
    }
    if (window.TvSource && window.TvSource.onAppReady) window.TvSource.onAppReady();
  }

  // 调试/截图挂钩（地址栏 hash）：#section=mine / #vod=513267 / #play=513267
  var hooksDone = false;
  function applyHashHooks() {
    if (hooksDone) return; hooksDone = true;
    var h = String(location.hash || '').replace(/^#/, '');
    if (!h) return;
    var kv = {};
    h.split('&').forEach(function (p) { var x = p.split('='); kv[x[0]] = decodeURIComponent(x[1] || ''); });
    if (kv.section) { setTimeout(function () { go(kv.section); }, 50); }
    if (kv.vod || kv.play) {
      var id = parseInt(kv.play || kv.vod, 10) || 0;
      setTimeout(function () {
        openDetail(id);
        if (kv.play && !AND_LITE) {
          var tries = 0;
          var t = setInterval(function () {
            tries++;
            var d = S.detail;
            if (d.data) {
              clearInterval(t);
              var lines = d.data.playerList || [];
              if (lines.length) openPlayer(0, 0);
            } else if (d.error || tries > 240) { clearInterval(t); }
          }, 250);
        }
      }, 50);
    }
  }

  function go(section) {
    if (AND_LITE && (section === 'filter' || section === 'search')) section = 'home';
    // Windows 侧栏版：播放中点顶栏导航 = 结束播放并切到目标栏目（当前就是首页时回首页原位置）
    var wasPlaying = false;
    if (WIN_SIDE && S.player) { wasPlaying = true; closePlayer(); }
    if (S.section === 'home' && section === 'home') { render(); return; }
    if (wasPlaying) sbCancelScroll();
    // 离开 TV 栏目：收掉观看态播放器 / 频道菜单 / 确认弹窗，恢复顶栏与页面
    if (section !== 'tv' && window.TvSource && window.TvSource.leave) window.TvSource.leave();
    S.section = section;
    // 独立手机混合包：只在「电视」栏目启用 html.tv 电视样式，返回影视页立刻恢复手机版布局
    if (PHONE_TV) document.documentElement.classList.toggle('tv', section === 'tv');
    if (section === 'mine' && UPD.dot) { UPD.dot = false; updDotSync(); }
    if (section === 'filter') ensureFilter();
    if (section === 'search') ensureSearchInit();
    render();
    window.scrollTo(0, 0);
    if (section === 'tv' && window.TvSource) {
      if (window.TvSource.ensure) window.TvSource.ensure();
      if (window.TvSource.enter) window.TvSource.enter();
    }
  }

  // ---------- 事件（委托） ----------
  window.addEventListener('error', function (e) { try { console.log('[js-error] ' + e.message + ' @' + e.lineno); } catch (x) {} });
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t) return;
    var act = t.dataset.act, id = t.dataset.id;
    if (act && act.indexOf('tv-') === 0 && window.TvSource && window.TvSource.handle) {
      window.TvSource.handle(act, t, e);
      return;
    }
    switch (act) {
      case 'go': go(t.dataset.s); break;
      case 'channel': pickChannel(parseInt(id, 10) || 0); break;
      case 'child': {
        var m = ensureChannel(S.selectedChannel);
        var cid = parseInt(id, 10) || 0;
        if (m.childId === cid) break;
        m.childId = cid; m.items = []; m.nextVal = ''; m.hasNext = false; m.inited = true;
        loadChannel(m.cid, true); break;
      }
      case 'csort': {
        var mc = ensureChannel(S.selectedChannel);
        var st = parseInt(id, 10);
        if (mc.sort === st) break;
        mc.sort = st; mc.items = []; mc.nextVal = ''; mc.hasNext = false; mc.inited = true;
        loadChannel(mc.cid, true); break;
      }
      case 'cmore': loadChannel(S.selectedChannel, false); break;
      case 'fpick': {
        var g = t.dataset.g, v = t.dataset.v || '';
        if (g === 'channelId') {
          if (!v || S.filter.sel.channelId === v || S.filter.loadingInit) break;
          // 切频道：只保留频道条件，其它条件与排序回到新频道的默认值；
          // 左栏保持原位不重建，右栏先显示加载态，等新分组与结果回来原地更新
          S.filter.sel = { channelId: v };
          S.filter.sort = '2';
          S.filter.loading = true;
          S.filter.loadingMore = false;
          S.filter.items = [];
          S.filter.error = null;
          updateFilterResults();
          ensureFilter(true);
          break;
        }
        if (!v || S.filter.sel[g] === v) delete S.filter.sel[g]; else S.filter.sel[g] = v;
        syncFilterChips();
        loadFilter(false);
        break;
      }
      case 'fsort': {
        var tt = t.dataset.t;
        if (String(S.filter.sort) === tt) break;
        S.filter.sort = tt; syncFilterChips(); loadFilter(false); break;
      }
      case 'ftoggle':
        S.filter.collapsed = !S.filter.collapsed;
        applyFilterCollapse();
        break;
      case 'gfold': {
        var gk = t.dataset.g;
        S.filter.fold[gk] = !S.filter.fold[gk];
        var grp = t.closest ? t.closest('.filter-group') : null;
        if (grp) {
          if (S.filter.fold[gk]) grp.classList.add('folded'); else grp.classList.remove('folded');
          t.textContent = S.filter.fold[gk] ? '展开' : '收起';
        } else updateFilterSide();
        break;
      }
      case 'retry-filter': {
        S.filter.error = null; S.filter.inited = false; S.filter.groups = []; S.filter.sorts = [];
        ensureFilter(); break;
      }
      case 'retry-filter-results':
        S.filter.error = null;
        loadFilter(false);
        break;
      case 'fmore': loadFilter(true); break;
      case 'do-search': {
        var inp = $('#searchInput');
        submitSearch(inp ? inp.value : S.search.field); break;
      }
      case 'kw': submitSearch(t.dataset.k); break;
      case 'sd-pick': submitSearch(t.dataset.k); break;
      case 'sd-clear': S.searchHistory = []; save(KEY.searchHistory, []); renderSearchDrop(); break;
      case 'search-back': {
        var from = S._searchFrom;
        go(from === 'mine' || from === 'home' ? from : 'home');
        break;
      }
      case 'hotchannel': S.selectedChannel = parseInt(id, 10) || 0; S.section = 'home'; setNav(); if (S.selectedChannel) loadChannel(S.selectedChannel, true); else render(); break;
      case 'clear-sh': S.searchHistory = []; save(KEY.searchHistory, []); render(); break;
      case 'retry-search': fetchSearch(true); break;
      case 'smore': if (!S.search.loadingMore) fetchSearch(false); break;
      case 'mine-tab': S._mineTab = parseInt(t.dataset.i, 10) || 0; render(); break;
      case 'mine-clear': {
        if ((S._mineTab || 0) === 0) { S.history = []; save(KEY.history, []); toast('已清空观看历史'); }
        else { S.favorites = []; save(KEY.favorites, []); toast('已清空收藏'); }
        render(); break;
      }
      case 'hist-remove': {
        S.history = S.history.filter(function (v) { return String(v.vodId) !== String(id); });
        save(KEY.history, S.history); toast('已移出观看历史'); render(); break;
      }
      case 'fav-remove': {
        S.favorites = S.favorites.filter(function (v) { return String(v.vodId) !== String(id); });
        save(KEY.favorites, S.favorites); toast('已取消收藏'); render(); break;
      }
      case 'card': {
        // 浮层里的卡片（专题/猜你喜欢）：若在专题浮层内点击则先关专题，再打开详情
        if (S.topic) { S.topic = null; renderTopicHost(); }
        openDetail(parseInt(id, 10) || 0, t.dataset.cov || ''); break;
      }
      case 'topic': {
        var tp = (S.topics || []).find(function (x) { return String(x.vodTopicId) === String(id); });
        if (tp) { S.topic = tp; ensureTopicHost(); renderTopicHost(); }
        break;
      }
      case 'topic-close': S.topic = null; renderTopicHost(); break;
      case 'topic-mask': if (e.target === t) { S.topic = null; renderTopicHost(); } break;
      case 'detail-close': closeDetail(); break;
      case 'detail-mask': if (e.target === t) closeDetail(); break;
      case 'detail-retry': openDetail(S.detail.vodId); break;
      case 'intro-toggle': S.detail.introOpen = !S.detail.introOpen; renderDetailHost(); break;
      case 'dline': S.detail.lineIdx = parseInt(t.dataset.i, 10) || 0; renderDetailHost(); break;
      case 'detail-play': openPlayer(S.detail.lineIdx, 0); break;
      case 'detail-fav': {
        var dv = S.detail.data; if (!dv) break;
        toggleFavorite(dv); renderDetailHost(); break;
      }
      case 'guess-more': loadGuesses(true); break;
      case 'play': openPlayer(parseInt(t.dataset.line, 10) || 0, parseInt(t.dataset.ep, 10) || 0); break;
      case 'player-back': closePlayer(); renderDetailHost(); break;
      case 'pline': switchPlayerLine(parseInt(t.dataset.i, 10) || 0); ppAfterPick(); tpAfterPick(); break;
      case 'pep': switchPlayerEp(parseInt(t.dataset.i, 10) || 0); ppAfterPick(); tpAfterPick(); break;
      case 'pres': switchPlayerRes(parseInt(t.dataset.i, 10) || 0); ppAfterPick(); tpAfterPick(); break;
      // ---------- Windows 侧栏版：右侧「边看边找」 ----------
      case 'sb-card': sbOpenDetail(parseInt(id, 10) || 0, t.dataset.cov || ''); break;
      case 'sb-tab': {
        var sbt = parseInt(id, 10) || 0;
        if (SB.tab === sbt && !SB.search.active) break;
        if (SB.search.active) sbResetSearch();
        SB.tab = sbt;
        var sbm = SB.channel[sbt];
        if (sbt !== 0 && (!sbm || (!sbm.inited && !sbm.loading))) sbLoadChannel(sbt, true);
        else sbPaint();
        break;
      }
      case 'sb-child': {
        var sbc = SB.channel[SB.tab];
        var sbcid = parseInt(id, 10) || 0;
        if (!sbc || sbc.childId === sbcid) break;
        sbc.childId = sbcid; sbLoadChannel(SB.tab, true); break;
      }
      case 'sb-sort': {
        var sbs = SB.channel[SB.tab];
        var sbst = parseInt(id, 10);
        if (!sbs || sbs.sort === sbst) break;
        sbs.sort = sbst; sbLoadChannel(SB.tab, true); break;
      }
      case 'sb-more': sbLoadChannel(SB.tab, false); break;
      case 'sb-retry-ch': sbLoadChannel(SB.tab, true); break;
      case 'sb-search-more': if (SB.search.hasNext && !SB.search.loading && !SB.search.loadingMore) sbFetchSearch(false); break;
      case 'sb-retry-search': if (!SB.search.loading) sbFetchSearch(true); break;
      case 'sb-clear': sbClearSearch(); break;
      case 'sb-back': sbBackList(); break;
      case 'sb-detail-retry': if (SB.detail.vodId) sbOpenDetail(SB.detail.vodId, SB.detail.cover || ''); break;
      case 'sb-intro': SB.detail.introOpen = !SB.detail.introOpen; sbPaint(); break;
      case 'sb-fav': toggleFavorite(SB.detail.data); sbPaint(); break;
      case 'sb-line': SB.detail.lineIdx = parseInt(t.dataset.i, 10) || 0; SB.detail.epIdx = 0; sbPaint(); break;
      case 'sb-ep': {
        var sbei = parseInt(t.dataset.i, 10) || 0;
        if (!SB.detail.data) break;
        SB.detail.epIdx = sbei;
        sbPlay(SB.detail.data, SB.detail.lineIdx, sbei);
        break;
      }
      case 'sb-go': if (SB.detail.data) sbPlay(SB.detail.data, SB.detail.lineIdx, SB.detail.epIdx); break;
      case 'tp-stage': if (!tpState.sheet && !tpState.hud) { tpShowHud(true); tpSetFocus('play'); } break;
      case 'tp-prog': e.stopPropagation(); break;
      case 'tp-toggle': tpTogglePlay(); break;
      case 'tp-open': tpSetFocus(t.dataset.p || 'line'); tpOpenSheet(tpState.focus); break;
      case 'tp-sheet-mask':
      case 'tp-sheet-close': tpAfterPick(); break;
      case 'pp-stage': ppToggleHud(); break;
      case 'pp-prog': e.stopPropagation(); break;   // 进度条点击/拖动不触发 HUD 切换
      case 'pp-toggle': {
        var pv = document.getElementById('video');
        if (S.player) { S.player._fsWantResume = false; }  // 用户主动点了播放/暂停：取消「退出系统全屏后续播」的待办
        if (pv) { if (pv.paused || pv.ended) { var pr = pv.play(); if (pr && pr.catch) pr.catch(function () {}); } else pv.pause(); }
        ppSyncPlayIcon();
        if (ppHudOn) ppShowHud(true);
        break;
      }
      case 'pp-sheet': ppOpenSheet(); break;
      case 'pp-sheet-close': ppCloseSheet(); ppShowHud(true); break;
      case 'pp-mask': ppCloseSheet(); ppShowHud(true); break;
      case 'pp-fs': ppToggleFullscreen(); break;
      case 'pp-back': closePlayer(); renderDetailHost(); break;
      case 'ph-back': cancelPhonePlay(); break;
      case 'ph-retry': if (S.detail.vodId) openPhonePlay(S.detail.vodId, S.detail.cover || ''); break;
      case 'pretry': if (S.player) { var pp = S.player; pp.error = null; resolveAndPlay(); } break;
      case 'retry-home': boot(); break;
      case 'retry-channel': { var mm = ensureChannel(S.selectedChannel); mm.inited = false; loadChannel(mm.cid, true); break; }
      // ---------- 检查更新（Android / iOS） ----------
      case 'check-update': onUpdateBtn(); break;
      case 'upd-now': updPrimary(); break;
      case 'upd-later': updClose(); break;
      case 'upd-retry': updClose(); checkUpdate(true); break;
      case 'upd-page': updOpenPage(); break;
      case 'upd-mask': if (e.target === t) updClose(); break;
      // ---------- 更新日志（全端） ----------
      case 'open-changelog': if (window.MujianChangelog) window.MujianChangelog.open(); break;
      case 'cl-close': if (window.MujianChangelog) window.MujianChangelog.close(); break;
      case 'cl-mask': if (e.target === t && window.MujianChangelog) window.MujianChangelog.close(); break;
      default: break;
    }
    if (act !== 'card' && t.closest('.sheet-mask') && e.target === t) { /* mask 已处理 */ }
  });

  function ensureTopicHost() {
    if (!document.getElementById('topicHost')) {
      var d = document.createElement('div'); d.id = 'topicHost'; overlay.appendChild(d);
    }
  }

  // 安卓手机版播放器：屏幕尺寸变化（旋转 / 系统栏显隐）时同步布局与横屏全屏
  window.addEventListener('resize', function () { if (AND_LITE && S.player) ppApplyLayout(false); });
  window.addEventListener('orientationchange', function () { setTimeout(function () { if (AND_LITE && S.player) ppApplyLayout(false); }, 250); });

  // 回车搜索（顶栏）
  var ts = $('#topSearch');
  if (ts) {
    ts.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submitSearch(ts.value); } });
    if (AND_LITE) {
      // 点输入框/聚焦即弹出历史记录下拉；输入时实时过滤
      ts.addEventListener('focus', function () { openSearchDrop(); });
      ts.addEventListener('click', function () { openSearchDrop(); });
      ts.addEventListener('input', function () { if (!dropOpen) openSearchDrop(); else renderSearchDrop(); });
      // 点搜索框以外区域收起下拉（下拉内部按钮点击后重绘会使 e.target 脱离文档，忽略之）
      document.addEventListener('click', function (e) {
        if (!dropOpen) return;
        if (!document.contains(e.target)) return;
        if (e.target.closest && e.target.closest('.searchbox')) return;
        closeSearchDrop();
      });
    }
  }

  // Esc 关闭浮层
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    // 侧栏搜索框内按 Esc 由输入框自己消费（清空搜索或失焦），不退出播放
    if (WIN_SIDE && e.target && e.target.id === 'sbSearch') return;
    if (document.getElementById('clModal')) { if (window.MujianChangelog) window.MujianChangelog.close(); return; }
    if (closeSearchDrop()) return;
    if (window.TvSource && window.TvSource.escape && window.TvSource.escape()) return;
    if (rootTvBack()) return;
    if (S.player) { closePlayer(); renderDetailHost(); }
    else if (S.topic) { S.topic = null; renderTopicHost(); }
    else if (S.detail.vodId) closeDetail();
  });

  function rootTvBack() { try { return !!(window.__mujianTvPlayerBack && window.__mujianTvPlayerBack()); } catch (e) { return false; } }

  // 对外 API
  window.M = {
    go: go,
    back: function () {
      if (closeSearchDrop()) return true;
      if (window.TvSource && window.TvSource.escape && window.TvSource.escape()) return true;
      if (S.player) {
        if (IS_TV && rootTvBack()) return true;
        if (AND_LITE) {
          // 手机版：先关选择面板；横屏全屏时返回先退回竖屏；竖屏再返回才结束播放
          if (ppSheetOpen) { ppCloseSheet(); ppShowHud(true); return true; }
          var ppe = document.getElementById('phonePlayer');
          if (ppe && !ppIsFlexible() && (ppe.classList.contains('land') || ppIsLandscape())) { ppToggleFullscreen(); return true; }
          closePlayer(); renderDetailHost(); return true;
        }
        closePlayer(); renderDetailHost(); return true;
      }
      if (S.topic) { S.topic = null; renderTopicHost(); return true; }
      if (AND_LITE && !S.player && S.detail.vodId && S.detail.loading) { cancelPhonePlay(); return true; }
      if (S.detail.vodId) { closeDetail(); return true; }
      // 安卓精简版：搜索结果页返回到来源页面（首页 / 我的）
      if (AND_LITE && S.section === 'search') {
        go(S._searchFrom === 'mine' ? 'mine' : 'home');
        return true;
      }
      return false;
    },
    retryBoot: function () { boot(); },
    searchTop: function () {
      var i = $('#topSearch');
      if (AND_LITE && !(i && i.value.trim())) { if (i) i.focus(); openSearchDrop(); return; }
      submitSearch(i ? i.value : '');
    },
    toast: toast,
    bridgeLoader: AndroidBridgeLoader,
    checkUpdate: checkUpdate,
    update: UPD,
    state: S
  };

  // 启动
  renderOverlay();
  boot();
})();
