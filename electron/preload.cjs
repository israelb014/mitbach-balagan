const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mbNative', {
  isElectron: true,
  checkForUpdates: () => ipcRenderer.send('upd:check'),
  downloadUpdate: () => ipcRenderer.send('upd:download'),
  installUpdate: () => ipcRenderer.send('upd:install'),
  toggleFullscreen: () => ipcRenderer.send('win:fullscreen'),
  onUpdateAvailable: (cb) => ipcRenderer.on('upd:available', (_e, v) => cb(v)),
  onUpdateProgress: (cb) => ipcRenderer.on('upd:progress', (_e, p) => cb(p)),
  onUpdateDownloaded: (cb) => ipcRenderer.on('upd:downloaded', () => cb()),
  onUpdateError: (cb) => ipcRenderer.on('upd:error', (_e, m) => cb(m)),
});
