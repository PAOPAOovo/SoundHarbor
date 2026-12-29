const { spawn } = require('child_process')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { BrowserWindow } = require('electron')
const protectedStore = require('./protected-store')

const PERMITTED_DOMAINS = new Set([
  'oauth-login.platform.hicloud.com',
  'oauth-login.cloud.huawei.com',
  'oauth-login1.cloud.huawei.com',
  'id1.cloud.huawei.com',
  'account.huawei.com',
  'consumer.huawei.com',
])

const ALLOWED_RES_HOSTS = ['dbankcdn.cn', 'tingmall.com', 'kuke.com']

function safeResource(raw) {
  if (typeof raw !== 'string' || !raw) return null
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    const host = u.hostname.toLowerCase()
    if (!ALLOWED_RES_HOSTS.some(h => host === h || host.endsWith('.' + h))) return null
    u.protocol = 'https:'
    return u.toString()
  } catch {
    return null
  }
}

function readTrack(v) {
  if (!v || !v.id || !v.title) return null
  const artists = Array.isArray(v.artists) ? v.artists.map(a => a && a.name).filter(Boolean).join(' / ') : ''
  return {
    id: String(v.id),
    source: 'huawei',
    title: String(v.title),
    artist: artists || '未知歌手',
    album: v.album && v.album.title ? String(v.album.title) : '',
    cover: safeResource(v.coverUrl),
    duration: typeof v.durationSeconds === 'number' ? v.durationSeconds : undefined,
  }
}

class HuaweiVault {
  constructor(filePath) {
    this.filePath = filePath
    this.entries = {}
    this.revision = 0
    this.staged = null
    this.writeToken = null
  }
  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(protectedStore.load(this.filePath))
        this.entries = parsed.entries || {}
        this.revision = Number(parsed.revision || 0)
      }
    } catch {
      this.entries = {}
      this.revision = 0
    }
  }
  startWrite() {
    this.staged = { ...this.entries }
    this.writeToken = crypto.randomUUID()
    return this.writeToken
  }
  commit() {
    if (!this.staged) return
    const revision = this.revision + 1
    protectedStore.save(this.filePath, JSON.stringify({ entries: this.staged, revision }))
    this.entries = this.staged
    this.revision = revision
    this.cancel()
  }
  cancel() {
    this.staged = null
    this.writeToken = null
  }
  clear() {
    this.entries = {}
    this.revision = 0
    this.staged = null
    this.writeToken = null
    protectedStore.clear(this.filePath)
  }
  serve(method, p = {}) {
    const store = this.staged || this.entries
    if (method === 'host.session.get') {
      const k = String(p.key || '')
      const exists = Object.prototype.hasOwnProperty.call(store, k)
      return { exists, value: exists ? store[k] : '', revision: this.revision }
    }
    if (method === 'host.session.list') {
      return { keys: Object.keys(store), revision: this.revision }
    }
    if (['host.session.set', 'host.session.delete'].includes(method)) {
      if (!this.staged || !this.writeToken || p.writeToken !== this.writeToken) {
        throw new Error('会话授权无效')
      }
      const key = String(p.key || '')
      if (!key || key.length > 128 || ['__proto__', 'constructor', 'prototype'].includes(key)) {
        throw new Error('会话键无效')
      }
      if (method === 'host.session.set') {
        const value = String(p.value || '')
        if (Buffer.byteLength(value, 'base64') > 1048576) throw new Error('会话内容超出限制')
        this.staged[key] = value
      } else delete this.staged[key]
      return { revision: this.revision + 1 }
    }
    throw new Error('Unsupported session method: ' + method)
  }
}

class HuaweiRPC {
  constructor(binPath, vaultPath) {
    this.binPath = binPath
    this.vault = new HuaweiVault(vaultPath)
    this.proc = null
    this.buf = Buffer.alloc(0)
    this.seq = 0
    this.pending = new Map()
    this.ready = false
    this.signedIn = false
    this.attemptId = null
    this.authWin = null
    this.authResolve = null
  }

  frame(obj) {
    const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...obj }), 'utf8')
    const head = Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'utf8')
    return Buffer.concat([head, body])
  }

  send(obj) {
    if (!this.proc || !this.proc.stdin || this.proc.killed) throw new Error('华为音乐组件未运行')
    this.proc.stdin.write(this.frame(obj))
  }

  call(method, params = {}, timeoutMs = 24000) {
    this.seq += 1
    const id = `h:${this.seq}`
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id)
          try { this.send({ method: '$/cancelRequest', params: { id } }) } catch {}
          reject(new Error('华为音乐响应超时，请稍后重试'))
        }
      }, timeoutMs)
      this.pending.set(id, {
        resolve: v => { clearTimeout(timer); resolve(v) },
        reject: e => { clearTimeout(timer); reject(e) },
      })
      try {
        this.send({ id, method, params })
      } catch (err) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(err)
      }
    })
  }

  onData(chunk) {
    this.buf = Buffer.concat([this.buf, chunk])
    const marker = Buffer.from('\r\n\r\n')
    while (true) {
      const idx = this.buf.indexOf(marker)
      if (idx === -1) { if (this.buf.length > 8192) this.stop(); break }
      const headerStr = this.buf.subarray(0, idx).toString('utf8')
      const m = /content-length\s*:\s*(\d+)/i.exec(headerStr)
      if (!m) { this.buf = Buffer.alloc(0); break }
      const len = Number(m[1])
      if (!Number.isSafeInteger(len) || len <= 0 || len > 32 * 1024 * 1024) { this.stop(); break }
      const start = idx + 4
      if (this.buf.length < start + len) break
      const bodyStr = this.buf.subarray(start, start + len).toString('utf8')
      this.buf = this.buf.subarray(start + len)
      let msg
      try { msg = JSON.parse(bodyStr) } catch { continue }
      this.dispatch(msg).catch(() => {})
    }
  }

  async dispatch(msg) {
    if (msg.method && msg.id != null) {
      try {
        const res = await this.handleHostCall(msg.method, msg.params || {})
        this.send({ id: msg.id, result: res })
      } catch (err) {
        this.send({ id: msg.id, error: { code: -32009, message: err.message || 'Host declined' } })
      }
      return
    }
    if (msg.id != null && this.pending.has(msg.id)) {
      const p = this.pending.get(msg.id)
      this.pending.delete(msg.id)
      if (msg.error) p.reject(new Error(msg.error.message || '华为音乐调用失败'))
      else p.resolve(msg.result || {})
    }
  }

  async handleHostCall(method, params) {
    if (method.startsWith('host.session.')) return this.vault.serve(method, params)
    if (method === 'host.log') return {}
    if (params.attemptId !== this.attemptId || !this.attemptId) throw new Error('无活动登录请求')
    if (method === 'host.webview.close') {
      this.closeAuthWindow()
      return {}
    }
    if (method === 'host.webview.open') {
      return await this.openAuthWindow(params)
    }
    throw new Error('Unsupported host call: ' + method)
  }

  openAuthWindow(params) {
    const allowed = new Set((params.allowedDomains || []).filter(d => PERMITTED_DOMAINS.has(String(d).toLowerCase())))
    const cb = params.callback || {}
    const targetUrl = String(params.url || '')
    const allowedURL = raw => {
      try {
        const url = new URL(raw)
        return url.protocol === 'https:' && !url.username && !url.password && !url.port && allowed.has(url.hostname.toLowerCase())
      } catch { return false }
    }
    if (!allowedURL(targetUrl) || params.requireSessionExport) throw new Error('华为登录页地址无效')
    return new Promise((resolve) => {
      this.authResolve = resolve
      const win = new BrowserWindow({
        width: 820,
        height: 680,
        title: '华为账号登录',
        autoHideMenuBar: true,
        webPreferences: {
          partition: 'huawei-auth-temp',
          nodeIntegration: false,
          contextIsolation: true,
        },
      })
      this.authWin = win
      const done = (callbackUrl = '') => {
        if (!this.authResolve) return
        const r = this.authResolve
        this.authResolve = null
        try { if (this.authWin && !this.authWin.isDestroyed()) this.authWin.destroy() } catch {}
        this.authWin = null
        r({ canceled: !callbackUrl, cookies: [], sessionSnapshot: {}, callbackUrl })
      }
      const checkUrl = (urlStr) => {
        try {
          const u = new URL(urlStr)
          if (cb.scheme && cb.host && u.protocol.replace(':', '').toLowerCase() === String(cb.scheme).toLowerCase() && u.hostname.toLowerCase() === String(cb.host).toLowerCase()) {
            done(urlStr)
            return true
          }
        } catch {}
        return false
      }
      const restrictNavigation = (event, url) => {
        if (checkUrl(url) || !allowedURL(url)) event.preventDefault()
      }
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      win.webContents.on('will-redirect', restrictNavigation)
      win.webContents.on('will-navigate', restrictNavigation)
      win.on('closed', () => done(''))
      win.loadURL(targetUrl).catch(() => done(''))
    })
  }

  closeAuthWindow() {
    if (this.authResolve) {
      const r = this.authResolve
      this.authResolve = null
      r({ canceled: true, cookies: [], sessionSnapshot: {}, callbackUrl: '' })
    }
    try { if (this.authWin && !this.authWin.isDestroyed()) this.authWin.destroy() } catch {}
    this.authWin = null
  }

  async start() {
    if (this.ready) return this.signedIn ? { nickname: '华为音乐账号' } : null
    if (this.starting) return this.starting
    this.starting = this.startProcess()
    try {
      return await this.starting
    } catch (error) {
      this.stop()
      throw error
    } finally {
      this.starting = null
    }
  }

  async startProcess() {
    this.stop()
    if (!fs.existsSync(this.binPath)) {
      throw new Error('缺少内置华为音乐组件：' + this.binPath)
    }
    this.vault.load()
    this.proc = spawn(this.binPath, [], {
      cwd: path.dirname(this.binPath),
      windowsHide: true,
      env: { SystemRoot: process.env.SystemRoot, LANG: 'zh_CN.UTF-8' },
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    const child = this.proc
    this.buf = Buffer.alloc(0)
    child.stdin.on('error', () => {})
    child.stdout.on('data', chunk => { if (this.proc === child) this.onData(chunk) })
    const disconnected = () => {
      if (this.proc !== child) return
      this.proc = null
      this.ready = false
      this.signedIn = false
      for (const [, p] of this.pending) p.reject(new Error('华为音乐组件已退出'))
      this.pending.clear()
    }
    child.once('exit', disconnected)
    child.once('error', disconnected)
    const initRes = await this.call('initialize', {
      assignedId: 'huawei',
      hostVersion: '1.0',
      protocolVersion: { min: 1, max: 1 },
      hostServices: ['session', 'webview', 'log'],
      limits: { sessionValueBytes: 1048576, sessionTotalBytes: 8388608, sessionKeys: 64 },
    }, 10000)
    if (!initRes || initRes.protocolVersion !== 1) throw new Error('不兼容的华为音乐组件协议')
    this.send({ method: 'initialized', params: { generation: 1 } })
    const status = await this.call('source.auth.status', {}, 10000)
    this.ready = true
    this.signedIn = status.state === 'signedIn'
    return this.signedIn ? { nickname: '华为音乐账号' } : null
  }

  stop() {
    this.ready = false
    this.signedIn = false
    this.closeAuthWindow()
    if (this.proc) {
      try { this.send({ method: 'shutdown', params: {} }) } catch {}
      try { this.proc.kill() } catch {}
      this.proc = null
    }
    for (const [, p] of this.pending) p.reject(new Error('华为音乐组件已停用'))
    this.pending.clear()
  }

  async login() {
    if (this.attemptId) throw new Error('正在登录华为音乐')
    const id = crypto.randomUUID()
    this.attemptId = id
    try {
      if (!this.ready) await this.start()
      const r = await this.call('source.auth.login', {
        kind: 'webview',
        attemptId: id,
        writeToken: this.vault.startWrite(),
      }, 360000)
      if (!r.succeeded || !r.persisted || !r.status || r.status.state !== 'signedIn') {
        this.vault.cancel()
        throw new Error('未完成华为音乐登录')
      }
      this.vault.commit()
      this.signedIn = true
      return { profile: { nickname: '华为音乐账号' } }
    } catch (err) {
      this.vault.cancel()
      throw err
    } finally {
      this.attemptId = null
      this.closeAuthWindow()
    }
  }

  async request(op, arg = '', opts = {}) {
    if (!this.ready) await this.start()
    if (op === 'logout') {
      await this.call('source.auth.logout', {}, 4000).catch(() => {})
      this.signedIn = false
      this.vault.clear()
      this.stop()
      await this.start().catch(() => {})
      return {}
    }
    if (op === 'mine') {
      if (!this.signedIn) throw new Error('请先登录华为音乐')
      const r = await this.call('source.catalog.playlists', { limit: 50 })
      const playlists = (r.items || []).filter(v => v && v.id && v.name).map(v => ({
        id: `${v.kind || 'owned'}|${v.id}`,
        source: 'huawei',
        name: String(v.name),
        cover: safeResource(v.coverUrl),
      }))
      return { playlists }
    }
    if (op === 'scrobble') {
      if (!this.signedIn || !opts.track) return {}
      const t = opts.track
      const secs = Math.max(15, Math.min(3600, Number(opts.offset) || Math.round(t.duration || 60)))
      await this.call('source.manage.reportHistory', {
        track: { source: 'huawei', id: t.id, title: t.title, artists: t.artist ? [{ name: t.artist }] : [], durationSeconds: t.duration || 0 },
        listenedSeconds: secs,
      }, 10000).catch(() => {})
      return {}
    }
    if (op === 'lyrics') {
      if (!this.signedIn) return { lyrics: [] }
      const r = await this.call('source.lyrics.get', { ref: { source: 'huawei', id: arg } })
      const lines = (Array.isArray(r) ? r : (r.lines || [])).filter(v => v && v.text && String(v.text).trim()).map(v => ({
        time: Number(v.time) || 0,
        text: String(v.text),
        translation: v.translation ? String(v.translation) : undefined,
      }))
      return { lyrics: lines }
    }
    if (op === 'play') {
      if (!this.signedIn || !opts.track) throw new Error('请登录华为音乐后播放')
      const ref = { source: 'huawei', id: arg, title: opts.track.title }
      if (opts.track.duration) ref.durationSeconds = opts.track.duration
      const body = await this.call('source.library.resolve', {
        track: ref,
        quality: opts.quality === 'lossless' ? 'lossless' : 'standard',
      })
      if (body.access === 'preview') throw new Error('华为音乐仅返回试听片段，请检查会员权益')
      const url = safeResource(body.url)
      if (!url) throw new Error('华为音乐未提供可用播放地址')
      return { url, level: body.quality || 'exhigh' }
    }
    if (op === 'playlist') {
      if (!this.signedIn) throw new Error('请先登录华为音乐')
      const [primary, pid] = String(arg).split('|')
      const attempts = [
        [primary, 50],
        [primary, 20],
        [primary, 10],
        [primary === 'owned' ? 'collected' : 'owned', 20],
      ]
      let loaded = null
      let lastErr = null
      for (let i = 0; i < attempts.length; i++) {
        try {
          const res = await this.call('source.catalog.playlistDetail', {
            ref: { kind: 'playlist', source: 'huawei', id: pid, playlistKind: attempts[i][0] },
            limit: attempts[i][1],
            cursor: opts.cursor || '',
          })
          if (i < 3 || (res.tracks && res.tracks.length)) { loaded = res; break }
        } catch (e) {
          if (i < 3) lastErr = e
        }
      }
      if (!loaded) throw lastErr || new Error('无法加载该华为音乐歌单')
      const tracks = (loaded.tracks || []).map(readTrack).filter(Boolean)
      const next = loaded.nextCursor || ''
      return { tracks, more: Boolean(loaded.hasMore && next && next !== (opts.cursor || '')), cursor: next }
    }
    if (op === 'artist') {
      if (String(arg).startsWith('name:')) {
        const res = await this.call('source.catalog.search', { query: arg.slice(5), cursor: opts.cursor || '', limit: 30 })
        return { tracks: (res.items || []).map(readTrack).filter(Boolean), more: Boolean(res.hasMore && res.nextCursor), cursor: res.nextCursor || '' }
      }
      const res = await this.call('source.catalog.artistDetail', { ref: { kind: 'artist', source: 'huawei', id: arg }, section: 'tracks', cursor: opts.cursor || '', limit: 30 })
      return { tracks: (res.tracks || []).map(readTrack).filter(Boolean), more: Boolean(res.hasMoreTracks && res.nextTracksCursor), cursor: res.nextTracksCursor || '' }
    }
    if (op === 'search' || op === 'home') {
      const q = String(arg || '陈奕迅').slice(0, 180)
      const res = await this.call('source.catalog.search', { query: q, cursor: opts.cursor || '', limit: op === 'home' ? 12 : 30 })
      const rows = res.items || []
      const tracks = rows.map(readTrack).filter(Boolean)
      let artists = undefined
      if (op === 'search' && !opts.cursor) {
        const map = new Map()
        for (const row of rows) {
          const cov = safeResource(row.coverUrl)
          for (const a of (row.artists || [])) {
            const name = String(a && a.name || '').trim()
            if (!name || name === '未知艺人' || name === '未知歌手') continue
            const k = name.toLowerCase()
            const cur = map.get(k) || { id: String(a.id || ''), name, avatar: cov, count: 0 }
            cur.count += 1
            if (!cur.id && a.id) cur.id = String(a.id)
            if (!cur.avatar && cov) cur.avatar = cov
            map.set(k, cur)
          }
        }
        artists = Array.from(map.values())
          .sort((a, b) => {
            const am = a.name.toLowerCase().includes(q.toLowerCase()) ? 1 : 0
            const bm = b.name.toLowerCase().includes(q.toLowerCase()) ? 1 : 0
            return bm - am || b.count - a.count
          })
          .slice(0, 3)
          .map(x => ({ id: x.id || `name:${x.name}`, source: 'huawei', name: x.name, avatar: x.avatar }))
      }
      const next = res.nextCursor || ''
      return { tracks, artists, more: op !== 'home' && Boolean(res.hasMore && next && next !== (opts.cursor || '')), cursor: next }
    }
    throw new Error('华为音乐不支持该操作')
  }
}

module.exports = { HuaweiRPC }
