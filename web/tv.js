/*
 * 暮见 · 电视版遥控器导航
 * 仅在 Android TV 壳注入的 UA（含 MujianTV）下生效，手机 / 电脑端不加载任何行为。
 * 原生层把方向键 / 确定键 / 媒体键转成 window.__mujianRemote('up'|'down'|'left'|'right'|'ok'|'play'|'pause'|'playpause'|'cancel')。
 */
(function () {
  'use strict';
  if (!/MujianTV/.test(navigator.userAgent || '')) return;

  var doc = document, root = doc.documentElement;
  root.classList.add('tv');

  var SEL = 'button, input, select, textarea, a[href], [data-act], [onclick], [tabindex]';
  var EXCLUDE_ACT = { 'detail-mask': 1, 'topic-mask': 1 };
  var cur = null;            // 当前焦点元素
  var lastKey = '';          // 当前焦点的语义键（重绘后靠它把焦点还原到同一个控件上）
  var editing = null;        // 正在编辑的输入框（只有按确定键进入编辑后，才把方向键交给输入法）
  var lastBodyEl = null;     // 全屏页（浏览态）最后一次聚焦的元素，弹层关闭后回到这里
  // TV 各弹层宿主内最后聚焦的控件：关掉「设置 / 节目单 / 诊断 / 返回确认」后把焦点还回打开它的那个按钮
  // （例如从频道菜单顶栏点进「设置」，返回时回到「设置」按钮，而不是跳回正在预览/播放的频道卡片）
  var focusMem = {};
  var OVERLAYSEL = '#tvDiagHost, #tvDialogHost, #tvSettingsHost, #tvEpgHost, #tvMenuHost, #tvSideHost';
  var booted = false;
  var overlayOpen = false;   // 弹层打开时锁定背景页面滚动，避免遥控移动焦点把底层页面一起带走
  // 单次按键内复用几何读数，避免同一帧对上百个节点反复 getBoundingClientRect 触发强制重排
  var rectTick = 0;
  function resetRects() { rectTick++; }
  function rectOf(el) {
    if (el.__mrTick === rectTick) return el.__mr;
    var r = el.getBoundingClientRect();
    el.__mrTick = rectTick;
    el.__mr = r;
    return r;
  }

  // 弹层打开期间记住背景滚动位置；若页面因聚焦/旧内核 focus 滚动被带动，立刻拉回原位。
  // 不用 overflow:hidden 锁（Chromium 62 上会直接把滚动位置重置到顶部）。
  var lockY = 0;
  function scrollYNow() { return window.pageYOffset || root.scrollTop || doc.body.scrollTop || 0; }
  function guardScroll() {
    if (!overlayOpen) return;
    try { if (Math.abs(scrollYNow() - lockY) > 0.5) window.scrollTo(0, lockY); } catch (e) {}
  }
  function syncOverlayLock() {
    var on = !!doc.querySelector('#detailHost:not(:empty), #playerHost:not(:empty), #topicHost:not(:empty), #tvSettingsHost:not(:empty), #tvDialogHost:not(:empty), #tvEpgHost:not(:empty), #tvDiagHost:not(:empty), #tvMenuHost:not(:empty), #tvSideHost:not(:empty)');
    if (on === overlayOpen) return;
    overlayOpen = on;
    root.classList.toggle('overlay-open', on);
    if (on) {
      lockY = scrollYNow();
      try { window.addEventListener('scroll', guardScroll, false); } catch (e) {}
    } else {
      try { window.removeEventListener('scroll', guardScroll, false); } catch (e) {}
    }
  }

  function scope() {
    syncOverlayLock();
    // 按弹层层级从高到低取当前生效的作用域：诊断(120) > 返回确认(110) > 设置(100) > 节目单(95) > 频道菜单(90)
    // （诊断可以从设置里打开，两者同时在 DOM 里时以覆盖在上面的诊断为准）
    // 观看态左侧透明频道列表（2.6.5）浮在播放器之上，打开时焦点只在列表内
    var sb = doc.querySelector('#tvSideHost');
    if (sb && sb.children.length) return sb;
    var diagH = doc.querySelector('#tvDiagHost');
    if (diagH && diagH.children.length) return diagH;
    var dg = doc.querySelector('#tvDialogHost');
    if (dg && dg.children.length) return dg;
    var sh = doc.querySelector('#tvSettingsHost');
    if (sh && sh.children.length) return sh;
    var eh = doc.querySelector('#tvEpgHost');
    if (eh && eh.children.length) return eh;
    var mh = doc.querySelector('#tvMenuHost');
    if (mh && mh.children.length) return mh;
    // 电视版点播播放器的选择面板（数据源 / 清晰度 / 选集）：打开时方向与确定只在面板内走
    var tps = doc.getElementById('tpSheetWrap');
    if (tps && !tps.classList.contains('hidden')) return tps;
    var ph = doc.querySelector('#playerHost');
    if (ph && ph.children.length) return ph;
    var th = doc.querySelector('#topicHost');
    if (th && th.children.length) return th;
    var dh = doc.querySelector('#detailHost');
    if (dh && dh.children.length) return dh;
    var sp = doc.querySelector('#splash');
    if (sp && !sp.classList.contains('hidden')) return sp;
    return doc.body;
  }

  function visible(el) {
    if (!el || el.nodeType !== 1) return false;
    // display:none / 折叠 / 移出视口裁剪的控件 rect 均为 0，无需再调用 getClientRects / getComputedStyle
    var r = rectOf(el);
    return r.width > 2 && r.height > 2;
  }

  function enabled(el) {
    if (!el) return false;
    if (el.disabled) return false;
    if (el.getAttribute && el.getAttribute('aria-hidden') === 'true') return false;
    var act = el.getAttribute && el.getAttribute('data-act');
    if (act && EXCLUDE_ACT[act]) return false;
    if (el.matches && el.matches('.brand img')) return false;   // 品牌图仅装饰，不参与遥控焦点
    if (el.classList && el.classList.contains('tv-nofocus')) return false;   // 仅鼠标可点的装饰性按钮（如播放器面板 ✕，遥控返回即可关）
    return visible(el);
  }

  // 焦点元素的语义键：优先用 data-act / data-s / data-g / data-v / data-t / data-i / data-id 组合，
  // 视图整体重绘后这些属性不变，可据此找到新节点并还原焦点。
  function keyOf(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + el.id;
    var d = el.dataset || {};
    var parts = [el.tagName], has = false;
    ['act', 's', 'g', 'v', 't', 'i', 'id', 'k'].forEach(function (k) {
      if (d[k] !== undefined && d[k] !== '') { parts.push(k + '=' + d[k]); has = true; }
    });
    if (has) return parts.join('|');
    var idx = 0, sib = el;
    while ((sib = sib.previousElementSibling)) { if (sib.tagName === el.tagName) idx++; }
    var txt = String(el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 14);
    return parts[0] + ':' + idx + ':' + txt;
  }
  function findByKey(key) {
    if (!key) return null;
    var list = candidates();
    for (var i = 0; i < list.length; i++) if (keyOf(list[i]) === key) return list[i];
    return null;
  }

  function candidates() {
    var sc = scope(), roots = [];
    if (sc === doc.body) {
      // 只扫描当前可见栏目与顶栏，跳过隐藏的 sec-pane，减少节点遍历与布局计算
      var panes = sc.querySelectorAll('.sec-pane');
      for (var p = 0; p < panes.length; p++) if (panes[p].style.display !== 'none') roots.push(panes[p]);
      var bars = sc.querySelectorAll('#topbar, #tabbar');
      for (var b = 0; b < bars.length; b++) if (bars[b].style.display !== 'none') roots.push(bars[b]);
    }
    if (!roots.length) roots = [sc];
    var out = [];
    for (var r = 0; r < roots.length; r++) {
      var nodes = roots[r].querySelectorAll(SEL);
      for (var i = 0; i < nodes.length; i++) {
        if (enabled(nodes[i])) out.push(nodes[i]);
      }
    }
    return out;
  }

  function bridge() { try { return window.AndroidBridge || null; } catch (e) { return null; } }
  function setPassthrough(on) {
    var b = bridge();
    if (b && b.setKeyPassthrough) { try { b.setKeyPassthrough(!!on); } catch (e) {} }
  }
  function isText(el) {
    if (!el) return false;
    var t = el.tagName;
    return t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT';
  }

  function focusEl(el, noScroll) {
    if (!el) return;
    syncOverlayLock();
    // 先批量读几何再改 class，避免「写样式 → 读位置」触发同步重排
    var inPlayer = el.closest && el.closest('#playerHost') && !(el.closest && el.closest('.tvp-sheet-panel'));
    var side = el.closest && el.closest('.filter-side, .tv-menu-left, .tv-side-list');
    var sheet = el.closest && el.closest('.sheet, .tvp-sheet-panel');
    var er = (!noScroll && !inPlayer) ? rectOf(el) : null;
    var dy = 0, dx = 0, sideDy = 0, sr = null, scrollTop = 0, stripDx = 0;
    if (er) {
      // 横向标签条 / 专题横排：焦点移到条外的标签时只滚这条，不滚整页
      var strip = el.closest && el.closest('.chips.scroll, .row-scroll');
      if (strip && strip.scrollWidth > strip.clientWidth + 2) {
        var pr = rectOf(strip);
        if (pr.width > 0) {
          var sp = 20;
          if (er.left < pr.left + sp) stripDx = er.left - (pr.left + sp);
          else if (er.right > pr.right - sp) stripDx = er.right - (pr.right - sp);
        }
      }
      // 弹层（影片介绍 / 专题 / 设置）内的焦点移动只滚弹层自身，绝不滚动背景页面
      if (sheet) {
        sr = rectOf(sheet);
        var spad = 18;
        if (er.top < sr.top + spad) sideDy = -(sr.top + spad - er.top);
        else if (er.bottom > sr.bottom - spad) sideDy = er.bottom - (sr.bottom - spad);
      } else if (side) {
        sr = rectOf(side);
        var pad = 10;
        if (er.top < sr.top + pad) sideDy = -(sr.top + pad - er.top);
        else if (er.bottom > sr.bottom - pad) sideDy = er.bottom - (sr.bottom - pad);
      } else if (!(el.closest && el.closest('.topbar'))) {
        // 只在焦点越出安全区时才平滑滚动：顶部留 98px 避开 72px 固定顶栏，其余留 24px
        var vw = window.innerWidth || doc.documentElement.clientWidth;
        var vh = window.innerHeight || doc.documentElement.clientHeight;
        if (er.top < 98) dy = er.top - 98;
        else if (er.bottom > vh - 24) dy = er.bottom - (vh - 24);
        if (er.left < 24) dx = er.left - 24;
        else if (er.right > vw - 24) dx = er.right - (vw - 24);
      } else if ((window.pageYOffset || doc.documentElement.scrollTop || 0) > 0) {
        // 顶栏是 fixed，回到顶栏时把页面平滑滚回顶部
        scrollTop = 1;
      }
    }
    if (cur && cur !== el) {
      cur.classList.remove('tv-focus');
      // 旧控件如果是真实 DOM 焦点（按钮/输入框），先 blur 掉，避免 WebView 额外画出系统默认焦点框
      try { if (cur === doc.activeElement && cur.blur) cur.blur(); } catch (e) {}
    }
    cur = el;
    lastKey = keyOf(el);
    el.classList.add('tv-focus');
    // 记住每个 TV 弹层里最后聚焦的控件（元素 + 语义键），供弹层关闭后还原焦点
    var ov = el.closest ? el.closest(OVERLAYSEL) : null;
    if (ov && ov.id) focusMem[ov.id] = { el: el, key: lastKey };
    // 仅「进入编辑态」的输入框才放行按键；方向键路过输入框时仍由遥控导航接管
    if (el !== editing) setPassthrough(false);
    if (stripDx) (el.closest('.chips.scroll, .row-scroll')).scrollLeft += stripDx;
    if (sideDy) (sheet || side).scrollTop += sideDy;
    else if (dy || dx) {
      try { window.scrollBy({ top: dy, left: dx, behavior: 'smooth' }); }
      catch (e) { try { window.scrollBy(dx, dy); } catch (x) {} }
    } else if (scrollTop) {
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); }
      catch (e) { try { window.scrollTo(0, 0); } catch (x) {} }
    }
    // 文本输入框只在「按确定进入编辑态」时（ok()）才真正 DOM focus；只是焦点路过或弹层默认焦点就 focus()，
    // WebView 会跟着用户手势自动拉起软键盘，遥控器方向键全被输入法吃掉（真机盒子实测）
    if (!(isText(el) && el !== editing)) {
      try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (x) {} }
    }
    if (scope() === doc.body) lastBodyEl = el;
    // 顶栏栏目：焦点一落到「首页 / 筛选 / 搜索 / 我的」就直接切到对应页面，不用再按确定
    if (scope() === doc.body && el.matches && el.matches('#nav button[data-s]')) {
      var st = window.M && window.M.state;
      if (st && el.dataset.s && st.section !== el.dataset.s) {
        try { el.click(); } catch (e) {}
      }
    }
    // 焦点落到频道卡片上时通知 TV 信号源模块，稍后自动起静音预览
    try { if (window.TvSource && window.TvSource.onFocus) window.TvSource.onFocus(el); } catch (e) {}
    // 频道卡片上 OK 长按=收藏，其它控件保持短按即触发
    try {
      var b2 = bridge();
      if (b2 && b2.setLongOkMode) b2.setLongOkMode(!!(el.closest && el.closest('.tv-channel')));
    } catch (e) {}
  }

  function defaultFor(sc) {
    var sels;
    if (sc.id === 'playerHost') sels = ['#tpStage', '#playerStatus .btn', '#video', '[data-act="player-back"]', 'button'];
    else if (sc.id === 'tvMenuHost') sels = ['.tv-channel.cur', '.tv-channel', '.tv-err-btns .btn.primary', '.tv-cats .chip', '.tv-menu-refresh', '.tv-menu-headbtns button', 'button'];
    else if (sc.id === 'tvSideHost') sels = ['.tv-side-item.cur', '.tv-side-item'];
    else if (sc.id === 'tvDialogHost') sels = ['[data-act="tv-confirm-cancel"]', 'button'];
    else if (sc.id === 'tvEpgHost') sels = ['[data-act="tv-epg-close"]', 'button'];
    else if (sc.id === 'tvDiagHost') sels = ['[data-act="tv-diag-close"]', 'button'];
    else if (sc.id === 'detailHost') sels = ['[data-act="detail-play"]:not([disabled])', '[data-act="detail-retry"]', '.ep', '[data-act="detail-close"]', 'button'];
    else if (sc.id === 'topicHost') sels = ['.card', '[data-act="topic-close"]', 'button'];
    else if (sc.id === 'tvSettingsHost') sels = ['#tvSourceInput', '[data-act="tv-settings-save"]', '[data-act="tv-settings-resume"]', 'button'];
    else {
      if (lastBodyEl && doc.contains(lastBodyEl) && enabled(lastBodyEl)) return lastBodyEl;
      sels = ['#view .card', '#view .tv-channel', '#topbar .nav button.on', '#tabbar button.on', '#view button', '#topbar button', 'input'];
    }
    for (var i = 0; i < sels.length; i++) {
      var arr = sc.querySelectorAll(sels[i]);
      for (var j = 0; j < arr.length; j++) {
        if (enabled(arr[j])) return arr[j];
      }
    }
    var list = candidates();
    return list.length ? list[0] : null;
  }

  // 已关闭（清空）的弹层不再保留焦点记忆，避免下次打开同一弹层时被旧记录带偏
  function pruneFocusMem() {
    for (var id in focusMem) {
      if (!focusMem.hasOwnProperty(id)) continue;
      var h = doc.getElementById(id);
      if (!h || !h.children.length) delete focusMem[id];
    }
  }

  // 弹层关闭后：优先回到打开该弹层的那个控件（同一元素仍在就用元素本身，重绘过则按语义键找回）
  function focusBackFor(sc) {
    var id = sc && sc.id;
    if (!id || !focusMem.hasOwnProperty(id)) return null;
    var m = focusMem[id];
    if (!m) return null;
    if (m.el && doc.contains(m.el) && m.el !== cur && enabled(m.el) && sc.contains(m.el)) return m.el;
    var byKey = m.key ? findByKey(m.key) : null;
    return (byKey && byKey !== cur && enabled(byKey) && sc.contains(byKey)) ? byKey : null;
  }

  function ensureFocus() {
    resetRects();
    var sc = scope();
    if (cur && doc.contains(cur) && enabled(cur) && sc.contains(cur)) return true;
    pruneFocusMem();
    // 视图重绘（如筛选选中一个标签、频道切换）后：优先回到同一个语义控件上
    var same = findByKey(lastKey);
    if (same && enabled(same) && sc.contains(same)) { focusEl(same); return true; }
    // 从弹层（设置 / 节目单 / 诊断 / 确认框）返回：回到点进弹层的那个按钮，不跳默认项
    var back = focusBackFor(sc);
    if (back) { focusEl(back); return true; }
    var d = defaultFor(sc);
    if (d) { focusEl(d); return true; }
    cur = null;
    return false;
  }

  // 视图重绘后自动把焦点落回合理位置（如详情数据异步加载完成、切换清晰度重建播放器）
  var pending = 0;
  function scheduleCheck() {
    if (pending) return;
    pending = setTimeout(function () {
      pending = 0;
      if (!cur || !doc.contains(cur) || !enabled(cur) || !scope().contains(cur)) ensureFocus();
    }, 40);
  }
  var mo = new MutationObserver(function () {
    syncOverlayLock();
    if (!cur || !doc.contains(cur) || !enabled(cur) || !scope().contains(cur)) scheduleCheck();
  });
  mo.observe(doc.body, { childList: true, subtree: true });

  var REGIONS = ['.filter-side', '.filter-main', '.topbar', '.mine-tabs', '.tv-menu-head', '.tv-menu-left', '.tv-cats', '.tv-grid', '.sheet', '#detailHost', '#playerHost', '.page'];
  function regionOf(el) {
    for (var i = 0; i < REGIONS.length; i++) {
      var a = el.closest && el.closest(REGIONS[i]);
      if (a) return a;
    }
    return doc.body;
  }

  // 方向导航（参照 AOSP FocusFinder / Leanback SpatialNavigator / norigin-spatial-navigation 的思路）：
  //   1) 候选必须在按键方向上（AOSP isCandidate：越过近边，或沿该轴明显错开且不整体落在反方向）；
  //   2) 「光束内」（垂直于移动轴的投影区间有重叠，如正下方那张卡、同一行右侧那张卡）优先于光束外；
  //   3) 光束内多个候选取加权距离最近：13 × 主轴间隙² + 垂直中心偏移²（主轴间隙 = 边缘间距，AOSP 权重）；
  //   4) 垂直方向若光束外候选已足够近（光束内最近者主轴间隙 ≥ 光束外最近者到远边距离），则取更近的光束外候选，
  //      对应 AOSP beamBeats 的纵向例外，避免为了「正下方」跳过真正贴着脚下的控件；
  //   5) 祖先容器（contains 当前焦点）不参与，避免从内部控件按方向键时被整块铺满的容器截走。
  // 是否位于 direction 方向上（AOSP FocusFinder.isCandidate 的矩形版）：
  // 完全越过近边，或主要沿该方向错开且不是整体落在反方向（避免「同列上方那张卡」被当成右侧候选）。
  function inDirection(dir, s, d) {
    if (dir === 'left') return (s.left >= d.right) || (s.left > d.left && s.right > d.right && (s.top < d.top || s.bottom < d.bottom));
    if (dir === 'right') return (s.right <= d.left) || (s.left < d.left && s.right < d.right && (s.top < d.top || s.bottom < d.bottom));
    if (dir === 'up') return (s.top >= d.bottom) || (s.top > d.top && s.bottom > d.bottom && (s.left < d.left || s.right < d.right));
    return (s.bottom <= d.top) || (s.top < d.top && s.bottom < d.bottom && (s.left < d.left || s.right < d.right));
  }

  function pickDir(dir, arr, curEl) {
    var cr = rectOf(curEl);
    var ccx = cr.left + cr.width / 2, ccy = cr.top + cr.height / 2;
    var horiz = dir === 'left' || dir === 'right';
    var pos = dir === 'right' || dir === 'down';
    var beamBest = null, otherBest = null;
    for (var i = 0; i < arr.length; i++) {
      var el = arr[i];
      if (el === curEl) continue;
      if (el.contains && el.contains(curEl)) continue;
      var r = rectOf(el);
      if (r.width <= 2 || r.height <= 2) continue;
      // 焦点卡带放大变换（.tv-focus），同排相邻卡片会被 inDirection 误判成「下方 / 上方」候选：
      // 要求候选中心在主方向上明显越过当前中心，避免按「下」跳到同一行下一列（往右跑）
      var tcx = r.left + r.width / 2, tcy = r.top + r.height / 2;
      if (dir === 'down' && tcy <= ccy + Math.min(cr.height, r.height) * 0.25) continue;
      if (dir === 'up' && tcy >= ccy - Math.min(cr.height, r.height) * 0.25) continue;
      if (dir === 'right' && tcx <= ccx + Math.min(cr.width, r.width) * 0.25) continue;
      if (dir === 'left' && tcx >= ccx - Math.min(cr.width, r.width) * 0.25) continue;
      if (!inDirection(dir, cr, r)) continue;
      var major = pos
        ? (horiz ? r.left - cr.right : r.top - cr.bottom)
        : (horiz ? cr.left - r.right : cr.top - r.bottom);
      if (major < 0) major = 0;
      var far = pos
        ? (horiz ? r.right - cr.right : r.bottom - cr.bottom)
        : (horiz ? cr.left - r.left : cr.top - r.top);
      if (far < 1) far = 1;
      var perp = horiz ? Math.abs((r.top + r.height / 2) - ccy) : Math.abs((r.left + r.width / 2) - ccx);
      var overlap = horiz
        ? Math.min(cr.bottom, r.bottom) - Math.max(cr.top, r.top)
        : Math.min(cr.right, r.right) - Math.max(cr.left, r.left);
      var c = { el: el, major: major, far: far, score: 13 * major * major + perp * perp };
      if (overlap > 2) {
        if (!beamBest || c.score < beamBest.score) beamBest = c;
      } else {
        // 横向移动不跨行远跳：垂直中心偏移超过两者较高者的一半视为另一行，直接跳过（行尾就停住）
        if (horiz && perp > Math.max(cr.height, r.height) * 0.5) continue;
        if (!otherBest || c.score < otherBest.score) otherBest = c;
      }
    }
    if (beamBest && otherBest) {
      if (horiz) return beamBest.el;
      return beamBest.major < otherBest.far ? beamBest.el : otherBest.el;
    }
    return (beamBest || otherBest) ? (beamBest || otherBest).el : null;
  }

  // 在给定候选集合里按方向取最优控件，并把焦点移过去（面板等容器内可复用）
  function moveWithin(arr, dir) {
    if (!arr.length) return false;
    var anchor = (cur && doc.contains(cur) && enabled(cur)) ? cur : arr[0];
    var best = pickDir(dir, arr, anchor);
    if (!best) return false;
    focusEl(best);
    return true;
  }

  function move(dir) {
    var list = candidates();
    if (!list.length) return;
    if (!cur || !doc.contains(cur) || !enabled(cur)) { ensureFocus(); return; }
    // 焦点在顶栏内左右移动时只在顶栏控件里走（搜索框 → 搜索 → 首页 → 筛选 → 搜索 → 我的），
    // 避免被下方更近的标签吸走；按「下」才离开顶栏进入页面。
    var inTop = cur.closest ? cur.closest('.topbar') : null;
    if (inTop && (dir === 'left' || dir === 'right')) {
      list = list.filter(function (el) { return el.closest && el.closest('.topbar') === inTop; });
    }
    // 「我的」页：从顶栏按「下」落到当前选中的「观看历史 / 我的收藏」标签，而不是右侧「清空历史」危险按钮
    if (inTop && dir === 'down') {
      var mineTab = doc.querySelector('.mine-tabs .mt.on');
      if (mineTab && enabled(mineTab)) { focusEl(mineTab); return; }
    }
    // 筛选页：从顶栏按「下」进入筛选区域（收起筛选按钮 → 左侧筛选标签），不用先穿过影片网格
    if (inTop && dir === 'down') {
      var side = doc.querySelector('.filter-side');
      var tg = doc.querySelector('.fm-toggle');
      if (side || tg) {
        var sideList = list.filter(function (el) { return (side && side.contains(el)) || (tg && el === tg); });
        if (sideList.length) list = sideList;
      }
    }
    // TV 页：焦点在「刷新」上按「右」直接落到顶栏最右侧的「设置」按钮（两者左右几乎对齐）
    if (dir === 'right' && cur.matches && cur.matches('.tv-refresh')) {
      var setBtn = doc.querySelector('.tv-set-btn');
      if (setBtn && enabled(setBtn)) { focusEl(setBtn); return; }
    }
    // 设置弹层：信号源输入框按「下」直接落到主按钮「保存并刷新」；启动优先级下拉框按「上」回到「保存并刷新」
    if (dir === 'down' && cur.id === 'tvSourceInput') {
      var saveBtn = doc.querySelector('[data-act="tv-settings-save"]');
      if (saveBtn && enabled(saveBtn)) { focusEl(saveBtn); return; }
    }
    if (dir === 'up' && cur.matches && cur.matches('.tv-select')) {
      var saveBtn2 = doc.querySelector('[data-act="tv-settings-save"]');
      if (saveBtn2 && enabled(saveBtn2)) { focusEl(saveBtn2); return; }
    }
    // 焦点在「收起/展开筛选」按钮上按「下」：展开时直接落到左侧筛选标签
    if (dir === 'down' && cur.matches && cur.matches('.fm-toggle')) {
      var side2 = doc.querySelector('.filter-side');
      if (side2) {
        var sideOnly = list.filter(function (el) { return side2.contains(el); });
        if (sideOnly.length) list = sideOnly;
      }
    }
    // 筛选左栏：分组标题旁的「收起/展开」按钮按「下」直接落到本组标签
    if (dir === 'down' && cur.matches && cur.matches('.fg-toggle')) {
      var g = cur.closest ? cur.closest('.filter-group') : null;
      if (g) {
        var gList = list.filter(function (el) { return g.contains(el) && el !== cur; });
        if (gList.length) list = gList;
      }
    }
    var v = cur.tagName === 'VIDEO' ? cur : null;
    if (v) {
      if (dir === 'left' || dir === 'right') { seek(dir === 'right' ? 10 : -10); return; }
    }
    // 内容区左右移动不跨进顶栏：否则网格最后一张卡按「右」会跳到顶栏搜索框（真机实测），
    // 再按确定就变成编辑搜索词、弹出输入法。回到顶栏请按「上」。
    if (!inTop && (dir === 'left' || dir === 'right')) {
      list = list.filter(function (el) { return !(el.closest && el.closest('.topbar')); });
    }
    // 优先在同一区域内按几何方向取最优；本区域没有候选时放宽到全部候选，行尾 / 边角不再是死路
    var region = regionOf(cur);
    var pool = list.filter(function (el) { return regionOf(el) === region; });
    var best = pickDir(dir, pool, cur);
    // 频道列表：走到最后一个频道（或最末一行）继续按「下」循环回最上面的第一个频道
    // 注意频道按分类分成多个 .tv-grid，这里要在整个 #tvMenuList 里取首尾
    var inChList = cur.closest ? cur.closest('#tvMenuList') : null;
    if (!best && inChList && dir === 'down') {
      var cellNodes = inChList.querySelectorAll('.tv-channel');
      for (var ci = 0; ci < cellNodes.length; ci++) {
        if (enabled(cellNodes[ci])) { focusEl(cellNodes[ci]); return; }
      }
    }
    if (!best && pool.length !== list.length) best = pickDir(dir, list, cur);
    // 从页面内容区按「上」回到顶栏：统一落到当前所在栏目按钮，
    // 保证标题栏永远可达，且不因横向最近误落到别的导航按钮而自动切错页
    if (dir === 'up' && !inTop && scope() === doc.body) {
      var navOn = doc.querySelector('#nav button.on') || doc.querySelector('#nav button');
      if (best && best.closest && best.closest('.topbar') && navOn && enabled(navOn)) best = navOn;
      else if (!best && navOn && enabled(navOn)) best = navOn;
    }
    if (best) focusEl(best);
  }

  function togglePlay() {
    var ph = doc.querySelector('#playerHost'); var v = ph && ph.querySelector('video');
    if (!v) return;
    if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    else v.pause();
  }
  function seek(d) {
    var ph = doc.querySelector('#playerHost'); var v = ph && ph.querySelector('video');
    if (!v) return;
    var t = v.currentTime + d;
    if (isFinite(v.duration)) t = Math.min(v.duration - 0.5, t);
    v.currentTime = Math.max(0, t);
  }
  function doPlay() {
    var ph = doc.querySelector('#playerHost'); var v = ph && ph.querySelector('video');
    if (v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  }
  function doPause() {
    var ph = doc.querySelector('#playerHost'); var v = ph && ph.querySelector('video');
    if (v) v.pause();
  }

  function ok() {
    if (!cur || !doc.contains(cur) || !enabled(cur)) { ensureFocus(); return; }
    var el = cur, tag = el.tagName;
    if (tag === 'VIDEO') { togglePlay(); return; }
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      editing = el;
      setPassthrough(true);
      try { el.focus(); } catch (e) {}
      var b = bridge();
      if (b && b.showIme) { try { b.showIme(); } catch (e) {} }
      // 个别机型弹出输入法时会扰动页面焦点，稍后把焦点拉回当前输入框
      setTimeout(function () {
        if (editing === el && doc.contains(el)) { try { el.focus(); } catch (e) {} }
      }, 120);
      return;
    }
    if (el.disabled) return;
    try { el.click(); } catch (e) {}
    setTimeout(function () {
      if (!cur || !doc.contains(cur) || !enabled(cur) || !scope().contains(cur)) ensureFocus();
    }, 80);
  }

  function cancel() {
    // 输入编辑态按返回：先收起输入法、把遥控器方向键交还给导航
    var ae = doc.activeElement;
    if (editing || (ae && isText(ae))) {
      editing = null;
      setPassthrough(false);
      try { if (ae && isText(ae)) ae.blur(); } catch (e) {}
      if (!cur || !doc.contains(cur)) cur = ae;
      ensureFocus();
      return true;
    }
    return false;
  }

  // 详情数据加载完成：加载期焦点默认落在「关闭」，数据到位后改落「立即播放」
  window.__mujianDetailReady = function () {
    setTimeout(function () {
      var sc = scope();
      if (!sc || sc.id !== 'detailHost') return;
      var play = sc.querySelector('[data-act="detail-play"]:not([disabled])');
      if (!play || !enabled(play)) return;
      var act = cur && cur.getAttribute ? cur.getAttribute('data-act') : '';
      if (!cur || !doc.contains(cur) || !sc.contains(cur) || act === 'detail-close') focusEl(play);
    }, 50);
  };

  // 供弹层内部操作（如下拉菜单展开/选择）后把焦点准确放回指定控件
  window.__mujianFocus = function (sel) {
    var el = doc.querySelector(sel);
    if (!el || !enabled(el)) return false;
    resetRects();
    focusEl(el);
    return true;
  };
  window.__mujianFocusEl = function (el) {
    if (!el || !doc.contains(el) || !enabled(el)) return false;
    resetRects();
    focusEl(el);
    return true;
  };
  // 在指定候选集合内按方向移动焦点（供 TV 播放器控制层 / 选择面板等自定义区域复用同一套几何规则）
  window.__mujianMoveWithin = function (sel, dir) {
    resetRects();
    var box = typeof sel === 'string' ? doc.querySelector(sel) : sel;
    if (!box) return false;
    var nodes = box.querySelectorAll(SEL), arr = [];
    for (var i = 0; i < nodes.length; i++) if (enabled(nodes[i])) arr.push(nodes[i]);
    return moveWithin(arr, dir);
  };

  // 从桌面再次进入应用：页面回首页的同时把焦点重置到首页默认位置
  window.__mujianResetFocus = function () {
    resetRects();
    editing = null;
    setPassthrough(false);
    var stale = doc.querySelectorAll('.tv-focus');
    for (var i = 0; i < stale.length; i++) stale[i].classList.remove('tv-focus');
    try { if (doc.activeElement && doc.activeElement.blur) doc.activeElement.blur(); } catch (e) {}
    cur = null; lastKey = ''; lastBodyEl = null;
    setTimeout(function () { ensureFocus(); }, 60);
  };

  window.__mujianRemote = function (act, arg) {
    resetRects();
    // TV 观看态：上下换台 / 左右换片源 / 确定、菜单键调出菜单 / 数字键选台，由 TvSource 直接消费
    try { if (window.TvSource && window.TvSource.remote && window.TvSource.remote(act, arg)) return true; } catch (e) {}
    if (act === 'longok') {
      try { if (window.TvSource && window.TvSource.longOk) window.TvSource.longOk(); } catch (e) {}
      return true;
    }
    // 电视版点播播放器：控制层（片名 / 暂停 / 数据源 / 清晰度 / 选集）与主画面的焦点切换由播放器直接消费
    try { if (window.__mujianTvPlayerKey && window.__mujianTvPlayerKey(act)) return true; } catch (e) {}
    switch (act) {
      case 'up': move('up'); break;
      case 'down': move('down'); break;
      case 'left': move('left'); break;
      case 'right': move('right'); break;
      case 'ok': ok(); break;
      case 'playpause': togglePlay(); break;
      case 'play': doPlay(); break;
      case 'pause': doPause(); break;
      case 'cancel': return cancel();
      case 'imeclosed': return cancel();   // 原生监测到输入法收起（含返回键被输入法消费的情况）
      case 'menu': break;
      case 'home': ensureFocus(); break;
      default: break;
    }
    return true;
  };

  // 开始/结束时兜底：等待应用首屏渲染出来后给个初始焦点
  var bootTries = 0;
  function bootFocus() {
    if (booted || cur) return;
    if (doc.querySelector('#view .card, #view button, #detailHost button, #playerHost button, #splashRetry:not(.hidden)')) {
      if (ensureFocus()) { booted = true; return; }
    }
    if (++bootTries < 80) setTimeout(bootFocus, 250);
  }
  doc.addEventListener('DOMContentLoaded', function () { setTimeout(bootFocus, 100); });
  if (doc.readyState !== 'loading') setTimeout(bootFocus, 100);
})();
