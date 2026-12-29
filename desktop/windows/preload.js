const { contextBridge, ipcRenderer } = require('electron')

if (process.platform === 'win32') {
  window.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('app')) document.documentElement.classList.add('integrated-titlebar')
  }, { once: true })
}

contextBridge.exposeInMainWorld('harbor', {
  request: (payload) => ipcRenderer.invoke('catalog:request', payload),
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: (data) => ipcRenderer.invoke('state:save', data),
  setImmersiveTitlebar: (active) => ipcRenderer.send('window:immersive', active),
  updateLyricsOverlay: (payload) => ipcRenderer.invoke('lyrics:overlay', payload),
  onLyricsUpdate: (cb) => ipcRenderer.on('lyrics:update', (_e, data) => cb(data)),
  onTrayAction: (cb) => ipcRenderer.on('tray:action', (_e, action) => cb(action)),
  getCacheSize: () => ipcRenderer.invoke('cache:size'),
  clearCache: () => ipcRenderer.invoke('cache:clear'),
  getVersion: () => ipcRenderer.invoke('app:version'),
  installUpdate: () => ipcRenderer.invoke('app:installUpdate'),
  onUpdateProgress: cb => ipcRenderer.on('app:updateProgress', (_e, percent) => cb(percent)),
  onUpdateAvailable: cb => ipcRenderer.on('app:updateAvailable', (_e, version) => cb(version)),
  checkUpdate: () => ipcRenderer.invoke('app:checkUpdate'),
  openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),
  setBiliCookies: (cookies) => ipcRenderer.invoke('bili:setCookies', cookies),
})
