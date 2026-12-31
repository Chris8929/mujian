/*
 * 暮见 · Electron 桌面壳（Windows / Linux / macOS 通用）
 * - 渲染层只负责界面（web/），网络请求经主进程发出（避免 CORS，统一 UA / 防 gzip 超时）
 * - 主进程用 Node 原生 https 模块，不依赖任何第三方运行时
 */
const { app, BrowserWindow, ipcMain, Menu, shell, protocol, session } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const crypto = require('crypto');
const https = require('https');
const http = require('http');

const APP_NAME = '暮见';
const DEV = !app.isPackaged;

app.setName(APP_NAME);

// 图片磁盘缓存自定义协议：http(s) 图片请求由 webRequest 改写成 mjimg://i/<base64url(原URL)>，
// 再由 protocol.handle 先读本地磁盘缓存、未命中才联网下载落盘
protocol.registerSchemesAsPrivileged([
  { scheme: 'mjimg', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, bypassCSP: true, stream: true } },
]);

let win = null;

function webDir() {
  // 打包后：resources/app/web；开发时：../web
  const packed = path.join(__dirname, 'web');
  if (fs.existsSync(path.join(packed, 'index.html'))) return packed;
  return path.join(__dirname, '..', 'web');
}

function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1000,
    minHeight: 680,
    backgroundColor: '#0a1424',
    title: APP_NAME,
    autoHideMenuBar: true,
    show: false,
    icon: path.join(webDir(), 'assets', 'logo.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // 海报来自第三方 CDN，播放走 hls.js 拉分片：关闭同源限制以免被 CORS 拦截
      webSecurity: false,
      additionalArguments: ['--mujian-version=' + app.getVersion()],
    },
  });
  win.once('ready-to-show', () => win.show());
  // 调试挂钩：MUJIAN_HASH="play=513267" / "vod=513267" / "section=mine"，正常启动不生效
  const dbgHash = process.env.MUJIAN_HASH || '';
  win.loadFile(path.join(webDir(), 'index.html'), dbgHash ? { hash: dbgHash } : undefined);
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.on('closed', () => { win = null; });
}

/** 主进程 HTTP 请求：返回 { status, text }，网络错误返回 { status: 0, text: '' } */
function doRequest(method, url, body) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(url); } catch (e) { resolve({ status: 0, text: '' }); return; }
    const mod = u.protocol === 'http:' ? http : https;
    const headers = {
      'User-Agent': 'Dart/3.1 (dart:io)',
      'Accept-Encoding': 'identity',
      'Accept': '*/*',
    };
    let payload = null;
    if (method === 'POST') {
      payload = Buffer.from(body || '', 'utf8');
      headers['content-type'] = 'application/json; charset=utf-8';
      headers['content-length'] = payload.length;
    }
    const req = mod.request({
      protocol: u.protocol,
      hostname: u.hostname,
      port: u.port || (u.protocol === 'http:' ? 80 : 443),
      path: u.pathname + u.search,
      method: method,
      headers: headers,
      timeout: 15000,
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        // 服务端一般带 content-type: application/json; charset=utf-8，直接按 utf-8 解
        resolve({ status: res.statusCode || 0, text: buf.toString('utf8') });
      });
    });
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, text: '' }); });
    req.on('error', () => resolve({ status: 0, text: '' }));
    if (payload) req.write(payload);
    req.end();
  });
}

ipcMain.handle('mujian-request', async (_evt, args) => {
  const method = (args && args.method) === 'POST' ? 'POST' : 'GET';
  const url = args && args.url;
  const body = (args && args.body) || '';
  if (!url || !/^https?:\/\//i.test(url)) return { status: 0, text: '' };
  return doRequest(method, url, body);
});

// ---------- 图片磁盘缓存（300MB 上限，LRU 淘汰）----------
// 目录：userData/imgcache；文件名 = md5(url) + 原扩展名；mtime 即最近使用时间
const IMG_CACHE_MAX = 300 * 1024 * 1024;
const IMG_CACHE_TRIM = 240 * 1024 * 1024;
const IMG_ENTRY_MAX = 30 * 1024 * 1024;
let imgTotal = -1;
let imgTrimming = false;

function imgCacheDir() {
  const d = path.join(app.getPath('userData'), 'imgcache');
  try { fs.mkdirSync(d, { recursive: true }); } catch (e) {}
  return d;
}

function looksImageUrl(url) {
  if (!/^https?:\/\//i.test(url || '')) return false;
  const p = url.split('#')[0].split('?')[0].toLowerCase();
  return p.endsWith('.webp') || p.endsWith('.jpg') || p.endsWith('.jpeg') || p.endsWith('.png') ||
    p.endsWith('.gif') || p.endsWith('.bmp') || p.endsWith('.avif');
}

function imgExtOf(url) {
  try {
    const p = new URL(url).pathname;
    const m = /\.([a-z0-9]{2,5})$/i.exec(p);
    if (m) return '.' + m[1].toLowerCase();
  } catch (e) {}
  return '.img';
}

function imgFileFor(url) {
  const key = crypto.createHash('md5').update(url, 'utf8').digest('hex');
  return path.join(imgCacheDir(), key + imgExtOf(url));
}

function imgMimeOf(name) {
  const n = String(name || '').toLowerCase();
  if (n.endsWith('.webp')) return 'image/webp';
  if (n.endsWith('.png')) return 'image/png';
  if (n.endsWith('.gif')) return 'image/gif';
  if (n.endsWith('.bmp')) return 'image/bmp';
  if (n.endsWith('.avif')) return 'image/avif';
  return 'image/jpeg';
}

function imgRescan() {
  let sum = 0;
  try {
    const dir = imgCacheDir();
    for (const n of fs.readdirSync(dir)) {
      const p = path.join(dir, n);
      let st;
      try { st = fs.statSync(p); } catch (e) { continue; }
      if (!st.isFile()) continue;
      if (n.endsWith('.tmp')) { try { fs.unlinkSync(p); } catch (e) {} continue; }
      sum += st.size;
    }
  } catch (e) {}
  imgTotal = sum;
}

function imgTrim() {
  if (imgTrimming) return;
  imgTrimming = true;
  try {
    if (imgTotal < 0) imgRescan();
    if (imgTotal <= IMG_CACHE_MAX) return;
    const dir = imgCacheDir();
    const list = [];
    for (const n of fs.readdirSync(dir)) {
      if (n.endsWith('.tmp')) continue;
      const p = path.join(dir, n);
      let st;
      try { st = fs.statSync(p); } catch (e) { continue; }
      if (st.isFile()) list.push({ p: p, t: st.mtimeMs, s: st.size });
    }
    list.sort((a, b) => a.t - b.t);
    let sum = imgTotal;
    for (const it of list) {
      if (sum <= IMG_CACHE_TRIM) break;
      try { fs.unlinkSync(it.p); sum -= it.s; } catch (e) {}
    }
    imgTotal = sum;
  } catch (e) {} finally {
    imgTrimming = false;
  }
}

/** 下载图片到内存（不经过 Electron session，避免被 webRequest 再次重定向）；失败回调 null */
function imgDownload(url, redirectsLeft, cb) {
  let u;
  try { u = new URL(url); } catch (e) { cb(null); return; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') { cb(null); return; }
  const mod = u.protocol === 'http:' ? http : https;
  let settled = false;
  const finish = (buf) => { if (settled) return; settled = true; cb(buf); };
  let req;
  try {
    req = mod.request({
      protocol: u.protocol,
      hostname: u.hostname,
      port: u.port || (u.protocol === 'http:' ? 80 : 443),
      path: u.pathname + u.search,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept': 'image/webp,image/apng,image/*,*/*;q=0.8',
        'Accept-Encoding': 'identity',
      },
    }, (res) => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location && redirectsLeft > 0) {
        res.resume();
        let next = '';
        try { next = new URL(res.headers.location, url).toString(); } catch (e) {}
        if (!next) { finish(null); return; }
        imgDownload(next, redirectsLeft - 1, finish);
        return;
      }
      if (code !== 200) { res.resume(); finish(null); return; }
      const ct = String(res.headers['content-type'] || '').toLowerCase();
      if (ct && !ct.startsWith('image/') && ct !== 'application/octet-stream') { res.resume(); finish(null); return; }
      const chunks = [];
      let len = 0;
      let aborted = false;
      res.on('data', (c) => {
        if (aborted) return;
        len += c.length;
        if (len > IMG_ENTRY_MAX) { aborted = true; try { req.destroy(); } catch (e) {} finish(null); return; }
        chunks.push(c);
      });
      res.on('end', () => { if (!aborted) finish(Buffer.concat(chunks)); });
      res.on('error', () => finish(null));
    });
  } catch (e) { finish(null); return; }
  req.setTimeout(12000, () => { try { req.destroy(); } catch (e) {} finish(null); });
  req.on('error', () => finish(null));
  req.end();
}

function imgOkResponse(buf, mime) {
  return new Response(buf, {
    status: 200,
    headers: {
      'Content-Type': mime,
      'Content-Length': String(buf.length),
      'Cache-Control': 'max-age=2592000',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

function imgFailResponse() {
  return new Response('', {
    status: 502,
    headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' },
  });
}

async function handleImgRequest(request) {
  let orig = '';
  try {
    const raw = String(request.url || '').replace(/^mjimg:\/\/[^/]+\//, '');
    orig = Buffer.from(decodeURIComponent(raw), 'base64url').toString('utf8');
  } catch (e) {}
  if (!/^https?:\/\//i.test(orig)) return new Response('', { status: 400 });
  const f = imgFileFor(orig);
  // 1) 命中缓存：读盘返回
  try {
    const st = await fsp.stat(f);
    if (st.isFile() && st.size > 0) {
      const now = new Date();
      fsp.utimes(f, now, now).catch(() => {});
      const buf = await fsp.readFile(f);
      return imgOkResponse(buf, imgMimeOf(f));
    }
  } catch (e) {}
  // 2) 未命中：联网下载，成功后落盘（失败不缓存）
  const buf = await new Promise((resolve) => imgDownload(orig, 4, resolve));
  if (buf && buf.length) {
    try {
      const tmp = f + '.' + Date.now() + '.tmp';
      await fsp.writeFile(tmp, buf);
      try { fs.unlinkSync(f); } catch (e) {}
      fs.renameSync(tmp, f);
      if (imgTotal >= 0) {
        imgTotal += buf.length;
        if (imgTotal > IMG_CACHE_MAX) imgTrim();
      }
      return imgOkResponse(buf, imgMimeOf(f));
    } catch (e) {
      return imgFailResponse();
    }
  }
  return imgFailResponse();
}

function registerImageCache() {
  try {
    imgRescan();
    imgTrim();
    const ses = session.defaultSession;
    ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, cb) => {
      try {
        if (details.resourceType === 'image' || looksImageUrl(details.url)) {
          cb({ redirectURL: 'mjimg://i/' + Buffer.from(details.url, 'utf8').toString('base64url') });
          return;
        }
      } catch (e) {}
      cb({});
    });
    protocol.handle('mjimg', (req) => handleImgRequest(req));
  } catch (e) {
    console.error('[mujian] image cache init failed', e);
  }
}

function buildMenu() {
  const template = [
    {
      label: APP_NAME,
      submenu: [
        { role: 'about', label: '关于 ' + APP_NAME },
        { type: 'separator' },
        { role: 'hide', label: '隐藏 ' + APP_NAME },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '全部显示' },
        { type: 'separator' },
        { role: 'quit', label: '退出 ' + APP_NAME },
      ],
    },
    { label: '编辑', submenu: [{ role: 'undo', label: '撤销' }, { role: 'redo', label: '重做' }, { type: 'separator' }, { role: 'cut', label: '剪切' }, { role: 'copy', label: '复制' }, { role: 'paste', label: '粘贴' }, { role: 'selectAll', label: '全选' }] },
    { label: '视图', submenu: [{ role: 'reload', label: '重新加载' }, { role: 'togglefullscreen', label: '切换全屏' }, { role: 'toggleDevTools', label: '开发者工具' }] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    registerImageCache();
    buildMenu();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
