/*
 * 幕间 · Electron 桌面壳（Windows / Linux / macOS 通用）
 * - 渲染层只负责界面（web/），网络请求经主进程发出（避免 CORS，统一 UA / 防 gzip 超时）
 * - 主进程用 Node 原生 https 模块，不依赖任何第三方运行时
 */
const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const http = require('http');

const APP_NAME = '幕间';
const DEV = !app.isPackaged;

app.setName(APP_NAME);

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
    buildMenu();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
