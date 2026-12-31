/*
 * 暮见 · 接口层（共享）
 * - 统一签名：md5(按 key 升序的 "k=v" 用 & 连接（跳过 sign 与空串值） + "&appKey=" + appKey)
 * - 多线路对冲：同时向最多 5 条候选线路发起请求，取最先成功者，并记住可用线路
 * - 传输层由宿主提供：Electron（preload 注入 window.mujianElectron）
 *                   Android（注入 AndroidBridge + window.__mujianNativeResult 回调）
 *                   iOS（注入 mujianIOS + window.__mujianNativeResult 回调，平台 platform='ios'）
 *                   浏览器（降级为 fetch，可能受 CORS 限制，仅供调试）
 */
(function () {
  'use strict';

  var COMMON = {
    appId: 'd6d520ea90904f1ba680ed6c9c9f9007',
    bundlerId: 'com.solvarinmedia.ts',
    cus1tom: 'cus3tom',
    deviceInfo: 'sdk_gphone64_arm64',
    osInfo: '16',
    otherParam: '1',
    source: '1001_default',
    udid: '617da52e-ae01-4fd0-bf44-939fa1e8a416',
    version: '1.4.2'
  };
  var VERSION_CODE = 1110;
  var PATCH_NUMBER = 0;
  var UA = 'Dart/3.1 (dart:io)';

  var POOL = [
    'https://yz260605.w24zlkhh.com',
    'https://yz260605.jpknq5ju.com',
    'https://yz260324.1g428310.com',
    'https://yz260605.bmnjl395.com',
    'https://yz260324.z2g1uoqy.com',
    'https://yz260324.c628uthq.com',
    'https://yz260324.nv153kfl.com',
    'https://cfvip.eiq9rzoe.com',
    'https://yz1006.trdxeo.com',
    'https://yz1006.cynrgu.com',
    'https://yz1006.jnwaph.com',
    'https://yz1018.qe7ecs6kj.com',
    'https://yz1018.jvih2xiud.com',
    'https://yz0320.ovdck4lv.com'
  ];

  var IS_ELECTRON = !!(window.mujianElectron && window.mujianElectron.request);
  var IS_ANDROID = typeof AndroidBridge !== 'undefined' && AndroidBridge && typeof AndroidBridge.request === 'function';
  // iOS 原生壳（WKWebView + WKScriptMessageHandler）：注入 window.mujianIOS.request(id, method, url, body)
  var IS_IOS = !!(window.mujianIOS && typeof window.mujianIOS.request === 'function');

  function appKey() {
    var c = window.MUJIAN_CONFIG || {};
    return c.appKey || '';
  }

  function strVal(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    return String(v);
  }

  function sign(params) {
    var keys = Object.keys(params).filter(function (k) {
      return k !== 'sign' && strVal(params[k]) !== '';
    }).sort();
    var joined = keys.map(function (k) { return k + '=' + strVal(params[k]); }).join('&') + '&appKey=' + appKey();
    return SparkMD5.hash(joined);
  }

  function uuid32() {
    var s = '';
    for (var i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16);
    // 第 13 位模拟 uuid v4 的 4（不影响签名，仅贴近原客户端格式）
    s = s.slice(0, 12) + '4' + s.slice(13);
    return s;
  }

  // ---------- 传输层 ----------

  var seq = 0;
  var pending = {};
  function b64ToText(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }
  window.__mujianNativeResult = function (id, status, b64) {
    var p = pending[id];
    if (!p) return;
    delete pending[id];
    if (!status || status <= 0) { p.reject(new Error('network')); return; }
    var text = '';
    try { text = b64ToText(b64 || ''); } catch (e) { text = ''; }
    p.resolve({ status: status, text: text, b64: b64 || '' });
  };
  function b64ToBytes(b64) {
    var bin = atob(b64 || '');
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function androidRequest(method, url, body) {
    return new Promise(function (resolve, reject) {
      var id = 'r' + (++seq) + '_' + Date.now();
      pending[id] = { resolve: resolve, reject: reject };
      try {
        AndroidBridge.request(id, method, url, body || '');
      } catch (e) {
        delete pending[id];
        reject(e);
      }
    });
  }

  function iosRequest(method, url, body) {
    return new Promise(function (resolve, reject) {
      var id = 'r' + (++seq) + '_' + Date.now();
      pending[id] = { resolve: resolve, reject: reject };
      try {
        window.mujianIOS.request(id, method, url, body || '');
      } catch (e) {
        delete pending[id];
        reject(e);
      }
    });
  }

  /** 底层请求：返回 {status, text} */
  function transport(method, url, body) {
    if (IS_ELECTRON) return window.mujianElectron.request(method, url, body || '');
    if (IS_IOS) return iosRequest(method, url, body);
    if (IS_ANDROID) return androidRequest(method, url, body);
    var opt = { method: method, headers: { 'User-Agent': UA, 'Accept-Encoding': 'identity' } };
    if (method === 'POST') {
      opt.headers['content-type'] = 'application/json; charset=utf-8';
      opt.body = body;
    }
    return fetch(url, opt).then(function (r) {
      return r.text().then(function (t) {
        if (!r.ok) throw new Error('http ' + r.status);
        return { status: r.status, text: t };
      });
    });
  }

  function goodHost() {
    try { return localStorage.getItem('mujian.goodHost') || ''; } catch (e) { return ''; }
  }
  function rememberHost(h) {
    try { localStorage.setItem('mujian.goodHost', h); } catch (e) {}
  }

  /** 服务端把并发 / 重复的同一请求判为「请求非法: 重复请求」 */
  function isDuplicateMsg(m) { return /重复请求|请求非法/.test(m || ''); }

  /** 多线路对冲 POST：优先单路打已验证线路，超时未果再并发对冲。
   *  每次尝试都单独生成 requestId 并重新签名，避免服务端把并发对冲判成「重复请求」 */
  function rawPost(path, baseBody) {
    var cands = [];
    var g = goodHost();
    var hasGood = !!(g && g.indexOf('http') === 0);
    if (hasGood) cands.push(g);
    for (var i = 0; i < POOL.length && cands.length < 5; i++) {
      if (cands.indexOf(POOL[i]) < 0) cands.push(POOL[i]);
    }
    function payloadFor() {
      var b = {};
      for (var k in baseBody) b[k] = baseBody[k];
      b.requestId = uuid32();
      b.sign = sign(b);
      return JSON.stringify(b);
    }
    function attempt() {
      return new Promise(function (resolve, reject) {
        var done = false, left = cands.length, launched = 0, timer = null, hedge = null, lastMsg = '';
        function finish(err, val) {
          if (done) return;
          done = true;
          if (timer) clearTimeout(timer);
          if (hedge) clearTimeout(hedge);
          if (err) reject(err); else resolve(val);
        }
        timer = setTimeout(function () { finish(new Error('线路连接超时，请重试')); }, 18000);
        function launch(h) {
          launched++;
          transport('POST', h + path, payloadFor()).then(function (res) {
            if (res && res.status >= 200 && res.status < 300) {
              var env = null;
              try { env = JSON.parse(res.text); } catch (e) {}
              if (env && env.result === true) {
                rememberHost(h);
                finish(null, res.text);
                return;
              }
              // 业务失败（含「重复请求」）不能当成最终结果，继续等其他线路
              var m = env && typeof env.msg === 'string' ? env.msg.trim() : '';
              if (m) {
                if (!isDuplicateMsg(m)) lastMsg = m;
                else if (!lastMsg) lastMsg = m;
              }
            }
          }).catch(function () {}).then(function () {
            left--;
            if (left <= 0 && launched >= cands.length) finish(new Error(lastMsg || '线路连接失败，请稍后重试'));
          });
        }
        if (hasGood) {
          launch(cands[0]);
          // 已验证线路 350ms 内没成功，再放出其余 4 路对冲
          hedge = setTimeout(function () {
            for (var k = 1; k < cands.length; k++) launch(cands[k]);
          }, 350);
        } else {
          for (var j = 0; j < cands.length; j++) launch(cands[j]);
        }
      });
    }
    function run(n) {
      return attempt().catch(function (err) {
        var msg = (err && err.message) || '';
        if (isDuplicateMsg(msg)) {
          // 全部线路都回了「重复请求 / 请求非法」：换新 requestId 稍后自动再试一次
          if (n < 2) {
            return new Promise(function (res) { setTimeout(res, 260); }).then(function () { return run(n + 1); });
          }
          throw new Error('服务繁忙，请稍后重试');
        }
        throw err;
      });
    }
    return run(1);
  }

  // ---------- 短剧内容全局隐藏（所有版本共用） ----------
  // 规则：频道 / 分类 / 专题名含「短剧」，或影片 flags（年份 / 类型 / 地区）里含「短剧」的一律过滤掉
  var HIDE_SHORT_DRAMA = true;
  function isShortDramaText(s) { return String(s || '').indexOf('短剧') >= 0; }
  function isShortDramaVod(v) { return !!v && typeof v === 'object' && isShortDramaText(v.flags); }
  function isShortDramaChan(c) { return !!c && typeof c === 'object' && (isShortDramaText(c.channelName) || isShortDramaText(c.name) || isShortDramaText(c.title)); }
  function dropShortVods(list) {
    if (!HIDE_SHORT_DRAMA || !list || typeof list.filter !== 'function') return list;
    return list.filter(function (v) { return !isShortDramaVod(v); });
  }
  function dropShortChans(list) {
    if (!HIDE_SHORT_DRAMA || !list || typeof list.filter !== 'function') return list;
    return list.filter(function (c) { return !isShortDramaChan(c); });
  }
  // 分页列表（搜索 / 频道 / 猜你喜欢）：过滤后若本页全空但还有下一页，直接停止翻页，避免空跑
  function cleanPaged(data) {
    if (!HIDE_SHORT_DRAMA || !data || typeof data !== 'object') return data;
    if (Array.isArray(data.items)) {
      var before = data.items.length;
      data.items = dropShortVods(data.items);
      if (before && !data.items.length) data.hasNext = false;
    }
    return data;
  }
  function hideShortDrama(path, data) {
    if (!HIDE_SHORT_DRAMA || !data || typeof data !== 'object') return data;
    switch (path) {
      case '/v2/api/home/header':
        if (data.channeList) data.channeList = dropShortChans(data.channeList);
        if (Array.isArray(data.hotKeywordList)) data.hotKeywordList = data.hotKeywordList.filter(function (k) { return !isShortDramaText(typeof k === 'string' ? k : (k && (k.keyword || k.name || k.word))); });
        break;
      case '/v2/api/home/firstScreen':
        if (data.hotVodList) data.hotVodList = dropShortVods(data.hotVodList);
        break;
      case '/v2/api/home/body':
        if (Array.isArray(data.vodTopicList)) {
          data.vodTopicList = data.vodTopicList.filter(function (t) { return t && !isShortDramaChan(t); }).map(function (t) {
            if (t && Array.isArray(t.vodList)) t.vodList = dropShortVods(t.vodList);
            return t;
          }).filter(function (t) { return t && (!Array.isArray(t.vodList) || t.vodList.length); });
        }
        break;
      case '/v2/api/channel/childListView':
        if (Array.isArray(data.childChannelList)) data.childChannelList = dropShortChans(data.childChannelList);
        break;
      case '/v1/api/search/getSearchFilter':
        if (Array.isArray(data.filterList)) {
          data.filterList = data.filterList.map(function (g) {
            if (g && Array.isArray(g.filterValueList)) g.filterValueList = g.filterValueList.filter(function (o) { return !isShortDramaChan(o); });
            return g;
          }).filter(function (g) { return g && (!Array.isArray(g.filterValueList) || g.filterValueList.length); });
        }
        break;
      case '/v1/api/search/init':
        if (Array.isArray(data.hotChannelList)) data.hotChannelList = dropShortChans(data.hotChannelList);
        if (Array.isArray(data.guessKeywordList)) data.guessKeywordList = data.guessKeywordList.filter(function (k) { return !isShortDramaText(k); });
        if (isShortDramaText(data.hotKeyword)) data.hotKeyword = '';
        break;
      case '/v1/api/search/search':
      case '/v1/api/search/queryNow':
      case '/v2/api/vodInfo/guessYouLike':
        cleanPaged(data);
        break;
    }
    return data;
  }

  /** 业务 POST：自动签名、解析信封，成功返回 data */
  function post(path, params) {
    var body = {};
    Object.keys(COMMON).forEach(function (k) { body[k] = COMMON[k]; });
    body.versionCode = VERSION_CODE;
    body.patchNumber = PATCH_NUMBER;
    body.requestId = uuid32();
    if (params) {
      Object.keys(params).forEach(function (k) { body[k] = params[k]; });
    }
    return rawPost(path, body).then(function (text) {
      var env;
      try { env = JSON.parse(text); } catch (e) { throw new Error('返回数据异常'); }
      if (env && env.result === true) {
        if (env.data !== undefined && env.data !== null) return hideShortDrama(path, env.data);
        if (env.data === null) return null;
      }
      var msg = ((env && env.msg) || '').trim();
      throw new Error(msg || '服务暂不可用');
    });
  }

  /** 拉取文本（m3u8 主清单等）：依次尝试可用线路与线路池 */
  function getText(url) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; reject(new Error('timeout')); } }, 12000);
      transport('GET', url, '').then(function (res) {
        if (done) return;
        done = true; clearTimeout(timer);
        if (res && res.text !== undefined) resolve(res.text); else reject(new Error('empty'));
      }).catch(function (e) {
        if (done) return;
        done = true; clearTimeout(timer); reject(e);
      });
    });
  }

  /** 拉取二进制（视频分片等），返回 Uint8Array；Android 的 hls.js 自定义 loader 会用到 */
  function getBinary(url) {
    return transport('GET', url, '').then(function (res) {
      if (!res || !res.status || res.status < 200 || res.status >= 300) throw new Error('http');
      if (res.b64 !== undefined) return b64ToBytes(res.b64);
      if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(res.text || '');
      throw new Error('no data');
    });
  }

  // ---------- HLS 主清单选路（避开 macOS / 部分 WebView 解不了的 HEVC，优先 H.264 最高画质） ----------

  function parseAttrs(line) {
    var out = {};
    var re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g, m;
    while ((m = re.exec(line))) {
      var v = m[2];
      if (v.charAt(0) === '"') v = v.slice(1, -1);
      out[m[1]] = v;
    }
    return out;
  }

  /** 若地址是 HLS 主清单（含 EXT-X-STREAM-INF），挑出首选一路的地址；已是媒体清单或失败则原样返回 */
  function preferH264(url) {
    return getText(url).then(function (text) {
      if (!text || text.indexOf('#EXT-X-STREAM-INF') < 0) return url;
      var base = url;
      var lines = text.split(/\r?\n/);
      var best = null, cur = null;
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (!line) continue;
        if (line.indexOf('#EXT-X-STREAM-INF:') === 0) {
          cur = parseAttrs(line.slice('#EXT-X-STREAM-INF:'.length));
        } else if (line.charAt(0) !== '#' && cur) {
          var codecs = String(cur.CODECS || '').toLowerCase();
          var bad = ['hvc1', 'hev1', 'dvh1', 'dvhe', 'dva1', 'dvav'].some(function (x) { return codecs.indexOf(x) >= 0; });
          if (!bad) {
            var res = String(cur.RESOLUTION || '0x0').toLowerCase().split('x');
            var area = (parseInt(res[0], 10) || 0) * (parseInt(res[1], 10) || 0);
            var bw = parseInt(cur.BANDWIDTH, 10) || 0;
            if (!best || area > best.area || (area === best.area && bw > best.bw)) {
              var abs;
              try { abs = new URL(line, base).href; } catch (e) { abs = null; }
              if (abs) best = { area: area, bw: bw, url: abs };
            }
          }
          cur = null;
        }
      }
      return best ? best.url : url;
    }).catch(function () { return url; });
  }

  // ---------- 业务接口 ----------

  function queryNow(conditions, sortType, nextVal, count) {
    var q = '';
    if (conditions && conditions.length) q = JSON.stringify(conditions);
    // 空串字段照常放进 body（与原客户端一致），签名时自动跳过空值
    return post('/v1/api/search/queryNow', {
      nextCount: count || 21,
      nextVal: nextVal || '',
      queryValueJson: q,
      sortType: sortType === undefined || sortType === null ? '' : String(sortType)
    });
  }

  window.Api = {
    platform: IS_ELECTRON ? 'electron' : (IS_IOS ? 'ios' : (IS_ANDROID ? 'android' : 'web')),
    homeHeader: function () { return post('/v2/api/home/header'); },
    firstScreen: function () { return post('/v2/api/home/firstScreen'); },
    homeBody: function () { return post('/v2/api/home/body'); },
    childList: function (channelId) { return post('/v2/api/channel/childListView', { channelId: channelId }); },
    searchFilter: function (channelId) { return post('/v1/api/search/getSearchFilter', { channelId: channelId || '' }); },
    searchInit: function () { return post('/v1/api/search/init'); },
    search: function (keyword, pageNo, pageSize) { return post('/v1/api/search/search', { keyword: keyword, pageNo: pageNo, pageSize: pageSize || 21 }); },
    queryNow: queryNow,
    vodDetail: function (vodId) { return post('/v2/api/vodInfo/index', { vodId: vodId }); },
    epDetail: function (vodEpId) { return post('/v2/api/vodInfo/epDetail', { vodEpId: vodEpId }); },
    playUrl: function (epId, resolution) { return post('/v2/api/vodInfo/playUrl', { epId: epId, vodResolution: resolution }); },
    guessYouLike: function (vodId, nextVal, count) { return post('/v2/api/vodInfo/guessYouLike', { vodId: vodId, nextCount: count || 12, nextVal: nextVal || '' }); },
    preferH264: preferH264,
    getText: getText,
    getBinary: getBinary
  };
})();
