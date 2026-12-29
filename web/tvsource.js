/*
 * 幕间 · 电视版 TV 信号源（仅 Android TV 壳 MujianTV UA 下启用）
 * - 右上角 TV 标签进入即全屏「看电视」界面（顶栏 / 底栏收起隐藏），上次频道优先，其次第一个频道
 * - 观看态遥控：上下 换台、左右 换片源（备线）、菜单键/确定键 调出频道菜单、返回键 确认是否返回影视页
 * - 频道菜单：左侧分类 + 频道网格，右侧预览小窗：焦点停在频道约 0.8s 后自动静音预览，确定键进全屏播放
 * - 设置弹层：修改自定义信号源（默认 itvlist.m3u）、启动优先级（影视优先 / TV优先）
 */
(function () {
  'use strict';

  if (!/MujianTV/.test(navigator.userAgent || '')) {
    window.TvSource = {
      render: function () { return ''; }, ensure: function () {}, onAppReady: function () {},
      handle: function () {}, escape: function () { return false; }, remote: function () { return false; },
      onFocus: function () {}, enter: function () {}, leave: function () {},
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
    good: 'mujian.tv.good',      // 曾经播成功过的频道（组名+频道名），重启兜底时优先挑最近的
    cache: 'mujian.tv.cache'
  };
  // 透明占位图：Android WebView 的 <video> 在出第一帧前会画一张巨大的默认播放图标，用透明 poster 顶掉
  var BLANK_POSTER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  var LINE_TIMEOUT = 25000;      // 主播放单路看门狗
  var MAX_AUTO_HOPS = 30;        // 启动兜底：自动换好频道最多尝试几个
  var PREVIEW_DEBOUNCE = 800;    // 焦点停留多久后开始静音预览
  var PREVIEW_TIMEOUT = 9000;    // 预览单路看门狗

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
    source: lsGet(K.source, DEF_SOURCE) || DEF_SOURCE,
    priority: savedPriority,
    last: lsGet(K.last, null),
    good: (function () { var g = lsGet(K.good, []); return Object.prototype.toString.call(g) === '[object Array]' ? g : []; })(),
    channels: [],
    groups: [],
    group: '',
    loaded: false,
    loading: false,
    error: '',
    mirror: '',
    menuOpen: false,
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

  // 只在「从未成功加载且没在加载、也没失败过」时自动拉取；失败后停在错误页等用户点「重试/刷新」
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
    var h = '<div class="tv-cats chips scroll" id="tvCats">' +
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
          var ch = x.ch, cur = isCurCh(ch);
          var badge = String(ch.name || 'TV').replace(/[^A-Za-z0-9\u4e00-\u9fa5]/g, '').slice(0, 4).toUpperCase() || 'TV';
          return '<div class="tv-channel' + (cur ? ' cur' : '') + '" data-act="tv-channel" data-i="' + x.idx + '" data-g="' + attr(g) + '" data-k="' + attr(g + '|' + ch.name) + '">' +
            '<div class="tvc-top"><span class="tvc-badge">' + esc(badge) + '</span>' +
            (cur ? '<span class="tvc-cur">播放中</span>' : '') +
            (ch.logo ? '<img src="' + attr(ch.logo) + '" alt="" onerror="this.style.display=\'none\'">' : '') + '</div>' +
            '<div class="tvc-name">' + esc(ch.name) + '</div>' +
            '<div class="tvc-meta">' + esc(g) + ' · ' + ch.urls.length + ' 路备线</div>' +
            '</div>';
        }).join('') + '</div></div>';
    }
    return h;
  }
  function menuHtml() {
    var cnt = S.channels.length ? S.channels.length + ' 个频道 / ' + S.groups.length + ' 个分类' : '';
    var h = '<div class="tv-menu">' +
      '<div class="tv-menu-head">' +
        '<div class="tv-menu-title">TV <span>看电视</span><em>' + esc(cnt) + '</em></div>' +
        '<div class="tv-menu-headbtns">' +
          '<button class="btn small" data-act="tv-menu-refresh">' + (S.loading ? '刷新中…' : '↻ 刷新信号源') + '</button>' +
          '<button class="btn small" data-act="tv-settings">⚙ 设置</button>' +
          '<button class="btn small" data-act="tv-menu-home">影视首页</button>' +
        '</div>' +
      '</div>' +
      '<div class="tv-menu-hint">上下键 换台 · 左右键 换片源 · 确定键 全屏播放 · 菜单 / 返回键 关闭菜单</div>' +
      '<div class="tv-menu-body">' +
        '<div class="tv-menu-left" id="tvMenuList">' + menuListHtml() + '</div>' +
        '<div class="tv-menu-preview">' +
          '<div class="tv-prev-box">' +
            '<video id="tvPreviewVideo" muted playsinline webkit-playsinline preload="auto" poster="' + BLANK_POSTER + '"></video>' +
            '<div class="tv-prev-status" id="tvPreviewStatus">' +
              (S.loading && !S.channels.length ? '正在加载信号源…' : (S.error && !S.channels.length ? '信号源不可用' : '上下选择频道即可实时预览')) +
            '</div>' +
            '<div class="tv-prev-tag">静音预览</div>' +
          '</div>' +
          '<div class="tv-prev-name" id="tvPrevName">—</div>' +
          '<div class="tv-prev-meta" id="tvPrevMeta">' + (S.mirror ? '主地址不可用，已切换镜像源' : '确定键进入全屏观看') + '</div>' +
        '</div>' +
      '</div>' +
      '</div>';
    return h;
  }
  function renderMenu() {
    stopPreview();
    var mh = hostById('tvMenuHost');
    mh.innerHTML = menuHtml();
  }
  function openMenu() {
    if (!S.inTv || S.menuOpen) return;
    if (S.player) S.player.autoFallback = false;   // 用户接手（菜单/重试等）后不再自动兜底
    closeDialog();
    S.menuOpen = true;
    suspendMain();
    renderMenu();
    // 焦点落在正在播放的频道上（没有则第一个频道），没有频道时落到错误区的重试/设置按钮
    if (!focusSel('.tv-channel.cur')) {
      if (!focusSel('.tv-channel')) focusSel('.tv-err-btns .btn.primary');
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

  // ---------- 预览小窗（静音实时预览） ----------
  function prevStatus(text, show) {
    var el = document.getElementById('tvPreviewStatus');
    if (!el) return;
    if (show) { el.style.display = 'flex'; el.textContent = text; }
    else el.style.display = 'none';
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
    dropPreview();
    releasePrevVideo();
  }
  function setPrevMeta(ch) {
    var n = document.getElementById('tvPrevName'); if (n) n.textContent = ch.name || '';
    var m = document.getElementById('tvPrevMeta');
    if (m) m.textContent = (ch.group || '') + ' · ' + (ch.urls ? ch.urls.length : 0) + ' 路备线 · 确定键全屏观看';
    prevStatus('即将预览…', true);
  }
  function startPreview(idx) {
    var ch = S.channels[idx];
    if (!ch || !ch.urls || !ch.urls.length) return;
    S.prevTimer = 0;
    stopPreview();
    var v = document.getElementById('tvPreviewVideo');
    if (!v) return;
    var pv = S.preview = { idx: idx, ch: ch, urlIdx: 0, hls: null, token: 0, wd: 0, done: false };
    setPrevMeta(ch);
    startPreviewUrl(pv, ch.urls[0]);
  }
  function startPreviewUrl(pv, url) {
    var v = document.getElementById('tvPreviewVideo');
    if (!v) return;
    if (pv.hls) { try { pv.hls.destroy(); } catch (e) {} pv.hls = null; }
    if (pv.wd) { clearTimeout(pv.wd); pv.wd = 0; }
    var token = pv.token = ++prevSeq;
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
  // tv.js 焦点每次落到控件上都会回调这里：停在频道卡片上一小会儿就起预览
  function onFocus(el) {
    if (!S.menuOpen) return;
    var card = el && el.closest ? el.closest('.tv-channel') : null;
    if (!card) return;
    var idx = parseInt(card.dataset.i, 10);
    if (isNaN(idx) || !S.channels[idx]) return;
    if (S.preview && S.preview.idx === idx) return;
    if (S.prevTimer) clearTimeout(S.prevTimer);
    setPrevMeta(S.channels[idx]);
    S.prevTimer = setTimeout(function () {
      S.prevTimer = 0;
      if (!S.menuOpen) return;
      if (S.preview && S.preview.idx === idx) return;
      startPreview(idx);
    }, PREVIEW_DEBOUNCE);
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
      '<button class="tv-select' + (S.prioMenu ? ' open' : '') + '" data-act="tv-priority-toggle"><span>' + curLabel + '</span><i>' + (S.prioMenu ? '▴' : '▾') + '</i></button>' +
      menu +
      '</div>' +
      '<div class="tv-set-hint">' + (isTv
        ? 'TV优先：每次启动直接打开上次关闭的 TV 频道画面' + (last ? '（上次：' + esc(last.name) + '）' : '（尚无上次频道，将播放第一个频道）')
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
    S.prioMenu = false;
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
  function clearWd(p) { if (p && p.wd) { clearTimeout(p.wd); p.wd = 0; } }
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
    el.innerHTML = '<div class="osd-main">' + esc(main) + '</div>' + (sub ? '<div class="osd-sub">' + esc(sub) + '</div>' : '');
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
      p.error = '该频道所有备线均无法连接，可按菜单键换个频道或修改信号源';
      p.errFocused = false;
      updateStatus();
    }
  }
  function startUrl(url) {
    var p = S.player; if (!p || !url) return;
    var token = ++seq;
    clearWd(p);
    p.token = token; p.mediaRecover = 0; p.errFocused = false;
    p.status = '正在连接备线 ' + (p.urlIdx + 1) + '/' + p.ch.urls.length + '…'; p.error = '';
    destroyHls();
    updateStatus();
    var v = document.getElementById('video');
    if (!v) return;
    // 单路超时保护：迟迟没有数据就自动切下一条备线
    p.wd = setTimeout(function () {
      if (S.player !== p || p.token !== token) return;
      if (v.readyState < 1) nextLine(p, token);
    }, LINE_TIMEOUT);
    v.onplaying = function () {
      if (S.player !== p || p.token !== token) return;
      clearWd(p); p.status = ''; p.error = ''; p.autoFallback = false; updateStatus();
      markGood(p.ch);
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
        if (S.player === p && p.token === token) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
      });
      hls.on(window.Hls.Events.ERROR, function (ev, data) {
        if (S.player !== p || p.token !== token || !data) return;
        if (!data.fatal) {
          // 画面还没起来就出现网络类非致命错误：这条备线不通，直接换下一条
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
    S.player = { ch: ch, urlIdx: urlIdx, status: '', error: '', hls: null, token: 0, wd: 0, mediaRecover: 0, errFocused: false,
      autoFallback: !!(opts && opts.autoFallback), autoTried: (opts && opts.autoTried) ? opts.autoTried.slice() : [], hops: (opts && opts.hops) || 0 };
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
    S.menuOpen = false;
    S.prioMenu = false;
    stopPreview();
    var mh = document.getElementById('tvMenuHost'); if (mh) mh.innerHTML = '';
    stopMain();
    try { rootEl().classList.remove('tv-watching'); } catch (e) {}
  }

  // 遥控器按键在观看态下的直通处理（由 tv.js 在导航前调用；返回 true 表示已消费）
  function remote(act) {
    if (!S.inTv) return false;
    if (act === 'menu') {
      if (S.dialog || S.prioMenu) return false;
      if (isSettingsOpen()) return false;
      if (S.menuOpen) { closeMenu(true); return true; }
      if (S.player) { openMenu(); return true; }
      return false;
    }
    if (S.menuOpen || S.prioMenu || S.dialog || isSettingsOpen()) return false;
    if (!S.player) return false;
    if (S.player.error) return false;   // 错误态把焦点交给错误区按钮
    switch (act) {
      case 'up': switchChannel(-1); return true;
      case 'down': switchChannel(1); return true;
      case 'left': switchLine(-1); return true;
      case 'right': switchLine(1); return true;
      case 'ok': openMenu(); return true;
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
      case 'tv-refresh':
      case 'tv-retry':
      case 'tv-menu-refresh':
        fetchSource(); break;
      case 'tv-channel': {
        var i = parseInt(t.dataset.i, 10);
        if (!isNaN(i) && S.channels[i]) playChannelObj(S.channels[i]);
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
      case 'tv-player-retry':
        if (S.player) startUrl(S.player.ch.urls[S.player.urlIdx]);
        break;
      case 'tv-player-nextline':
        if (S.player && S.player.ch.urls.length > 1) switchLine(1);
        else toast('该频道只有一路信号');
        break;
      case 'tv-player-menu':
        openMenu(); break;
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
  function escape() {
    if (S.dialog) { closeDialog(); return true; }
    if (isSettingsOpen()) { closeSettings(); return true; }
    if (S.menuOpen) {
      if (S.player) { closeMenu(true); return true; }
      openDialog(); return true;
    }
    if (S.inTv) { openDialog(); return true; }
    return false;
  }

  function onAppReady() {
    if (S.priority !== 'tv') return;
    if (window.M && window.M.go) window.M.go('tv');
    else enter();
  }

  window.TvSource = {
    render: function () { return ''; },
    ensure: ensure, onAppReady: onAppReady,
    handle: handle, escape: escape, remote: remote, onFocus: onFocus,
    enter: enter, leave: leave,
    isPlaying: function () { return !!S.player; },
    closePlayer: function () { if (S.menuOpen) closeMenu(true); else stopMain(); }
  };
})();
