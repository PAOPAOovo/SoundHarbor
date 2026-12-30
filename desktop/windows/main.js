const { app, BrowserWindow, ipcMain, dialog, Tray, Menu, screen, session, shell, nativeImage } = require('electron')
const { fork, spawn } = require('child_process')
const fs = require('fs')
const path = require('path')
const readline = require('readline')
const { HuaweiRPC } = require('./huawei-rpc')

const protectedStore = require('./protected-store')
const APP_VERSION = app.getVersion()
const appID = 'org.soundharbor.windows'
if (process.platform === 'win32') app.setAppUserModelId(appID)
const CONFIG_DIR = path.join(app.getPath('appData'), 'SoundHarbor Windows')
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
let isQuitting = false
let trayHintShown = false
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
    if (fs.existsSync(SESSIONS_FILE)) return Buffer.from(protectedStore.load(SESSIONS_FILE)).toString('base64')
  } catch {}
  return ''
}

function saveSessionsVault(base64Str) {
  try {
    ensureConfigDir()
    const raw = Buffer.from(base64Str, 'base64')
    const parsed = JSON.parse(raw.toString('utf8'))
    if (!parsed || !parsed.sessions || Object.keys(parsed.sessions).length === 0) {
      protectedStore.clear(SESSIONS_FILE)
      return
    }
    protectedStore.save(SESSIONS_FILE, raw.toString('utf8'))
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
  worker.stderr.resume()
  worker.stdin.on('error', () => {})
  const child = worker
  const disconnect = () => {
    if (worker !== child) return
    for (const [, p] of workerPending) p.reject(new Error('音源服务已断开'))
    workerPending.clear()
    worker = null
  }
  child.once('exit', disconnect)
  child.once('error', disconnect)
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
    const binPath = resourcePath('bin', 'huawei-source.exe')
    huawei = new HuaweiRPC(binPath, HUAWEI_FILE)
  }
  return huawei
}

function createMainWindow() {
  const icoPath = path.join(__dirname, 'assets', 'icon.ico')
  const pngPath = path.join(__dirname, 'assets', 'icon.png')
  const iconPath = (process.platform === 'win32' && fs.existsSync(icoPath)) ? icoPath : pngPath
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
      callback({ requestHeaders: details.requestHeaders })
    }
  )

  mainWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWin.webContents.on('will-navigate', event => event.preventDefault())
  mainWin.webContents.on('will-attach-webview', (event, preferences, params) => {
    let url
    try { url = new URL(params.src) } catch { event.preventDefault(); return }
    if (url.origin !== 'https://music.apple.com' && url.origin !== 'https://www.bilibili.com') {
      event.preventDefault()
      return
    }
    delete preferences.preload
    Object.assign(preferences, { nodeIntegration: false, contextIsolation: true, sandbox: true })
  })
  mainWin.webContents.on('did-attach-webview', (_event, contents) => {
    const apple = url => /^https:\/\/(?:[a-z0-9-]+\.)*apple\.com(?::443)?(?:\/|$)/i.test(url)
    const bili = url => /^https:\/\/(?:[a-z0-9-]+\.)*bilibili\.com(?::443)?(?:\/|$)/i.test(url)
    const allowNavigation = (event, url) => {
      if (!apple(url) && !bili(url)) event.preventDefault()
    }
    contents.on('will-navigate', allowNavigation)
    contents.on('will-redirect', allowNavigation)
    contents.setWindowOpenHandler(({ url }) => ({
      action: apple(url) ? 'allow' : 'deny',
      overrideBrowserWindowOptions: {
        width: 560, height: 680,
        webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
      },
    }))
  })

  mainWin.loadFile(path.join(__dirname, 'renderer', 'index.html'))
  if (process.platform === 'win32') {
    mainWin.once('ready-to-show', () => {
      const buttons = [['prev', '上一首'], ['toggle', '播放或暂停'], ['next', '下一首']]
      mainWin.setThumbarButtons(buttons.map(([action, tooltip]) => ({
        tooltip,
        icon: nativeImage.createFromPath(path.join(__dirname, 'assets', action + '.png')),
        click: () => mainWin?.webContents.send('tray:action', action),
      })))
    })
  }
  mainWin.on('close', e => {
    if (!isQuitting && tray) {
      e.preventDefault()
      mainWin.hide()
      if (process.platform === 'win32' && !trayHintShown) {
        trayHintShown = true
        try {
          tray.displayBalloon({
            title: '声屿 · SoundHarbor',
            content: '已最小化到系统托盘，点击右下角图标可恢复窗口或退出。',
            iconType: 'info',
          })
        } catch {}
      }
    }
  })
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
    const { x, y, width, height } = screen.getDisplayMatching(mainWin?.getBounds() || screen.getPrimaryDisplay().bounds).workArea
    const w = Math.min(720, Math.max(460, Math.round(width * 0.45)))
    const h = 76
    lyricsWin = new BrowserWindow({
      width: w,
      height: h,
      x: x + Math.round((width - w) / 2),
      y: y + height - h - 26,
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
    const icoPath = path.join(__dirname, 'assets', 'icon.ico')
    const pngPath = path.join(__dirname, 'assets', 'icon.png')
    let icon = null
    if (process.platform === 'win32' && fs.existsSync(icoPath)) {
      const candidate = nativeImage.createFromPath(icoPath)
      if (!candidate.isEmpty()) icon = candidate
    }
    if (!icon || icon.isEmpty()) {
      const fallback = nativeImage.createFromPath(pngPath)
      if (!fallback.isEmpty()) {
        icon = fallback.resize({ width: 16, height: 16, quality: 'best' })
      }
    }
    if (!icon || icon.isEmpty()) return

    tray = new Tray(icon)
    tray.setToolTip('声屿 · SoundHarbor')
    const restoreMain = () => {
      if (!mainWin) { createMainWindow(); return }
      if (mainWin.isMinimized()) mainWin.restore()
      mainWin.show()
      mainWin.focus()
    }
    const menu = Menu.buildFromTemplate([
      { label: '显示声屿主窗口', click: restoreMain },
      { label: '最小化到托盘', click: () => { if (mainWin && mainWin.isVisible()) mainWin.hide() } },
      { type: 'separator' },
      { label: '播放 / 暂停', click: () => mainWin?.webContents.send('tray:action', 'toggle') },
      { label: '上一首', click: () => mainWin?.webContents.send('tray:action', 'prev') },
      { label: '下一首', click: () => mainWin?.webContents.send('tray:action', 'next') },
      { type: 'separator' },
      { label: '显示 / 隐藏桌面歌词', click: () => mainWin?.webContents.send('tray:action', 'toggleLyrics') },
      { type: 'separator' },
      { label: '退出声屿', click: () => { isQuitting = true; app.quit() } },
    ])
    tray.setContextMenu(menu)
    tray.on('click', restoreMain)
    tray.on('double-click', restoreMain)
  } catch (err) {
    console.error('[tray] failed to create tray icon:', err)
  }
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
  isQuitting = true
  if (huawei) huawei.stop()
  if (worker) { try { worker.kill() } catch {} }
})

app.on('window-all-closed', () => {
  if (isQuitting) app.quit()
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

const { findUpdate, downloadUpdate } = require('./win-update')
let updateTask
let offeredUpdate

function isNSISInstall() {
  if (process.platform !== 'win32' || !app.isPackaged) return false
  const marker = path.join(process.resourcesPath, 'soundharbor-nsis.marker')
  try { return fs.readFileSync(marker, 'utf8') === appID }
  catch { return false }
}

async function checkWindowsUpdate() {
  offeredUpdate = await findUpdate(APP_VERSION)
  return {
    version: offeredUpdate?.version || null,
    current: APP_VERSION,
    installed: isNSISInstall(),
  }
}

ipcMain.handle('app:checkUpdate', async event => {
  if (event.sender !== mainWin?.webContents) return null
  return checkWindowsUpdate()
})

ipcMain.handle('app:installUpdate', async event => {
  if (event.sender !== mainWin?.webContents || updateTask) return false
  if (!isNSISInstall()) throw new Error('便携版请从发布页更新')
  const candidate = await findUpdate(APP_VERSION)
  if (!candidate || candidate.version !== offeredUpdate?.version) throw new Error('版本已变动，请重新检查')
  if (updateTask) return false

  updateTask = (async () => {
    const { response } = await dialog.showMessageBox(mainWin, {
      type: 'question',
      title: '更新声屿',
      message: '下载并安装声屿 ' + candidate.version + '？',
      detail: '下载并校验安装包后，声屿会关闭并安装更新。',
      buttons: ['更新', '稍后'],
      defaultId: 0,
      cancelId: 1,
    })
    if (response !== 0) return false
    const folder = path.join(app.getPath('userData'), 'windows-updates')
    const { installer, temporary } = await downloadUpdate(candidate, folder, percent => {
      mainWin?.webContents.send('app:updateProgress', percent)
    })
    try {
      const child = spawn(installer, ['/S', '--updated', '--force-run'], {
        detached: true, stdio: 'ignore', windowsHide: true,
      })
      await new Promise((resolve, reject) => {
        child.once('spawn', resolve)
        child.once('error', reject)
      })
      child.unref()
      app.quit()
      return true
    } catch (error) {
      fs.rmSync(temporary, { recursive: true, force: true })
      throw error
    }
  })()
  try { return await updateTask }
  finally { updateTask = null }
})

if (process.platform === 'win32' && app.isPackaged) {
  app.whenReady().then(() => {
    const announce = async () => {
      try {
        const info = await checkWindowsUpdate()
        if (info.version && info.installed) mainWin?.webContents.send('app:updateAvailable', info.version)
      } catch {}
    }
    setTimeout(announce, 12000).unref()
    setInterval(announce, 12 * 3600000).unref()
  })
}

ipcMain.handle('app:openExternal', async (_e, url) => {
  if (typeof url !== 'string') return false
  let target
  try { target = new URL(url) } catch { return false }
  const approved = ['github.com', 'music.apple.com', 'www.bilibili.com']
  if (target.protocol !== 'https:' || target.username || target.password || target.port || !approved.includes(target.hostname)) return false
  await shell.openExternal(target.href)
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
