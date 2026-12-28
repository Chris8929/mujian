/*
 * 幕间 · 电视版 TV 信号源（仅 Android TV 壳 MujianTV UA 下启用）
 * - 右上角 TV 标签进入，按 M3U 的 group-title 分类展示频道
 * - 同一频道的多条备线自动归并，播放失败 / 超时依次切换
 * - 右上角「⚙ 设置」可修改自定义信号源（默认 itvlist.m3u），并设置启动优先级：
 *   「影视优先」每次启动进影视首页；「TV优先」每次启动直接打开上次关闭的 TV 频道画面
 */
(function () {
  'use strict';

  if (!/MujianTV/.test(navigator.userAgent || '')) {
    window.TvSource = {
      render: function () { return ''; }, ensure: function () {}, onAppReady: function () {},
      handle: function () {}, escape: function () { return false; },
      isPlaying: function () { return false; }, closePlayer: function () {}
    };
    return;
  }

  var DEF_SOURCE = 'https://cdn.jsdelivr.net/gh/mzky/checklist@master/itvlist.m3u';
  var K = {
    source: 'mujian.tv.source',
    priority: 'mujian.tv.priority',   // 'media' 影视优先 | 'tv' TV优先
    legacyResume: 'mujian.tv.resume', // 旧版开关，仅用于迁移
    last: 'mujian.tv.lastChannel',
    cache: 'mujian.tv.cache'
  };
  var LINE_TIMEOUT = 25000;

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
  function toast(m) { try { if (window.M && window.M.toast) window.M.toast(m); } catch (e) {} }
  function sec() { return window.M && window.M.state ? window.M.state.section : ''; }
  function refreshPage() { try { if (window.M && window.M.go) window.M.go('tv'); } catch (e) {} }

  var savedPriority = lsGet(K.priority, null);
  if (savedPriority !== 'tv' && savedPriority !== 'media') {
    savedPriority = lsGet(K.legacyResume, false) === true ? 'tv' : 'media';
    lsSet(K.priority, savedPriority);
    lsDel(K.legacyResume);
  }

  var S = {
    source: lsGet(K.source, DEF_SOURCE) || DEF_SOURCE,
    priority: savedPriority,
    last: lsGet(K.last, null),
    channels: [],
    groups: [],
    group: '',
    loaded: false,
    loading: false,
    error: '',
    mirror: '',
    menuOpen: false,
    player: null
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
  function parseM3u(text) {
    var lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
    var byKey = {}, out = [], pending = null, grpOverride = '';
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
              ch = { name: pending.name, group: pending.group, logo: pending.logo || '', urls: [] };
              byKey[k] = ch;
              out.push(ch);
            }
            if (ch.urls.indexOf(line) < 0 && ch.urls.length < 8) ch.urls.push(line);
          }
        }
        pending = null; grpOverride = '';
        continue;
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
          logo: a['tvg-logo'] || ''
        };
      }
    }
    return out;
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

  // 只在「从未成功加载且没在加载、也没失败过」时自动拉取；失败后停在错误页等用户点「重试/刷新」，
  // 否则 go('tv') 里的 ensure() 会在每次渲染后再次发起请求，形成失败→渲染→再请求的死循环
  function ensure() { if (!S.loaded && !S.loading && !S.error) fetchSource(); }
  function fetchSource() {
    if (S.loading) return;
    S.loading = true; S.error = ''; S.mirror = '';
    refreshPage();
    if (window.Api && window.Api.getText) {
      fetchTextAny(sourceCandidates(S.source)).then(function (text) {
        if (!text || (text.indexOf('#EXTINF') < 0)) throw new Error('信号源不是有效的 M3U 列表');
        var list = parseM3u(text);
        if (!list.length) throw new Error('信号源中没有可播放的频道');
        S.channels = list;
        S.groups = buildGroups(list);
        if (S.group && S.groups.indexOf(S.group) < 0) S.group = '';
        S.loaded = true; S.error = '';
        lsSet(K.cache, { source: S.source, channels: list, groups: S.groups });
      }).catch(function (e) {
        var msg = (e && e.message) || '';
        S.error = msg === 'timeout' ? '连接超时，请检查网络或信号源地址' : (msg || '信号源加载失败，请检查地址或网络');
      }).then(function () {
        S.loading = false;
        if (sec() === 'tv') refreshPage();
      });
    } else {
      S.loading = false; S.error = '当前环境不支持信号源加载';
      if (sec() === 'tv') refreshPage();
    }
  }

  // ---------- TV 页面 ----------
  function render() {
    var h = '<div class="tv-page-head"><div class="page-title">TV <span class="sub">自定义信号源 · ' +
      S.channels.length + ' 个频道 / ' + S.groups.length + ' 个分类</span></div>' +
      '<button class="btn small tv-refresh" data-act="tv-refresh">' +
      (S.loading ? '刷新中…' : '↻ 刷新') + '</button></div>';
    h += '<div class="tv-source-tip">当前信号源：' + esc(S.source) +
      (S.mirror ? '　·　主地址不可用，已自动切换镜像：' + esc(S.mirror.replace(/^https?:\/\//, '').split('/')[0]) : '') + '</div>';
    if (S.error) {
      h += '<div class="state"><div class="big">⚠</div><div class="t">信号源加载失败</div>' +
        '<div class="m">' + esc(S.error) + '</div>' +
        '<button class="btn primary" data-act="tv-retry" style="margin-top:14px">重试</button>' +
        '<button class="btn" data-act="tv-settings" style="margin-top:14px;margin-left:10px">修改信号源</button></div>';
      return h;
    }
    if (!S.channels.length) {
      return h + (S.loading ? '<div class="loading-row"><span class="spinner"></span>正在加载信号源…</div>'
        : '<div class="state"><div class="big">▣</div><div class="t">暂无频道</div><div class="m">请在右上角「⚙ 设置」中填写 M3U 信号源地址</div></div>');
    }
    h += '<div class="tv-cats chips scroll" id="tvCats">' +
      '<button class="chip' + (!S.group ? ' on' : '') + '" data-act="tv-cat" data-g="">全部分类</button>' +
      S.groups.map(function (g) {
        return '<button class="chip' + (S.group === g ? ' on' : '') + '" data-act="tv-cat" data-g="' + attr(g) + '">' + esc(g) + '</button>';
      }).join('') + '</div>';
    var show = S.group ? [S.group] : S.groups;
    for (var gi = 0; gi < show.length; gi++) {
      var g = show[gi], list = [];
      for (var ci = 0; ci < S.channels.length; ci++) if (S.channels[ci].group === g) list.push({ ch: S.channels[ci], idx: ci });
      if (!list.length) continue;
      h += '<div class="section tv-group-sec"><div class="section-head"><h3>' + esc(g) + '</h3>' +
        '<span class="tv-gcount">' + list.length + ' 个频道</span></div><div class="tv-grid">' +
        list.map(function (x) {
          var ch = x.ch;
          var badge = String(ch.name || 'TV').replace(/[^A-Za-z0-9\u4e00-\u9fa5]/g, '').slice(0, 4).toUpperCase() || 'TV';
          return '<div class="tv-channel" data-act="tv-channel" data-i="' + x.idx + '" data-g="' + attr(g) + '" data-k="' + attr(g + '|' + ch.name) + '">' +
            '<div class="tvc-top"><span class="tvc-badge">' + esc(badge) + '</span>' +
            (ch.logo ? '<img src="' + attr(ch.logo) + '" alt="" onerror="this.style.display=\'none\'">' : '') + '</div>' +
            '<div class="tvc-name">' + esc(ch.name) + '</div>' +
            '<div class="tvc-meta">' + esc(g) + ' · ' + ch.urls.length + ' 路备线</div>' +
            '</div>';
        }).join('') + '</div></div>';
    }
    return h;
  }

  // ---------- 设置弹层 ----------
  function settingsHost() {
    var host = document.getElementById('tvSettingsHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'tvSettingsHost';
      document.getElementById('overlay').appendChild(host);
    }
    return host;
  }
  function focusSel(sel) {
    try { if (window.__mujianFocus) return window.__mujianFocus(sel); } catch (e) { return false; }
    return false;
  }
  function settingsHtml() {
    var last = S.last;
    var isTv = S.priority === 'tv';
    var curLabel = isTv ? 'TV优先' : '影视优先';
    var menu = '';
    if (S.menuOpen) {
      menu = '<div class="tv-select-menu">' +
        '<button class="tv-select-opt' + (!isTv ? ' on' : '') + '" data-act="tv-priority-opt" data-v="media"><span>影视优先</span><i>' + (!isTv ? '✓' : '') + '</i></button>' +
        '<button class="tv-select-opt' + (isTv ? ' on' : '') + '" data-act="tv-priority-opt" data-v="tv"><span>TV优先</span><i>' + (isTv ? '✓' : '') + '</i></button>' +
        '</div>';
    }
    return '<div class="sheet-mask" data-act="tv-settings-mask"><div class="sheet tv-settings-sheet" data-stop="1">' +
      '<button class="close" data-act="tv-settings-close">✕</button>' +
      '<h2 style="margin:0 0 4px;font-size:25px;font-weight:700">设置</h2>' +
      '<div class="tv-set-cat"><span class="tv-set-cat-tag">TV</span><span class="tv-set-cat-line"></span></div>' +
      '<div class="tv-set-row">' +
      '<div class="tv-set-label">自定义信号源</div>' +
      '<input id="tvSourceInput" class="tv-set-input" type="text" value="' + attr(S.source) + '" placeholder="' + attr(DEF_SOURCE) + '" autocomplete="off">' +
      '<div class="tv-set-btns"><button class="btn primary" data-act="tv-settings-save">保存并刷新</button>' +
      '<button class="btn" data-act="tv-settings-default">恢复默认</button></div>' +
      '<div class="tv-set-hint">支持标准 M3U 列表，按 group-title 分类；同名频道的多个地址自动作为备线。默认：' + esc(DEF_SOURCE) + '</div></div>' +
      '<div class="tv-set-row tv-set-priority-row">' +
      '<div class="tv-set-label">启动优先级</div>' +
      '<div class="tv-select-wrap">' +
      '<button class="tv-select' + (S.menuOpen ? ' open' : '') + '" data-act="tv-priority-toggle"><span>' + curLabel + '</span><i>' + (S.menuOpen ? '▴' : '▾') + '</i></button>' +
      menu +
      '</div>' +
      '<div class="tv-set-hint">' + (isTv
        ? 'TV优先：每次启动直接打开上次关闭的 TV 频道画面' + (last ? '（上次：' + esc(last.name) + '）' : '（尚无上次频道，将停在 TV 频道列表）')
        : '影视优先：每次启动后处在影视首页，可在右上角 TV 标签随时看电视') + '</div></div>' +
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
    S.menuOpen = false;
  }
  function isSettingsOpen() {
    var host = document.getElementById('tvSettingsHost');
    return !!(host && host.children.length);
  }
  function saveSource(url) {
    if (!/^https?:\/\//i.test(url)) { toast('请输入以 http:// 或 https:// 开头的信号源地址'); return; }
    S.source = url;
    lsSet(K.source, url);
    S.channels = []; S.groups = []; S.group = ''; S.loaded = false; S.error = '';
    lsDel(K.cache);
    closeSettings();
    if (sec() !== 'tv') refreshPage();
    else fetchSource();
  }

  // ---------- 频道播放 ----------
  var seq = 0;
  function clearWd(p) { if (p && p.wd) { clearTimeout(p.wd); p.wd = 0; } }
  function destroyHls() {
    var p = S.player;
    if (!p) return;
    clearWd(p);
    if (p.hls) { try { p.hls.destroy(); } catch (e) {} p.hls = null; }
  }
  function saveLast(ch, url) {
    S.last = { name: ch.name, group: ch.group, url: url || ch.urls[0], source: S.source };
    lsSet(K.last, S.last);
  }
  function updateStatus() {
    var p = S.player; if (!p) return;
    var sub = document.getElementById('tvPlayerSub');
    if (sub) sub.textContent = p.ch.group + ' · 备线 ' + (p.urlIdx + 1) + '/' + p.ch.urls.length;
    // 底栏「切换备线 (i/n)」随自动切备线同步刷新（原来只在首帧渲染时写死）
    var nb = document.getElementById('tvNextLineBtn');
    if (nb) nb.textContent = '切换备线 (' + (p.urlIdx + 1) + '/' + p.ch.urls.length + ')';
    var el = document.getElementById('playerStatus');
    if (!el) return;
    if (p.error) {
      el.style.display = 'flex';
      el.innerHTML = '<div style="font-size:26px">⚠</div><div>' + esc(p.error) + '</div>' +
        '<div class="ps-actions"><button class="btn small" data-act="tv-player-nextline">切换备线</button>' +
        '<button class="btn small" data-act="tv-player-back">返回频道列表</button></div>';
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
      '<div class="player-head"><button class="back" data-act="tv-player-back">‹ 返回</button>' +
      '<div class="pt" id="tvPlayerTitle">' + esc(p.ch.name) + '<small id="tvPlayerSub"></small></div></div>' +
      '<div class="player-stage" id="playerStage">' +
      '<video id="video" controls playsinline webkit-playsinline preload="auto"></video>' +
      '<div class="player-status" id="playerStatus"></div></div>' +
      '<div class="player-panel tv-player-panel"><div class="pline"><span class="lb">频道</span>' +
      '<div class="chips"><button class="chip on" id="tvNextLineBtn" data-act="tv-player-nextline">切换备线 (' + (p.urlIdx + 1) + '/' + p.ch.urls.length + ')</button>' +
      '<button class="chip" data-act="tv-player-retry">重新连接</button>' +
      '<button class="chip" data-act="tv-player-back">返回频道列表</button></div></div></div></div>';
    updateStatus();
  }
  function nextLine(p, token) {
    if (S.player !== p || p.token !== token) return;
    clearWd(p);
    if (p.urlIdx + 1 < p.ch.urls.length) {
      p.urlIdx++;
      startUrl(p.ch.urls[p.urlIdx]);
    } else {
      p.status = '';
      p.error = '该频道所有备线均无法连接，可换一个频道或修改信号源';
      updateStatus();
    }
  }
  function startUrl(url) {
    var p = S.player; if (!p || !url) return;
    var token = ++seq;
    clearWd(p);
    p.token = token; p.mediaRecover = 0;
    p.status = '正在连接备线 ' + (p.urlIdx + 1) + '/' + p.ch.urls.length + '…'; p.error = '';
    destroyHls();
    updateStatus();
    var v = document.getElementById('video');
    if (!v) return;
    // 单路超时保护：自定义 loader 不受 hls.js 内建超时约束，迟迟没有数据就自动切下一条备线
    p.wd = setTimeout(function () {
      if (S.player !== p || p.token !== token) return;
      if (v.readyState < 1) nextLine(p, token);
    }, LINE_TIMEOUT);
    v.onplaying = function () {
      if (S.player !== p || p.token !== token) return;
      clearWd(p); p.status = ''; p.error = ''; updateStatus();
    };
    v.onwaiting = function () { if (S.player === p && p.token === token && !p.status && !p.error) { p.status = '缓冲中…'; updateStatus(); } };
    v.onerror = function () { nextLine(p, token); };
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
        if (S.player === p && p.token === token) v.play().catch(function () {});
      });
      hls.on(window.Hls.Events.ERROR, function (ev, data) {
        if (S.player !== p || p.token !== token || !data) return;
        if (!data.fatal) {
          // 画面还没起来就出现网络类非致命错误（分片/码率超时或加载失败）：这条备线不通，直接换下一条，
          // 不必等它在 10s 超时后重试、再等 25s 看门狗（真机实测死线每条要白等 25s）
          if (v.readyState < 1 && data.type === window.Hls.ErrorTypes.NETWORK_ERROR &&
              (data.details === 'fragLoadTimeOut' || data.details === 'fragLoadError' || data.details === 'levelLoadTimeOut')) {
            nextLine(p, token);
          }
          return;
        }
        if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && p.mediaRecover < 2) {
          p.mediaRecover++;
          p.status = '解码异常，正在恢复…'; updateStatus(); hls.recoverMediaError();
        } else nextLine(p, token);
      });
      hls.loadSource(url);
      hls.attachMedia(v);
    } else {
      try { v.src = url; v.load(); v.play().catch(function () {}); }
      catch (e) { nextLine(p, token); }
    }
  }
  function playChannelObj(ch, preferUrl) {
    if (!ch || !ch.urls.length) { toast('该频道暂无可用地址'); return; }
    var url = preferUrl && ch.urls.indexOf(preferUrl) >= 0 ? preferUrl : ch.urls[0];
    var urlIdx = Math.max(0, ch.urls.indexOf(url));
    saveLast(ch, url);
    destroyHls();
    S.player = { ch: ch, urlIdx: urlIdx, status: '', error: '', hls: null, token: 0, wd: 0 };
    renderPlayer();
    startUrl(url);
  }
  function closePlayer() {
    destroyHls();
    S.player = null;
    var host = document.getElementById('playerHost'); if (host) host.innerHTML = '';
    if (sec() === 'tv') refreshPage();
  }
  function isPlaying() { return !!S.player; }

  // ---------- 启动按优先级进入 ----------
  function findLastChannel() {
    for (var i = 0; i < S.channels.length; i++) {
      if (S.channels[i].name === S.last.name && S.channels[i].group === S.last.group) return S.channels[i];
    }
    return { name: S.last.name, group: S.last.group || '上次频道', logo: '', urls: [S.last.url] };
  }
  function onAppReady() {
    if (S.priority !== 'tv') return;
    if (window.M && window.M.go) window.M.go('tv');
    if (!S.last || !S.last.url) return;
    playChannelObj(findLastChannel(), S.last.url);
  }

  // ---------- 事件 ----------
  function handle(act, t, e) {
    switch (act) {
      case 'tv-cat':
        S.group = t.dataset.g || '';
        refreshPage(); break;
      case 'tv-refresh':
      case 'tv-retry':
        fetchSource(); break;
      case 'tv-channel':
        playChannelObj(S.channels[parseInt(t.dataset.i, 10) || 0]); break;
      case 'tv-settings':
        S.menuOpen = false;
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
        S.menuOpen = !S.menuOpen;
        openSettings('[data-act="tv-priority-toggle"]');
        break;
      case 'tv-priority-opt': {
        var pv = t.dataset.v === 'tv' ? 'tv' : 'media';
        S.priority = pv;
        S.menuOpen = false;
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
      case 'tv-player-back':
        closePlayer(); break;
      case 'tv-player-retry':
        if (S.player) startUrl(S.player.ch.urls[S.player.urlIdx]);
        break;
      case 'tv-player-nextline':
        if (S.player && S.player.ch.urls.length > 1) {
          S.player.urlIdx = (S.player.urlIdx + 1) % S.player.ch.urls.length;
          saveLast(S.player.ch, S.player.ch.urls[S.player.urlIdx]);
          renderPlayer();
          startUrl(S.player.ch.urls[S.player.urlIdx]);
        } else toast('该频道只有一路信号');
        break;
      default: break;
    }
  }
  function escape() {
    if (isSettingsOpen()) { closeSettings(); return true; }
    if (isPlaying()) { closePlayer(); return true; }
    return false;
  }

  window.TvSource = {
    render: render, ensure: ensure, onAppReady: onAppReady,
    handle: handle, escape: escape, isPlaying: isPlaying, closePlayer: closePlayer
  };
})();
