/*
 * 暮见 · Electron 预加载脚本
 * 通过 contextBridge 向页面暴露最小能力：request（主进程代发 HTTP）与版本号
 */
const { contextBridge, ipcRenderer } = require('electron');

let version = '2.2.0';
for (const a of process.argv) {
  if (a.indexOf('--mujian-version=') === 0) version = a.slice('--mujian-version='.length);
}

contextBridge.exposeInMainWorld('mujianElectron', {
  version: version,
  request: function (method, url, body) {
    return ipcRenderer.invoke('mujian-request', { method: method, url: url, body: body || '' });
  },
});
