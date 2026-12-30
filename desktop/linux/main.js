const { app, BrowserWindow, ipcMain, Tray, Menu, screen, session, shell, nativeImage } = require('electron')
const { fork } = require('child_process')
const fs = require('fs')
const path = require('path')
const readline = require('readline')
const { HuaweiRPC } = require('./huawei-rpc')

const APP_VERSION = app.getVersion()
const CONFIG_DIR = path.join(app.getPath('appData'), 'SoundHarbor')
const SESSIONS_FILE = path.join(CONFIG_DIR, 'sessions-v1.dat')
const HUAWEI_FILE = path.join(CONFIG_DIR, 'huawei-v1.dat')
const STATE_FILE = path.join(CONFIG_DIR, 'state-v1.json')

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

let mainWin = null
let lyricsWin = null
let tray = null
let worker = null
let workerSeq = 0
const workerPending = new Map()
let huawei = null

function ensureConfigDir() {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 })
}

function resourcePath(...parts) {
  if (app.isPackaged) return path.join(process.resourcesPath, ...parts)
  return path.join(__dirname, ...parts)
}

function readSessionsVault() {
  try {
    if (fs.existsSync(SESSIONS_FILE)) return fs.readFileSync(SESSIONS_FILE).toString('base64')
  } catch {}
  return ''
}

function saveSessionsVault(base64Str) {
  try {
    ensureConfigDir()
    const raw = Buffer.from(base64Str, 'base64')
    const parsed = JSON.parse(raw.toString('utf8'))
    if (!parsed || !parsed.sessions || Object.keys(parsed.sessions).length === 0) {
      if (fs.existsSync(SESSIONS_FILE)) fs.unlinkSync(SESSIONS_FILE)
      return
    }
    fs.writeFileSync(SESSIONS_FILE, raw, { mode: 0o600 })
    try { fs.chmodSync(SESSIONS_FILE, 0o600) } catch {}
  } catch {}
}

function startCatalogWorker() {
  const scriptPath = app.isPackaged
    ? path.join(process.resourcesPath, 'bin', 'catalog.cjs')
    : path.join(__dirname, 'bin', 'catalog.cjs')

  worker = fork(scriptPath, [], {
    stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
    silent: true,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  })
  const rl = readline.createInterface({ input: worker.stdout })
  rl.on('line', line => {
    let msg
    try { msg = JSON.parse(line) } catch { return }
    if (msg.vault && !msg.id) {
      saveSessionsVault(msg.vault)
      return
    }
    if (msg.id != null && workerPending.has(msg.id)) {
      const p = workerPending.get(msg.id)
      workerPending.delete(msg.id)
      if (msg.error) p.reject(new Error(msg.error))
      else p.resolve(msg)
    }
  })
  worker.on('exit', () => {
    for (const [, p] of workerPending) p.reject(new Error('音源服务已断开'))
    workerPending.clear()
    worker = null
  })
  const initialVault = readSessionsVault()
  callCatalog('netease', 'initialize', initialVault).catch(() => {})
}

function callCatalog(source, op, arg = '', offset = 0, quality = 'exhigh') {
  if (!worker) startCatalogWorker()
  workerSeq += 1
  const id = workerSeq
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (workerPending.has(id)) {
        workerPending.delete(id)
        reject(new Error('平台请求超时，请检查网络后重试'))
      }
    }, 28000)
    workerPending.set(id, {
      resolve: v => { clearTimeout(timer); resolve(v) },
      reject: e => { clearTimeout(timer); reject(e) },
    })
    try {
      worker.stdin.write(JSON.stringify({ id, source, op, arg, offset, quality }) + '\n')
    } catch (err) {
      clearTimeout(timer)
      workerPending.delete(id)
      reject(err)
    }
  })
}

function getHuawei() {
  if (!huawei) {
    const binPath = app.isPackaged
      ? path.join(process.resourcesPath, 'bin', 'huawei-source')
      : path.join(__dirname, 'bin', 'huawei-source-linux-amd64')
    huawei = new HuaweiRPC(binPath, HUAWEI_FILE)
  }
  return huawei
}

function createMainWindow() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png')
  mainWin = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 960,
    minHeight: 640,
    title: '声屿 · SoundHarbor',
    icon: iconPath,
    backgroundColor: '#faf9f7',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      webSecurity: true,
    },
  })

  // Inject Referer/User-Agent headers for Bilibili DASH audio & covers so HTML5 <audio> plays cleanly
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['*://*.bilivideo.com/*', '*://*.bilivideo.cn/*', '*://*.akamaized.net/*', '*://*.hdslb.com/*'] },
    (details, callback) => {
      details.requestHeaders['Referer'] = 'https://www.bilibili.com/'
      details.requestHeaders['User-Agent'] = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
      callback({ requestHeaders: details.requestHeaders })
    }
  )

  mainWin.loadFile(path.join(__dirname, 'renderer', 'index.html'))
  mainWin.on('closed', () => {
    mainWin = null
    if (lyricsWin && !lyricsWin.isDestroyed()) lyricsWin.close()
  })
}

function ensureLyricsOverlay(show) {
  if (!show) {
    if (lyricsWin && !lyricsWin.isDestroyed()) lyricsWin.hide()
    return
  }
  if (!lyricsWin || lyricsWin.isDestroyed()) {
    const { width, height } = screen.getPrimaryDisplay().workAreaSize
    const w = Math.min(720, Math.max(460, Math.round(width * 0.45)))
    const h = 76
    lyricsWin = new BrowserWindow({
      width: w,
      height: h,
      x: Math.round((width - w) / 2),
      y: height - h - 26,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      hasShadow: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, 'preload.js'),
      },
    })
    lyricsWin.loadFile(path.join(__dirname, 'renderer', 'lyrics-overlay.html'))
  }
  lyricsWin.showInactive()
}

function setupTray() {
  try {
    const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png')).resize({ width: 20, height: 20 })
    tray = new Tray(icon)
    tray.setToolTip('声屿 · SoundHarbor')
    const menu = Menu.buildFromTemplate([
      { label: '显示声屿主窗口', click: () => { if (mainWin) { mainWin.show(); mainWin.focus() } } },
      { type: 'separator' },
      { label: '播放 / 暂停', click: () => mainWin?.webContents.send('tray:action', 'toggle') },
      { label: '上一首', click: () => mainWin?.webContents.send('tray:action', 'prev') },
      { label: '下一首', click: () => mainWin?.webContents.send('tray:action', 'next') },
      { type: 'separator' },
      { label: '显示 / 隐藏桌面歌词', click: () => mainWin?.webContents.send('tray:action', 'toggleLyrics') },
      { type: 'separator' },
      { label: '退出声屿', click: () => app.quit() },
    ])
    tray.setContextMenu(menu)
    tray.on('click', () => { if (mainWin) { mainWin.show(); mainWin.focus() } })
  } catch {}
}

app.on('second-instance', () => {
  if (mainWin) {
    if (mainWin.isMinimized()) mainWin.restore()
    mainWin.show()
    mainWin.focus()
  }
})

app.whenReady().then(() => {
  ensureConfigDir()
  startCatalogWorker()
  createMainWindow()
  setupTray()
})

app.on('before-quit', () => {
  if (huawei) huawei.stop()
  if (worker) { try { worker.kill() } catch {} }
})

app.on('window-all-closed', () => {
  app.quit()
})

// IPC Handlers
ipcMain.handle('catalog:request', async (_e, { source, op, arg, offset, quality, cursor, track }) => {
  if (source === 'huawei') {
    const hw = getHuawei()
    if (op === 'start') {
      const profile = await hw.start()
      return { profile, enabled: true }
    }
    if (op === 'stop') {
      hw.stop()
      return { enabled: false }
    }
    if (op === 'login') {
      return await hw.login()
    }
    return await hw.request(op, arg, { offset, cursor, quality, track })
  }
  return await callCatalog(source, op, arg || '', offset || 0, quality || 'exhigh')
})

ipcMain.handle('state:load', async () => {
  try {
    if (fs.existsSync(STATE_FILE)) return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
  } catch {}
  return {}
})

ipcMain.handle('state:save', async (_e, data) => {
  try {
    ensureConfigDir()
    fs.writeFileSync(STATE_FILE, JSON.stringify(data), { mode: 0o600 })
    try { fs.chmodSync(STATE_FILE, 0o600) } catch {}
    return true
  } catch { return false }
})

ipcMain.on('overlay:action', (_e, action) => {
  if (['toggle', 'prev', 'next', 'toggleLyrics'].includes(action)) {
    mainWin?.webContents.send('tray:action', action)
  }
})
ipcMain.handle('lyrics:overlay', async (_e, { enabled, text, sub, playing }) => {
  ensureLyricsOverlay(Boolean(enabled))
  if (enabled && lyricsWin && !lyricsWin.isDestroyed()) {
    lyricsWin.webContents.send('lyrics:update', { text: text || '', sub: sub || '', playing: Boolean(playing) })
  }
  return true
})

ipcMain.handle('cache:size', async () => {
  try {
    const bytes = await session.defaultSession.getCacheSize()
    return bytes
  } catch { return 0 }
})

ipcMain.handle('cache:clear', async () => {
  try {
    await session.defaultSession.clearCache()
    return true
  } catch { return false }
})

ipcMain.handle('app:version', () => APP_VERSION)

ipcMain.handle('app:checkUpdate', async () => {
  try {
    const res = await fetch('https://api.github.com/repos/PAOPAOovo/SoundHarbor/releases/latest', {
      headers: { 'User-Agent': 'SoundHarbor-Linux/' + APP_VERSION },
    })
    if (!res.ok) return null
    const data = await res.json()
    const tag = String(data.tag_name || '').replace(/^v/i, '')
    return { version: tag, current: APP_VERSION, htmlUrl: data.html_url || 'https://github.com/PAOPAOovo/SoundHarbor/releases', notes: data.body || '' }
  } catch { return null }
})

ipcMain.handle('app:openExternal', async (_e, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) await shell.openExternal(url)
  return true
})

ipcMain.handle('bili:setCookies', async (_e, cookies) => {
  if (!cookies || typeof cookies !== 'object') return false
  for (const [name, value] of Object.entries(cookies)) {
    if (!value) continue
    try {
      await session.defaultSession.cookies.set({
        url: 'https://www.bilibili.com',
        domain: '.bilibili.com',
        path: '/',
        name,
        value: String(value),
        secure: true,
      })
    } catch {}
  }
  return true
})

const aiAssistant = require('./ai-assistant')
ipcMain.handle('ai:test', async (_e, config) => aiAssistant.testConnection(config))
ipcMain.handle('ai:parseBili', async (_e, { title, album, config }) => aiAssistant.parseBiliTrack(title, album, config))
ipcMain.handle('ai:moodQueries', async (_e, { note, topArtists, presetTitle, config }) => aiAssistant.recommendMoodQueries(note, topArtists, presetTitle, config))
