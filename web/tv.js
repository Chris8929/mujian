/*
 * 幕间 · 电视版遥控器导航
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
  var editing = null;        // 正在编辑的输入框（只有按确定键进入编辑后，才把方向键交给输入法）
  var lastBodyEl = null;     // 全屏页（浏览态）最后一次聚焦的元素，弹层关闭后回到这里
  var booted = false;

  function scope() {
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
    if (!el.getClientRects().length) return false;
    var cs;
    try { cs = window.getComputedStyle(el); } catch (e) { return true; }
    if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
    var r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }

  function enabled(el) {
    if (!el) return false;
    if (el.disabled) return false;
    if (el.getAttribute && el.getAttribute('aria-hidden') === 'true') return false;
    var act = el.getAttribute && el.getAttribute('data-act');
    if (act && EXCLUDE_ACT[act]) return false;
    return visible(el);
  }

  function candidates() {
    var sc = scope();
    var nodes = sc.querySelectorAll(SEL), out = [];
    for (var i = 0; i < nodes.length; i++) {
      if (enabled(nodes[i])) out.push(nodes[i]);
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
    if (cur && cur !== el) cur.classList.remove('tv-focus');
    cur = el;
    el.classList.add('tv-focus');
    // 仅「进入编辑态」的输入框才放行按键；方向键路过输入框时仍由遥控导航接管
    if (el !== editing) setPassthrough(false);
    // 播放器是全屏固定层，本身不需要也不应该触发页面滚动（否则会把顶部返回栏卷出视口）
    if (!noScroll && !(el.closest && el.closest('#playerHost'))) {
      try { el.scrollIntoView({ block: 'center', inline: 'center' }); }
      catch (e) { try { el.scrollIntoView(); } catch (x) {} }
    }
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (x) {} }
    if (scope() === doc.body) lastBodyEl = el;
  }

  function defaultFor(sc) {
    var sels;
    if (sc.id === 'playerHost') sels = ['#video', '[data-act="player-back"]', '[data-act="pretry"]', 'button'];
    else if (sc.id === 'detailHost') sels = ['[data-act="detail-play"]:not([disabled])', '[data-act="detail-retry"]', '.ep', '[data-act="detail-close"]', 'button'];
    else if (sc.id === 'topicHost') sels = ['.card', '[data-act="topic-close"]', 'button'];
    else {
      if (lastBodyEl && doc.contains(lastBodyEl) && enabled(lastBodyEl)) return lastBodyEl;
      sels = ['#view .card', '#topbar .nav button.on', '#tabbar button.on', '#view button', '#topbar button', 'input'];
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

  function ensureFocus() {
    if (cur && doc.contains(cur) && enabled(cur) && scope().contains(cur)) return true;
    var d = defaultFor(scope());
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
    if (!cur || !doc.contains(cur) || !enabled(cur) || !scope().contains(cur)) scheduleCheck();
  });
  mo.observe(doc.body, { childList: true, subtree: true });

  function move(dir) {
    var list = candidates();
    if (!list.length) return;
    if (!cur || !doc.contains(cur) || !enabled(cur)) { ensureFocus(); return; }
    var v = cur.tagName === 'VIDEO' ? cur : null;
    if (v) {
      if (dir === 'left' || dir === 'right') { seek(dir === 'right' ? 10 : -10); return; }
    }
    var cr = cur.getBoundingClientRect();
    var cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
    var best = null, bestScore = Infinity;
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el === cur) continue;
      if (el.contains(cur) && el.tagName === 'VIDEO') continue;
      var r = el.getBoundingClientRect();
      var ex = r.left + r.width / 2, ey = r.top + r.height / 2;
      var dx = ex - cx, dy = ey - cy, primary, perp, w;
      if (dir === 'right') { if (dx <= 2) continue; primary = dx; perp = Math.abs(dy); w = 2.2; }
      else if (dir === 'left') { if (dx >= -2) continue; primary = -dx; perp = Math.abs(dy); w = 2.2; }
      else if (dir === 'down') { if (dy <= 2) continue; primary = dy; perp = Math.abs(dx); w = 3.2; }
      else { if (dy >= -2) continue; primary = -dy; perp = Math.abs(dx); w = 3.2; }
      // 同一方向上：先看主轴距离，再惩罚横向偏移
      var score = primary + perp * w;
      // 跨行/跨列时避免选到「几乎与当前重叠」的内嵌子元素（如卡片里的移出按钮）
      if ((dir === 'left' || dir === 'right') && Math.abs(dy) > cr.height * 0.6) score += 80;
      if (score < bestScore) { bestScore = score; best = el; }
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

  window.__mujianRemote = function (act) {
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
