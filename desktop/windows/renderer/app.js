/* SoundHarbor Windows renderer */

const SERVICES = [
  { id: 'huawei', name: '华为音乐', short: '华为', tint: '#c90d29', badge: '华', qr: false, hasDaily: false, hasMine: true },
  { id: 'netease', name: '网易云音乐', short: '网易云', tint: '#e3383d', badge: '云', qr: true, hasDaily: true, hasMine: true },
  { id: 'qq', name: 'QQ 音乐', short: 'QQ', tint: '#009c66', badge: 'Q', qr: true, hasDaily: true, hasMine: true },
  { id: 'kugou', name: '酷狗音乐', short: '酷狗', tint: '#127df5', badge: 'K', qr: true, hasDaily: true, hasMine: true },
  { id: 'kuwo', name: '酷我音乐', short: '酷我', tint: '#eda60d', badge: '我', qr: false, hasDaily: false, hasMine: false },
  { id: 'bilibili', name: '哔哩哔哩', short: 'B站', tint: '#fa7099', badge: 'B', qr: true, hasDaily: false, hasMine: true },
  { id: 'apple', name: 'Apple Music', short: 'Apple', tint: '#fa2d48', badge: '', qr: false, hasDaily: false, hasMine: false },
]
const SVC_MAP = Object.fromEntries(SERVICES.map(s => [s.id, s]))

const MOODS = [
  { id: 'happy', title: '元气开心', sub: '明朗轻快 · 甜味律动', ico: '☀', tint: '#f28c2e', tags: ['轻快 开心 流行', '甜美 治愈 华语', 'City Pop 快乐'], mod: '轻快' },
  { id: 'emo', title: '深夜 emo', sub: '温柔治愈 · 情绪共鸣', ico: '☾', tint: '#5c6bdb', tags: ['深夜 治愈 抒情', '温柔 伤感 民谣', '安静 夜晚 失眠'], mod: '抒情' },
  { id: 'hype', title: '高燃提神', sub: '热血节拍 · 满血复活', ico: '⚡', tint: '#e03d42', tags: ['高燃 运动 摇滚', '励志 热血 华语', '节奏 说唱 提神'], mod: '燃' },
  { id: 'focus', title: '专注放空', sub: '静心轻音 · 沉浸效率', ico: '☕', tint: '#249e94', tags: ['学习 专注 纯音乐', 'Lo-Fi 轻音乐 钢琴', '咖啡馆 爵士 放松'], mod: '纯音乐' },
  { id: 'drive', title: '兜风放松', sub: '微风公路 · 舒服摇摆', ico: '◈', tint: '#2e8feb', tags: ['开车 兜风 律动', '微醺 R&B 华语', '公路 放松 金曲'], mod: '节奏' },
  { id: 'nostalgia', title: '雨天怀旧', sub: '时光老歌 · 经典回味', ico: '☂', tint: '#8f70c7', tags: ['怀旧 经典老歌 华语', '千禧年 经典 情歌', '粤语 经典 老歌'], mod: '经典' },
]

const state = {
  page: { type: 'home' },
  history: [],
  filter: null,
  accounts: {},
  huaweiEnabled: false,
  kuwoEnabled: false,
  appleWebEnabled: false,
  biliVideoMode: false,
  quality: 'exhigh',
  mixMode: 'smart', // smart | standard | off
  syncHistory: true,
  sourceFallback: true,
  desktopLyrics: false,
  lyricFont: 'system', // system | songti | kaiti
  aiEnabled: false,
  aiBaseURL: 'https://api.deepseek.com/v1',
  aiAPIKey: '',
  aiModel: 'deepseek-chat',
  volume: 0.78,
  shuffle: false,
  repeatOne: false,

  likes: [],
  recent: [],
  savedMixes: [],
  customLists: [],
  lyricOffsets: {},

  results: {},
  errors: {},
  loading: false,
  mixStart: 0,
  localFilter: '',

  // Mood Radio
  moodPreset: 'happy',
  moodNote: '',
  moodLabel: '元气开心',
  moodHeadline: '',
  moodTracks: [],
  moodLoading: false,

  // Playback
  queue: [],
  current: null,
  playing: false,
  preparing: false,
  time: 0,
  duration: 0,
  level: '',
  mixingBadge: '',
  lyrics: [],
  lyricsLoading: false,
  lyricOffset: 0,
  showNowPlaying: false,
  showQueueDrawer: false,
}

const lyricsCache = new Map()
const pageCache = new Map()

// Dual Audio A/B engine for equal-power AutoMix crossfade
let activeAudio = new Audio()
let standbyAudio = new Audio()
activeAudio.crossOrigin = 'anonymous'
standbyAudio.crossOrigin = 'anonymous'
let playGen = 0
let crossfading = false
let crossfadeRaf = 0
let prefetched = null
let audioContext
const audioNodes = new WeakMap()
let tailLevels = []
let tailMediaTime = -1

function mixNode(audio) {
  if (audioNodes.has(audio)) return audioNodes.get(audio)
  audioContext ??= new AudioContext()
  const source = audioContext.createMediaElementSource(audio)
  const meter = audioContext.createAnalyser()
  meter.fftSize = 2048
  const output = audioContext.createGain()
  source.connect(meter).connect(output).connect(audioContext.destination)
  const node = { meter, output, samples: new Float32Array(meter.fftSize) }
  audioNodes.set(audio, node)
  return node
}

function setMixOutput(audio, value) {
  const node = audioNodes.get(audio)
  if (node) {
    audio.volume = 1
    node.output.gain.value = value
  } else audio.volume = value
}

async function prepareAudioGraph() {
  if (state.mixMode !== 'smart' && !audioContext) return
  mixNode(activeAudio)
  mixNode(standbyAudio)
  if (audioContext.state === 'suspended') await audioContext.resume()
}

function sampleLevel(audio) {
  const node = audioNodes.get(audio)
  if (!node) return 0
  node.meter.getFloatTimeDomainData(node.samples)
  return window.harborMix.rms(node.samples)
}

setInterval(() => {
  if (state.mixMode !== 'smart' || !state.playing || activeAudio.paused || !audioNodes.has(activeAudio)) return
  if (activeAudio.currentTime !== tailMediaTime) {
    tailMediaTime = activeAudio.currentTime
    tailLevels.push(sampleLevel(activeAudio))
    if (tailLevels.length > 120) tailLevels.shift()
  }
}, 50)
let reportedPlayKey = ''
let scrobbleTimer = null

// Lyrics scroll/drag state
let lyricsBrowsing = false
let lyricsDragging = false
let lyricsDragStartY = 0
let lyricsDragStartScroll = 0
let lyricsDragMoved = false
let lyricsLastUserInput = 0
let lyricsResumeTimer = null
let lyricsCenteredIdx = 0
let lastActiveLyricIdx = -1
let lastOverlayLine = ''

// Helpers
const $ = (id) => document.getElementById(id)
const trackKey = (t) => `${t.source}/${t.id}`
const mixKey = (m) => `${m.source}/${m.id}`

function clock(sec) {
  if (!Number.isFinite(sec) || sec < 0 || sec > 864000) return '0:00'
  const s = Math.floor(sec)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function esc(str) {
  return String(str || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function thumbUrl(raw, size = 160) {
  if (!raw) return ''
  let s = String(raw).replace(/^http:\/\//i, 'https://')
  if (size <= 220) {
    if (s.includes('music.126.net') && !s.includes('?param=')) s += '?param=160y160'
    else if (s.includes('y.gtimg.cn')) s = s.replace(/T002R\d+x\d+M000/, 'T002R150x150M000')
  } else {
    if (s.includes('music.126.net')) s = s.replace(/\?param=\d+y\d+/, '') + '?param=800y800'
    else if (s.includes('y.gtimg.cn')) s = s.replace(/T002R\d+x\d+M000/, 'T002R800x800M000')
  }
  return s
}

function stripMeta(title) {
  return String(title || '')
    .replace(/[\(\[（【][^)\]）】]*[\)\]）】]/g, ' ')
    .replace(/\s+/g, ' ').trim()
}

function normStr(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '')
}

function matchScore(origin, cand) {
  const ot = normStr(stripMeta(origin.title))
  const ct = normStr(stripMeta(cand.title))
  if (!ot || !ct) return 0
  let score = 0
  if (ot === ct) score += 60
  else if (ot.includes(ct) || ct.includes(ot)) score += 36
  else return 0

  const oa = normStr(String(origin.artist || '').split(/[/&、,，]/)[0])
  const ca = normStr(String(cand.artist || '').split(/[/&、,，]/)[0])
  if (oa && ca) {
    if (oa === ca || oa.includes(ca) || ca.includes(oa)) score += 40
    else return 0 // Strict original-artist check!
  }
  const lowC = String(cand.title || '').toLowerCase()
  const lowO = String(origin.title || '').toLowerCase()
  for (const bad of ['dj', 'remix', '翻唱', '伴奏', '纯音乐', '铃声', 'live', 'cover']) {
    if (lowC.includes(bad) && !lowO.includes(bad)) score -= 45
  }
  if (origin.duration > 30 && cand.duration > 30) {
    const diff = Math.abs(origin.duration - cand.duration)
    if (diff <= 4) score += 20
    else if (diff <= 12) score += 10
    else if (diff > 40) score -= 25
  }
  return score
}

function parseBiliMeta(raw) {
  let s = String(raw || '').trim()
  s = s.replace(/[\[\(（【][^\]\)）】]*[\]\)）】]/g, ' ')
  const prefixRe = /^\s*(?:第\s*\d+\s*[首集期话][\s._、:-]*|[Pp]\d+[\s._、:-]*|\d{1,3}[\s._、:-]+)/
  for (let i = 0; i < 4; i++) {
    const next = s.replace(prefixRe, '')
    if (next === s) break
    s = next
  }
  for (const n of ['无损音质', '高音质', '动态歌词', '歌词版', '纯享版', '完整版', '官方MV', '官方', 'Hi-Res', 'FLAC', '4K', '1080P', '60帧', 'MV', 'mv', 'Live', 'live', '现场版', '合集', '精选', '100首', '50首', '纯享', '歌词']) {
    s = s.split(n).join(' ')
  }
  const gm = /《([^》]+)》/.exec(s)
  if (gm && gm[1].trim()) {
    const outside = s.replace(gm[0], ' ').replace(/[\s/_|·•—–-]+/g, ' ').trim()
    return { title: gm[1].trim(), artist: outside || null }
  }
  const parts = s.replace(/[–—|]+/g, '-').split('-').map(x => x.trim()).filter(Boolean)
  if (parts.length >= 2) {
    return { title: parts[0].replace(/\s+/g, ' '), artist: parts[1].replace(/\s+/g, ' ') }
  }
  const clean = s.replace(/[\s/_|·•—–-]+/g, ' ').trim()
  return { title: clean || raw, artist: null }
}

function cleanBiliTitle(raw) {
  return parseBiliMeta(raw).title
}

function scoreBiliLyric(origin, parsedTitle, parsedArtist, cand) {
  const ct = normStr(parsedTitle)
  const ca = normStr(parsedArtist || '')
  const candT = normStr(stripMeta(cand.title))
  const candA = normStr(String(cand.artist || '').split(/[/&、,，]/)[0])
  if (!ct || !candT) return 0
  let score = 0
  if (ct === candT) score += 100
  else if (ca && ca === candT) score += 95
  else if (candT.length >= 2 && ct.length >= 2) {
    const shorter = Math.min(ct.length, candT.length)
    const longer = Math.max(ct.length, candT.length)
    if ((ct.includes(candT) || candT.includes(ct)) && shorter / longer >= 0.6) score += 55
    else return 0
  } else {
    return 0
  }
  const ctx = normStr(`${origin.title || ''} ${origin.album || ''}`)
  if (candA) {
    if ((ca && (ca === candA || ca.includes(candA) || candA.includes(ca))) || ct === candA) score += 45
    else if (candA.length >= 2 && ctx.includes(candA)) score += 25
    else if (ca) score -= 50
  }
  if (origin.duration > 20 && cand.duration > 20) {
    const diff = Math.abs(origin.duration - cand.duration)
    if (diff <= 5) score += 30
    else if (diff <= 15) score += 15
    else if (diff > 35) score -= 40
  }
  const lowC = String(cand.title || '').toLowerCase()
  const lowO = String(origin.title || '').toLowerCase()
  for (const bad of ['dj', 'remix', '翻唱', '伴奏', '纯音乐', 'live', '铃声', 'cover', '卡拉ok']) {
    if (lowC.includes(bad) && !lowO.includes(bad)) score -= 45
  }
  return score
}

function getAIConfig() {
  return { enabled: Boolean(state.aiEnabled), baseURL: state.aiBaseURL, apiKey: state.aiAPIKey, model: state.aiModel }
}

let toastTimer = null
function notify(msg) {
  const el = $('toast')
  el.textContent = msg
  el.classList.remove('hidden')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600)
}

function persistState() {
  window.harbor.saveState({
    kuwoEnabled: state.kuwoEnabled,
    appleWebEnabled: state.appleWebEnabled,
    biliVideoMode: state.biliVideoMode,
    quality: state.quality,
    mixMode: state.mixMode,
    syncHistory: state.syncHistory,
    sourceFallback: state.sourceFallback,
    desktopLyrics: state.desktopLyrics,
    lyricFont: state.lyricFont,
    aiEnabled: state.aiEnabled,
    aiBaseURL: state.aiBaseURL,
    aiAPIKey: state.aiAPIKey,
    aiModel: state.aiModel,
    volume: state.volume,
    likes: state.likes,
    recent: state.recent.slice(0, 80),
    savedMixes: state.savedMixes,
    customLists: state.customLists,
    lyricOffsets: state.lyricOffsets,
  })
}

function connectedServices() {
  const list = []
  if (state.accounts.huawei) list.push('huawei')
  if (state.accounts.netease) list.push('netease')
  if (state.accounts.qq) list.push('qq')
  if (state.accounts.kugou) list.push('kugou')
  if (state.kuwoEnabled) list.push('kuwo')
  if (state.accounts.bilibili) list.push('bilibili')
  if (state.appleWebEnabled) list.push('apple')
  return list
}

function isReady(svc) {
  if (svc === 'kuwo') return state.kuwoEnabled
  if (svc === 'apple') return state.appleWebEnabled
  return Boolean(state.accounts[svc])
}

function uniqueBy(arr, keyFn) {
  const seen = new Set()
  return arr.filter(x => {
    const k = keyFn(x)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

function blended(groups) {
  const out = []
  const maxLen = Math.max(0, ...groups.map(g => g.length))
  for (let i = 0; i < maxLen; i++) {
    for (const g of groups) if (i < g.length) out.push(g[i])
  }
  return out
}

// Navigation
function go(page, filter = null, pushHist = true) {
  if (pushHist) {
    state.history.push({ page: state.page, filter: state.filter })
    if (state.history.length > 30) state.history.shift()
  }
  state.page = page
  state.filter = filter
  state.localFilter = ''
  renderSidebar()
  renderTopbar()
  if (['home', 'daily', 'mine', 'search', 'list', 'artist'].includes(page.type)) {
    loadPageData(false)
  } else {
    renderMain()
  }
}

async function loadPageData(force = false) {
  const p = state.page
  if (p.type === 'list' && p.mix.id.startsWith('local:')) {
    renderMain()
    return
  }
  const sources = p.owner ? [p.owner] : (state.filter ? [state.filter] : connectedServices().filter(s => s !== 'apple'))
  if (!sources.length) {
    state.results = {}
    state.errors = {}
    renderMain()
    return
  }
  const key = `${p.type}|${p.query || p.mix?.id || p.artist?.id || ''}|${sources.join(',')}`
  if (!force && pageCache.has(key)) {
    const cached = pageCache.get(key)
    if (Date.now() - cached.at < 180000) {
      state.results = cached.results
      state.errors = {}
      renderMain()
      return
    }
  }
  state.loading = true
  state.errors = {}
  state.results = {}
  renderMain()

  const opMap = { home: 'home', daily: 'daily', mine: 'mine', search: 'search', list: 'playlist', artist: 'artist' }
  const op = opMap[p.type]
  const arg = p.type === 'search' ? p.query : (p.type === 'list' ? p.mix.id : (p.type === 'artist' ? p.artist.id : ''))

  const targetSources = sources.filter(s => {
    if (p.type === 'daily') return SVC_MAP[s].hasDaily
    if (p.type === 'mine') return SVC_MAP[s].hasMine
    return true
  })

  await Promise.all(targetSources.map(async (svc) => {
    try {
      const res = await window.harbor.request({ source: svc, op, arg: svc === 'huawei' && op === 'home' ? '陈奕迅' : arg, offset: 0, quality: state.quality })
      state.results[svc] = res
    } catch (err) {
      state.errors[svc] = err.message || '加载失败'
    }
  }))

  state.loading = false
  if (Object.keys(state.results).length) {
    pageCache.set(key, { results: { ...state.results }, at: Date.now() })
  }
  renderMain()
}

function getCurrentPageTracks() {
  const p = state.page
  if (p.type === 'likes') return state.likes.filter(t => !state.filter || t.source === state.filter)
  if (p.type === 'recent') return state.recent.filter(t => !state.filter || t.source === state.filter)
  if (p.type === 'queue') return state.queue
  if (p.type === 'mood') return state.moodTracks
  if (p.type === 'list' && p.mix.id.startsWith('local:')) {
    const lid = p.mix.id.slice(6)
    return state.customLists.find(x => x.id === lid)?.tracks || []
  }
  const order = p.owner ? [p.owner] : (state.filter ? [state.filter] : connectedServices())
  return uniqueBy(blended(order.map(s => state.results[s]?.tracks || [])), trackKey)
}

function getCurrentPageMixes() {
  const p = state.page
  const order = p.owner ? [p.owner] : (state.filter ? [state.filter] : connectedServices())
  const plat = uniqueBy(blended(order.map(s => state.results[s]?.playlists || [])), mixKey)
  if (p.type === 'mine') {
    const custom = !state.filter ? state.customLists.map(pl => ({ id: `local:${pl.id}`, source: 'netease', name: pl.name, cover: pl.tracks[0]?.cover || '' })) : []
    const saved = state.savedMixes.filter(m => !state.filter || m.source === state.filter)
    return uniqueBy([...custom, ...saved, ...plat], mixKey)
  }
  return plat
}

function getCurrentPageArtists() {
  const order = state.filter ? [state.filter] : connectedServices()
  return uniqueBy(blended(order.map(s => state.results[s]?.artists || [])), a => `${a.source}/${a.id}`)
}

// Audio & Cross-Platform Resolution
async function resolvePlayable(track) {
  try {
    const res = await window.harbor.request({ source: track.source, op: 'play', arg: track.id, quality: state.quality, track })
    if (res && res.url) return { url: res.url, level: res.level || state.quality, track, switched: false }
  } catch (primaryErr) {
    if (!state.sourceFallback) throw primaryErr
    // Original-artist-verified cross-platform fallback
    const alts = connectedServices().filter(s => s !== track.source && s !== 'apple' && s !== 'bilibili')
    const baseTitle = stripMeta(track.title)
    const firstArtist = String(track.artist || '').split(/[/&、,，]/)[0].trim()
    const kw = `${baseTitle || track.title} ${firstArtist}`.trim()
    const candidates = []
    await Promise.all(alts.map(async (svc) => {
      try {
        const res = await window.harbor.request({ source: svc, op: 'search', arg: kw })
        for (const c of (res.tracks || []).slice(0, 10)) {
          const sc = matchScore(track, c)
          if (sc >= 75) candidates.push({ score: sc, track: c })
        }
      } catch {}
    }))
    candidates.sort((a, b) => b.score - a.score)
    for (const item of candidates.slice(0, 4)) {
      try {
        const res = await window.harbor.request({ source: item.track.source, op: 'play', arg: item.track.id, quality: state.quality, track: item.track })
        if (res && res.url) {
          return { url: res.url, level: res.level || state.quality, track: item.track, switched: true, from: track.source }
        }
      } catch {}
    }
    throw primaryErr
  }
  throw new Error('未能获取播放地址')
}

function cancelCrossfade() {
  crossfading = false
  if (crossfadeRaf) { cancelAnimationFrame(crossfadeRaf); crossfadeRaf = 0 }
  standbyAudio.pause()
  standbyAudio.removeAttribute('src')
  standbyAudio.load()
  prefetched = null
  setMixOutput(activeAudio, state.volume)
  state.mixingBadge = ''
}

function attachAudioEvents(audio) {
  audio.ontimeupdate = () => {
    if (audio !== activeAudio) return
    state.time = audio.currentTime || 0
    if (Number.isFinite(audio.duration) && audio.duration > 0) state.duration = audio.duration
    updateScrubbers()
    checkAutoMix()
  }
  audio.onended = () => {
    if (audio !== activeAudio || crossfading) return
    if (state.repeatOne) {
      audio.currentTime = 0
      audio.play().catch(() => {})
    } else {
      skip(1)
    }
  }
  audio.onplay = () => {
    if (audio !== activeAudio) return
    state.playing = true
    updatePlaybackUI()
  }
  audio.onpause = () => {
    if (audio !== activeAudio) return
    state.playing = false
    updatePlaybackUI()
  }
}
attachAudioEvents(activeAudio)
attachAudioEvents(standbyAudio)

async function playTrack(track, list = null) {
  if (track.source === 'apple') {
    go({ type: 'appleWeb', query: `${track.title} ${track.artist}` })
    return
  }
  if (track.source === 'bilibili' && state.biliVideoMode) {
    openBiliVideo(track)
    return
  }
  await playAudioOnly(track, list)
}

async function playAudioOnly(track, list = null) {
  if (!isReady(track.source)) {
    notify(`请先在「平台账号」登录或启用${SVC_MAP[track.source].name}`)
    go({ type: 'accounts' })
    return
  }
  const graph = prepareAudioGraph().catch(() => {})
  playGen += 1
  const gen = playGen
  tailLevels = []
  cancelCrossfade()
  prefetched = null
  clearTimeout(scrobbleTimer)

  let q = list && list.length ? uniqueBy(list.filter(x => isReady(x.source) && x.source !== 'apple'), trackKey) : state.queue
  if (!q.some(x => trackKey(x) === trackKey(track))) q = [track, ...q]
  state.queue = q
  state.current = track
  state.preparing = true
  state.time = 0
  state.duration = track.duration || 0
  state.level = ''
  updatePlaybackUI()

  try {
    let target = track
    // Auto-expand Bilibili multi-P collections (>= 10 min)
    if (track.source === 'bilibili' && !String(track.id).includes(':') && (track.duration || 0) >= 600) {
      try {
        const res = await window.harbor.request({ source: 'bilibili', op: 'playlist', arg: `bvid:${track.id}` })
        if (gen !== playGen) return
        if (res.tracks && res.tracks.length > 1) {
          target = res.tracks[0]
          state.queue = res.tracks
          state.current = target
          state.duration = target.duration || 0
          notify(`已展开 B 站合集共 ${res.tracks.length} 首分 P，可在队列切换任意曲目`)
        }
      } catch {}
    }

    const resolved = await resolvePlayable(target)
    if (gen !== playGen) return
    if (resolved.switched) {
      const merged = { ...resolved.track, cover: resolved.track.cover || target.cover }
      state.current = merged
      notify(`原平台无版权，已严选切换至${SVC_MAP[merged.source].name}原唱`)
    }
    state.level = resolved.level === 'lossless' ? '无损' : '极高'
    await graph
    if (gen !== playGen) return
    activeAudio.src = resolved.url
    setMixOutput(activeAudio, state.volume)
    await activeAudio.play()
    if (gen !== playGen) return
    state.preparing = false
    state.playing = true

    // Record recent
    state.recent = [state.current, ...state.recent.filter(x => trackKey(x) !== trackKey(state.current))].slice(0, 80)
    persistState()
    updatePlaybackUI()
    renderMain()
    loadLyrics(state.current)
    scheduleScrobble(state.current, gen)
  } catch (err) {
    if (gen !== playGen) return
    state.preparing = false
    state.playing = false
    updatePlaybackUI()
    notify(err.message || '播放失败')
  }
}

function scheduleScrobble(track, gen) {
  clearTimeout(scrobbleTimer)
  if (!state.syncHistory) return
  if (track.source !== 'netease' && track.source !== 'huawei') return
  const key = trackKey(track)
  reportedPlayKey = ''
  scrobbleTimer = setTimeout(() => {
    if (gen !== playGen || !state.playing || reportedPlayKey === key) return
    reportedPlayKey = key
    window.harbor.request({ source: track.source, op: 'scrobble', arg: track.id, offset: 30, track }).catch(() => {})
  }, 30000)
}

function nextQueueTrack() {
  if (!state.queue.length || !state.current) return null
  const idx = state.queue.findIndex(x => trackKey(x) === trackKey(state.current))
  let nextIdx = state.shuffle && state.queue.length > 1
    ? (idx + 1 + Math.floor(Math.random() * (state.queue.length - 1))) % state.queue.length
    : (idx + 1) % state.queue.length
  const cand = state.queue[nextIdx]
  if (!cand || trackKey(cand) === trackKey(state.current)) return null
  return cand
}

async function prepareNextMix(next, pending) {
  try {
    const resolved = await resolvePlayable(next)
    if (prefetched !== pending) return
    pending.track = resolved.track
    pending.level = resolved.level
    standbyAudio.src = resolved.url
    standbyAudio.preload = 'auto'
    standbyAudio.load()
    pending.loading = false
    if (state.mixMode !== 'smart' || !audioNodes.has(standbyAudio)) return

    const audio = standbyAudio
    setMixOutput(audio, 0)
    await audio.play()
    const levels = []
    let lastPosition = -1
    for (let n = 0; n < 96 && prefetched === pending && !crossfading; n++) {
      await new Promise(resolve => setTimeout(resolve, 50))
      if (audio.currentTime !== lastPosition && audio.readyState >= 2) {
        levels.push(sampleLevel(audio))
        lastPosition = audio.currentTime
      }
    }
    if (prefetched !== pending || crossfading) return
    audio.pause()
    pending.intro = window.harborMix.analyze(levels)
    audio.currentTime = pending.intro?.cue || 0
  } catch {
    if (prefetched === pending && pending.loading) prefetched = null
  }
}

async function checkAutoMix() {
  if (state.mixMode === 'off' || state.repeatOne || crossfading || !state.playing) return
  const remaining = state.duration - state.time
  if (!Number.isFinite(remaining) || state.duration < 25) return

  if (remaining <= 18 && remaining > 8 && !prefetched) {
    const next = nextQueueTrack()
    if (!next) return
    const pending = { loading: true }
    prefetched = pending
    void prepareNextMix(next, pending)
    return
  }
  if (prefetched?.loading || !prefetched || standbyAudio.readyState < 2) return

  const mix = state.mixMode === 'smart'
    ? window.harborMix.plan(prefetched.intro, tailLevels)
    : { duration: 3.5, cue: 0 }
  if (remaining > mix.duration + 0.25 || remaining < 0.45) return

  const next = prefetched
  const incoming = standbyAudio
  const outgoing = activeAudio
  const fadeDuration = Math.max(0.3, Math.min(mix.duration, remaining - 0.12))
  prefetched = null
  crossfading = true
  state.mixingBadge = mix.analyzed ? ('智能混音' + (mix.bpm ? ' · ' + Math.round(mix.bpm) + ' BPM' : '')) : '柔和过渡'
  updatePlaybackUI()

  try {
    incoming.currentTime = mix.cue
    setMixOutput(incoming, 0)
    await incoming.play()
  } catch {
    cancelCrossfade()
    return
  }
  if (!crossfading) return
  const start = performance.now()
  const step = now => {
    if (!crossfading) return
    const progress = Math.max(0, Math.min(1, (now - start) / (fadeDuration * 1000)))
    const [out, into] = window.harborMix.gains(progress)
    setMixOutput(outgoing, state.volume * out)
    setMixOutput(incoming, state.volume * into)
    if (progress < 1 && !outgoing.ended) {
      crossfadeRaf = requestAnimationFrame(step)
      return
    }
    activeAudio = incoming
    standbyAudio = outgoing
    outgoing.pause()
    outgoing.removeAttribute('src')
    outgoing.load()
    setMixOutput(activeAudio, state.volume)
    crossfading = false
    state.playing = !activeAudio.paused
    tailLevels = []
    state.mixingBadge = ''
    state.current = next.track
    state.level = next.level === 'lossless' ? '无损' : '极高'
    state.recent = [state.current, ...state.recent.filter(x => trackKey(x) !== trackKey(state.current))].slice(0, 80)
    persistState()
    updatePlaybackUI()
    loadLyrics(state.current)
    scheduleScrobble(state.current, playGen)
  }
  crossfadeRaf = requestAnimationFrame(step)
}

function togglePlay() {
  if (!state.current) {
    const list = getCurrentPageTracks()
    if (list.length) playTrack(list[0], list)
    return
  }
  if (state.playing) {
    cancelCrossfade()
    activeAudio.pause()
  } else {
    activeAudio.play().catch(() => {})
  }
}

function skip(dir) {
  if (!state.queue.length) return
  const idx = state.current ? state.queue.findIndex(x => trackKey(x) === trackKey(state.current)) : -1
  let nextIdx
  if (state.shuffle && state.queue.length > 1) {
    nextIdx = (idx + 1 + Math.floor(Math.random() * (state.queue.length - 1))) % state.queue.length
  } else {
    nextIdx = (idx + dir + state.queue.length) % state.queue.length
  }
  playAudioOnly(state.queue[nextIdx], state.queue)
}

function seek(t) {
  if (!state.current) return
  cancelCrossfade()
  const clamped = Math.max(0, Math.min(state.duration || 9999, t))
  activeAudio.currentTime = clamped
  state.time = clamped
  updateScrubbers()
}

// Lyrics Engine (YRC word-by-word + Bilibili smart match + Calibration)
async function loadLyrics(track) {
  const key = trackKey(track)
  state.lyricOffset = state.lyricOffsets[key] || 0
  updateLyricOffsetDisplay()
  if (lyricsCache.has(key)) {
    state.lyrics = lyricsCache.get(key)
    state.lyricsLoading = false
    renderLyricsDOM()
    return
  }
  state.lyrics = []
  state.lyricsLoading = true
  renderLyricsDOM()

  let lines = []
  try {
    const res = await window.harbor.request({ source: track.source, op: 'lyrics', arg: track.id, track })
    lines = res.lyrics || []
  } catch {}

  // Smart Bilibili title-based lyric matching (multi-prefix strip + title/artist split + optional AI fallback)
  if (track.source === 'bilibili' && !lines.length) {
    const parsed = parseBiliMeta(track.title)
    const cleanAlb = cleanBiliTitle(track.album || '')
    const queries = []
    if (parsed.artist) queries.push(`${parsed.title} ${parsed.artist}`)
    else if (cleanAlb && cleanAlb !== parsed.title && parsed.title.length <= 6) queries.push(`${parsed.title} ${cleanAlb.slice(0, 8)}`)
    queries.push(parsed.title)

    const bestGlobal = []
    for (const q of queries) {
      for (const alt of ['netease', 'qq']) {
        try {
          const sr = await window.harbor.request({ source: alt, op: 'search', arg: q })
          const ranked = (sr.tracks || []).slice(0, 15)
            .map(c => ({ sc: scoreBiliLyric(track, parsed.title, parsed.artist, c), alt, c }))
            .filter(x => x.sc >= 70)
          bestGlobal.push(...ranked)
        } catch {}
      }
      if (bestGlobal.some(x => x.sc >= 130)) break
    }
    const aiCfg = getAIConfig()
    if (aiCfg.enabled && !bestGlobal.some(x => x.sc >= 120)) {
      const aiParsed = await window.harbor.aiParseBili({ title: track.title, album: track.album, config: aiCfg }).catch(() => null)
      if (aiParsed && aiParsed.title) {
        const aiQ = [aiParsed.title, aiParsed.artist || ''].filter(Boolean).join(' ')
        for (const alt of ['netease', 'qq']) {
          try {
            const sr = await window.harbor.request({ source: alt, op: 'search', arg: aiQ })
            const ranked = (sr.tracks || []).slice(0, 15)
              .map(c => ({ sc: scoreBiliLyric(track, aiParsed.title, aiParsed.artist, c), alt, c }))
              .filter(x => x.sc >= 65)
            bestGlobal.push(...ranked)
          } catch {}
        }
      }
    }
    bestGlobal.sort((a, b) => b.sc - a.sc || (a.alt === 'netease' ? -1 : 1))
    for (const item of bestGlobal.slice(0, 4)) {
      try {
        const lr = await window.harbor.request({ source: item.alt, op: 'lyrics', arg: item.c.id, track: item.c })
        if (lr.lyrics && lr.lyrics.length) { lines = lr.lyrics; break }
      } catch {}
    }
  }

  // Enrich non-NetEase line-level lyrics with NetEase official YRC word timestamps
  const hasWords = lines.some(l => l.words && l.words.length)
  if (track.source !== 'bilibili' && (!lines.length || (!hasWords && track.source !== 'netease'))) {
    const kw = `${stripMeta(track.title) || track.title} ${String(track.artist || '').split(/[/&、,，]/)[0]}`.trim()
    const targets = lines.length ? ['netease'] : ['netease', 'qq']
    for (const alt of targets) {
      if (alt === track.source) continue
      try {
        const sr = await window.harbor.request({ source: alt, op: 'search', arg: kw })
        const minSc = lines.length ? 80 : 40
        const best = (sr.tracks || []).slice(0, 10)
          .map(c => ({ sc: matchScore(track, c), c }))
          .filter(x => x.sc >= minSc)
          .sort((a, b) => b.sc - a.sc)[0]?.c
        if (best) {
          const durOK = !lines.length || !track.duration || !best.duration || Math.abs(track.duration - best.duration) <= 2.5
          if (durOK) {
            const lr = await window.harbor.request({ source: alt, op: 'lyrics', arg: best.id, track: best })
            if (lr.lyrics && lr.lyrics.length && (!lines.length || lr.lyrics.some(l => l.words && l.words.length))) {
              lines = lr.lyrics
              break
            }
          }
        }
      } catch {}
    }
  }

  if (state.current && trackKey(state.current) === key) {
    if (lines.length) lyricsCache.set(key, lines)
    state.lyrics = lines
    state.lyricsLoading = false
    renderLyricsDOM()
  }
}

async function manualMatchLyrics(kw) {
  if (!kw.trim() || !state.current) return
  const key = trackKey(state.current)
  state.lyricsLoading = true
  renderLyricsDOM()
  for (const alt of ['netease', 'qq']) {
    try {
      const sr = await window.harbor.request({ source: alt, op: 'search', arg: kw.trim() })
      for (const c of (sr.tracks || []).slice(0, 5)) {
        const lr = await window.harbor.request({ source: alt, op: 'lyrics', arg: c.id, track: c })
        if (lr.lyrics && lr.lyrics.length) {
          lyricsCache.set(key, lr.lyrics)
          state.lyrics = lr.lyrics
          state.lyricsLoading = false
          renderLyricsDOM()
          notify(`已匹配歌词：${c.title} - ${c.artist}`)
          return
        }
      }
    } catch {}
  }
  state.lyricsLoading = false
  renderLyricsDOM()
  notify(`未找到“${kw}”的同步歌词`)
}

function adjustLyricOffset(delta) {
  const next = Math.max(-30, Math.min(30, Math.round((state.lyricOffset + delta) * 10) / 10))
  state.lyricOffset = next
  if (state.current) {
    const k = trackKey(state.current)
    if (Math.abs(next) < 0.05) delete state.lyricOffsets[k]
    else state.lyricOffsets[k] = next
    persistState()
  }
  updateLyricOffsetDisplay()
}

function updateLyricOffsetDisplay() {
  const el = $('lt-offset-val')
  if (!el) return
  el.textContent = Math.abs(state.lyricOffset) < 0.05 ? '0.0s（默认）' : `${state.lyricOffset > 0 ? '+' : ''}${state.lyricOffset.toFixed(1)}s`
}

function renderLyricsDOM() {
  const list = $('np-lyrics-list')
  list.className = `np-lyrics-list lyrics-font-${state.lyricFont}`
  lastActiveLyricIdx = -1
  lyricsBrowsing = false
  $('np-seek-guide').classList.add('hidden')

  if (state.lyricsLoading) {
    list.innerHTML = `<div class="empty-state" style="color:rgba(255,255,255,0.6)">正在获取歌词…</div>`
    return
  }
  if (!state.lyrics.length) {
    list.innerHTML = `<div class="empty-state" style="color:rgba(255,255,255,0.5)">暂无同步歌词，可点击左下角 ⏱ 手动匹配</div>`
    return
  }
  list.innerHTML = state.lyrics.map((l, i) => `
    <div class="lyric-row ${l.words && l.words.length ? 'karaoke' : ''}" data-idx="${i}">
      <div class="lyric-main">${esc(l.text)}</div>
      ${l.translation ? `<div class="lyric-trans">${esc(l.translation)}</div>` : ''}
    </div>
  `).join('')

  list.querySelectorAll('.lyric-row').forEach(el => {
    el.addEventListener('click', () => {
      if (lyricsDragMoved) return
      const idx = Number(el.dataset.idx)
      const line = state.lyrics[idx]
      if (line) {
        lyricsBrowsing = false
        $('np-seek-guide').classList.add('hidden')
        seek(Math.max(0, line.time - state.lyricOffset))
      }
    })
  })
}

// 60fps Karaoke & Desktop Lyrics Loop
function startLyricsLoop() {
  const tick = () => {
    const now = (activeAudio.currentTime || 0) + state.lyricOffset
    if (state.lyrics.length) {
      let idx = -1
      for (let i = 0; i < state.lyrics.length; i++) {
        if (state.lyrics[i].time <= now + 0.15) idx = i
        else break
      }
      if (idx !== lastActiveLyricIdx) {
        lastActiveLyricIdx = idx
        if (!lyricsBrowsing && state.showNowPlaying) applyLyricRowClasses(idx, false)
        if (!lyricsBrowsing && state.showNowPlaying && idx >= 0) scrollToLyricRow(idx, true)
      }
      // 60fps word-by-word sweep for active YRC line
      if (state.showNowPlaying && !lyricsBrowsing && idx >= 0) {
        const line = state.lyrics[idx]
        if (line && line.words && line.words.length) {
          const total = Math.max(1, line.words.reduce((s, w) => s + w.text.length, 0))
          let sung = 0
          for (const w of line.words) {
            const dur = Math.max(0.04, w.duration)
            if (now >= w.start + dur) sung += w.text.length
            else if (now > w.start) { sung += w.text.length * ((now - w.start) / dur); break }
            else break
          }
          const pct = Math.min(100, Math.max(0, (sung / total) * 100))
          const rowEl = $('np-lyrics-list').children[idx]
          if (rowEl) rowEl.style.setProperty('--kp', `${pct.toFixed(1)}%`)
        }
      }
      // Sync Desktop Floating Lyrics
      if (state.desktopLyrics && state.current) {
        const line = idx >= 0 ? state.lyrics[idx] : null
        const text = line ? line.text : `${state.current.title} - ${state.current.artist}`
        const sub = line?.translation || `${state.current.title} · ${state.current.artist}`
        if (text !== lastOverlayLine) {
          lastOverlayLine = text
          window.harbor.updateLyricsOverlay({ enabled: true, text, sub, playing: state.playing })
        }
      }
    } else if (state.desktopLyrics && state.current) {
      const text = `${state.current.title} - ${state.current.artist}`
      if (text !== lastOverlayLine) {
        lastOverlayLine = text
        window.harbor.updateLyricsOverlay({ enabled: true, text, sub: SVC_MAP[state.current.source].name, playing: state.playing })
      }
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

function applyLyricRowClasses(focusIdx, isBrowsing) {
  const rows = $('np-lyrics-list').children
  for (let i = 0; i < rows.length; i++) {
    const el = rows[i]
    el.classList.remove('active', 'browsing-focus', 'near-1', 'near-2')
    const dist = Math.abs(i - focusIdx)
    if (!isBrowsing && i === focusIdx) el.classList.add('active')
    else if (isBrowsing && i === focusIdx) el.classList.add('browsing-focus')
    else if (dist === 1) el.classList.add('near-1')
    else if (dist === 2) el.classList.add('near-2')
  }
}

function scrollToLyricRow(idx, smooth = true) {
  const list = $('np-lyrics-list')
  const el = list.children[idx]
  if (!el) return
  const target = el.offsetTop - list.clientHeight * 0.44 + el.clientHeight * 0.5
  list.scrollTo({ top: Math.max(0, target), behavior: smooth ? 'smooth' : 'instant' })
}

function setupLyricsInteraction() {
  const list = $('np-lyrics-list')
  const onBrowseScroll = () => {
    if (!state.lyrics.length) return
    if (!lyricsDragging && performance.now() - lyricsLastUserInput > 850) return
    lyricsBrowsing = true
    const focusY = list.scrollTop + list.clientHeight * 0.44
    let best = 0, bestD = Infinity
    for (let i = 0; i < list.children.length; i++) {
      const el = list.children[i]
      const d = Math.abs((el.offsetTop + el.clientHeight * 0.5) - focusY)
      if (d < bestD) { bestD = d; best = i }
    }
    if (best !== lyricsCenteredIdx || $('np-seek-guide').classList.contains('hidden')) {
      lyricsCenteredIdx = best
      applyLyricRowClasses(best, true)
      $('np-guide-time').textContent = clock(Math.max(0, state.lyrics[best].time))
      $('np-seek-guide').classList.remove('hidden')
    }
    if (!lyricsDragging) {
      clearTimeout(lyricsResumeTimer)
      lyricsResumeTimer = setTimeout(() => {
        lyricsBrowsing = false
        $('np-seek-guide').classList.add('hidden')
        applyLyricRowClasses(lastActiveLyricIdx, false)
        if (lastActiveLyricIdx >= 0) scrollToLyricRow(lastActiveLyricIdx, true)
      }, 3200)
    }
  }

  list.addEventListener('wheel', () => { lyricsLastUserInput = performance.now() }, { passive: true })
  list.addEventListener('scroll', onBrowseScroll, { passive: true })
  list.addEventListener('mousedown', (e) => {
    lyricsDragging = true
    lyricsDragMoved = false
    lyricsDragStartY = e.clientY
    lyricsDragStartScroll = list.scrollTop
    list.classList.add('dragging')
    clearTimeout(lyricsResumeTimer)
  })
  window.addEventListener('mousemove', (e) => {
    if (!lyricsDragging) return
    const dy = e.clientY - lyricsDragStartY
    if (!lyricsDragMoved && Math.abs(dy) < 5) return
    lyricsDragMoved = true
    lyricsLastUserInput = performance.now()
    list.scrollTop = lyricsDragStartScroll - dy
  })
  window.addEventListener('mouseup', () => {
    if (!lyricsDragging) return
    lyricsDragging = false
    list.classList.remove('dragging')
    if (lyricsDragMoved) {
      clearTimeout(lyricsResumeTimer)
      lyricsResumeTimer = setTimeout(() => {
        lyricsBrowsing = false
        $('np-seek-guide').classList.add('hidden')
        applyLyricRowClasses(lastActiveLyricIdx, false)
        if (lastActiveLyricIdx >= 0) scrollToLyricRow(lastActiveLyricIdx, true)
      }, 3200)
    }
  })

  $('np-guide-jump').addEventListener('click', () => {
    const line = state.lyrics[lyricsCenteredIdx]
    lyricsBrowsing = false
    $('np-seek-guide').classList.add('hidden')
    if (line) seek(Math.max(0, line.time - state.lyricOffset))
  })
}

// Mood Radio Engine
function buildTasteProfile() {
  const weights = new Map()
  const add = (tracks, w) => {
    for (const t of tracks) {
      const a = String(t.artist || '').split(/[/&、,，]/)[0].trim()
      if (a.length < 2 || a === 'UP主' || a === '群星') continue
      weights.set(a, (weights.get(a) || 0) + w)
    }
  }
  add(state.likes, 3)
  for (const pl of state.customLists) add(pl.tracks || [], 2)
  add(state.recent.slice(0, 40), 1.2)
  const topArtists = Array.from(weights.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5).map(x => x[0])
  const recentKeys = new Set(state.recent.slice(0, 25).map(trackKey))
  const summary = topArtists.length
    ? `已结合你的听歌品味：${topArtists.slice(0, 4).join(' · ')}`
    : '按全平台高口碑曲库精选 · 收藏或听歌越多越懂你的风格'
  return { topArtists, recentKeys, summary }
}

function parseCustomMood(note) {
  const s = note.trim()
  const rules = [
    [['累', '加班', '疲惫', '下班', '放松', '休息'], '放松 温柔 治愈'],
    [['开心', '快乐', '高兴', '元气', '好心情'], '轻快 开心 流行'],
    [['难过', 'emo', '伤心', '失恋', '孤单', '深夜', '失眠'], '深夜 抒情 治愈'],
    [['运动', '跑步', '健身', '燃', '热血', '提神'], '高燃 运动 节奏'],
    [['学习', '工作', '专注', '看书', '静心', '安静'], '专注 纯音乐 轻音乐'],
    [['下雨', '雨天', '怀旧', '老歌', '回忆'], '雨天 怀旧 经典老歌'],
    [['开车', '兜风', '旅行', '海边'], '兜风 律动 R&B'],
    [['粤语', '港乐'], '粤语 经典 港乐'],
  ]
  const kws = rules.filter(r => r[0].some(t => s.includes(t))).map(r => r[1])
  return { label: s.slice(0, 16), kws: kws.length ? kws : [s] }
}

async function generateMoodMix(presetId = state.moodPreset, note = state.moodNote) {
  const ready = connectedServices().filter(s => s !== 'apple' && s !== 'bilibili')
  if (!ready.length) { state.moodTracks = []; renderMain(); return }
  const preset = MOODS.find(m => m.id === presetId) || MOODS[0]
  const profile = buildTasteProfile()
  const cleanNote = note.trim()
  const parsed = cleanNote ? parseCustomMood(cleanNote) : null
  let label = parsed ? parsed.label : preset.title
  const tagPool = parsed ? parsed.kws : preset.tags
  let queryTags = [tagPool[Math.floor(Math.random() * tagPool.length)]]
  let usedAI = false

  state.moodPreset = preset.id
  state.moodLabel = label
  state.moodLoading = true
  renderMain()

  const aiCfg = getAIConfig()
  if (aiCfg.enabled) {
    const aiRec = await window.harbor.aiMoodQueries({
      note: cleanNote,
      topArtists: profile.topArtists.slice(0, 3),
      presetTitle: preset.title,
      config: aiCfg,
    }).catch(() => null)
    if (aiRec && Array.isArray(aiRec.queries) && aiRec.queries.length) {
      label = aiRec.label || label
      state.moodLabel = label
      queryTags = aiRec.queries
      usedAI = true
    }
  }

  const tastePool = []
  const moodPool = []
  const tasks = []

  ready.slice(0, 2).forEach((svc, i) => {
    const tag = queryTags[i % queryTags.length]
    tasks.push((async () => {
      try {
        const sr = await window.harbor.request({ source: svc, op: 'search', arg: tag })
        const pls = (sr.playlists || []).slice(0, 4)
        if (pls.length) {
          const pl = pls[Math.floor(Math.random() * pls.length)]
          const detail = await window.harbor.request({ source: svc, op: 'playlist', arg: pl.id }).catch(() => null)
          if (detail?.tracks?.length) moodPool.push(...detail.tracks.sort(() => Math.random() - 0.5).slice(0, 16))
        }
        if (sr.tracks?.length) moodPool.push(...sr.tracks.sort(() => Math.random() - 0.5).slice(0, 10))
      } catch {}
    })())
  })
  if (usedAI && queryTags.length > 2) {
    queryTags.slice(2, 4).forEach((extraTag, i) => {
      const svc = ready[(i + 2) % ready.length]
      tasks.push((async () => {
        try {
          const sr = await window.harbor.request({ source: svc, op: 'search', arg: extraTag })
          if (sr.tracks?.length) moodPool.push(...sr.tracks.sort(() => Math.random() - 0.5).slice(0, 10))
        } catch {}
      })())
    })
  }

  const pickedArtists = [...profile.topArtists].sort(() => Math.random() - 0.5).slice(0, 2)
  pickedArtists.forEach((artist, i) => {
    const svc = ready[i % ready.length]
    const q = cleanNote ? artist : `${artist} ${preset.mod}`
    tasks.push((async () => {
      try {
        const sr = await window.harbor.request({ source: svc, op: 'search', arg: q })
        if (sr.tracks?.length) tastePool.push(...sr.tracks.sort(() => Math.random() - 0.5).slice(0, 12))
      } catch {}
    })())
  })

  await Promise.all(tasks)
  const seen = new Set()
  const dedup = (arr) => {
    const fresh = [], heard = []
    for (const t of arr) {
      const sig = `${normStr(stripMeta(t.title))}|${normStr(String(t.artist || '').split(/[/&、,，]/)[0])}`
      if (!sig || seen.has(sig)) continue
      seen.add(sig)
      if (profile.recentKeys.has(trackKey(t))) heard.push(t)
      else fresh.push(t)
    }
    return [...fresh.sort(() => Math.random() - 0.5), ...heard.sort(() => Math.random() - 0.5)]
  }
  const tClean = dedup(tastePool)
  const mClean = dedup(moodPool)
  const merged = []
  let ti = 0, mi = 0
  while (merged.length < 28 && (ti < tClean.length || mi < mClean.length)) {
    if (ti < tClean.length) merged.push(tClean[ti++])
    if (merged.length < 28 && ti < tClean.length && merged.length % 3 === 1) merged.push(tClean[ti++])
    if (merged.length < 28 && mi < mClean.length) merged.push(mClean[mi++])
  }
  state.moodTracks = merged
  state.moodHeadline = (pickedArtists.length ? `「${label}」× 你的常听品味` : `「${label}」跨平台精选`) + (usedAI ? ' · AI 挑选' : '')
  state.moodLoading = false
  renderMain()
}

// Bilibili Video Mode
async function openBiliVideo(track) {
  try {
    const ck = await window.harbor.request({ source: 'bilibili', op: 'cookies' })
    if (ck?.cookies) await window.harbor.setBiliCookies(ck.cookies)
  } catch {}
  activeAudio.pause()
  go({ type: 'biliVideo', track })
}

// Likes & Custom Playlists
function toggleLike(track) {
  const k = trackKey(track)
  if (state.likes.some(x => trackKey(x) === k)) {
    state.likes = state.likes.filter(x => trackKey(x) !== k)
    notify('已取消喜欢')
  } else {
    state.likes = [track, ...state.likes]
    notify('已加入我喜欢的')
  }
  persistState()
  updatePlaybackUI()
  renderMain()
}

function toggleSaveMix(mix) {
  const k = mixKey(mix)
  if (state.savedMixes.some(x => mixKey(x) === k)) {
    state.savedMixes = state.savedMixes.filter(x => mixKey(x) !== k)
    notify('已取消收藏歌单')
  } else {
    state.savedMixes = [mix, ...state.savedMixes]
    notify('已收藏到我的歌单')
  }
  persistState()
  renderMain()
}

// UI Rendering
function renderSidebar() {
  document.querySelectorAll('.sidebar .nav-item[data-page]').forEach(btn => {
    const pg = btn.dataset.page
    btn.classList.toggle('active', state.page.type === pg && !state.filter)
  })
  const svcs = connectedServices()
  const box = $('sidebar-platforms')
  if (!svcs.length) {
    box.innerHTML = `<button class="nav-item" id="nav-add-plat"><span class="ico">＋</span><span>去添加音乐平台</span></button>`
    $('nav-add-plat').onclick = () => go({ type: 'accounts' })
    return
  }
  box.innerHTML = svcs.map(id => {
    const s = SVC_MAP[id]
    const active = (state.page.type === 'home' && state.filter === id) || (id === 'apple' && state.page.type === 'appleWeb')
    return `
      <button class="nav-item ${active ? 'active' : ''}" data-svc="${id}">
        <span class="plat-badge" style="background:${s.tint}">${s.badge}</span>
        <span>${s.short}</span>
        <span class="plat-dot"></span>
      </button>
    `
  }).join('')
  box.querySelectorAll('[data-svc]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.svc
      if (id === 'apple') go({ type: 'appleWeb' })
      else go({ type: 'home' }, id)
    }
  })
}

function renderTopbar() {
  const count = connectedServices().length
  $('btn-accounts-pill').textContent = count ? `已连 ${count} 平台` : '登录账号'
}

function renderSongRowsHTML(tracks) {
  const curKey = state.current ? trackKey(state.current) : ''
  const likedSet = new Set(state.likes.map(trackKey))
  return tracks.map((t, i) => {
    const k = trackKey(t)
    const active = k === curKey
    const liked = likedSet.has(k)
    const s = SVC_MAP[t.source] || SERVICES[0]
    return `
      <div class="song-row ${active ? 'active' : ''}" data-track-idx="${i}">
        <div class="sr-main">
          <img class="sr-cover" src="${esc(thumbUrl(t.cover, 120))}" loading="lazy" onerror="this.style.visibility='hidden'" />
          <div class="sr-info">
            <div class="sr-title">${esc(t.title)}</div>
            <div class="sr-artist">${esc(t.artist)}</div>
          </div>
        </div>
        <div class="sr-album">${esc(t.album || '')}</div>
        <div><span class="sr-pill" style="background:${s.tint}1a;color:${s.tint}">${s.short}</span></div>
        <div class="sr-dur mono">${t.duration ? clock(t.duration) : '—'}</div>
        <div class="sr-actions">
          <button class="icon-btn sm ${liked ? 'on' : ''}" data-act="like" title="喜欢">${liked ? '♥' : '♡'}</button>
          <button class="icon-btn sm" data-act="addpl" title="添加到歌单">＋</button>
          <button class="icon-btn sm" data-act="queue" title="加入队列">☰</button>
        </div>
      </div>
    `
  }).join('')
}

function bindSongRows(container, tracks) {
  container.querySelectorAll('.song-row').forEach(row => {
    const idx = Number(row.dataset.trackIdx)
    const t = tracks[idx]
    row.addEventListener('click', (e) => {
      const actBtn = e.target.closest('[data-act]')
      if (actBtn) {
        e.stopPropagation()
        const act = actBtn.dataset.act
        if (act === 'like') toggleLike(t)
        else if (act === 'addpl') openAddToPlaylistModal(t)
        else if (act === 'queue') {
          if (!state.queue.some(x => trackKey(x) === trackKey(t))) { state.queue.push(t); notify('已加入播放队列') }
          else notify('已在播放队列中')
        }
        return
      }
      playTrack(t, tracks)
    })
    row.addEventListener('contextmenu', (e) => {
      e.preventDefault()
      showTrackContextMenu(e.clientX, e.clientY, t, tracks)
    })
  })
}

function renderMain() {
  const el = $('main-content')
  const p = state.page

  if (p.type === 'accounts') { renderAccountsPage(el); return }
  if (p.type === 'mood') { renderMoodPage(el); return }
  if (p.type === 'appleWeb') {
    const q = p.query ? `https://music.apple.com/cn/search?term=${encodeURIComponent(p.query)}` : 'https://music.apple.com/cn/browse'
    el.innerHTML = `
      <div class="webview-shell">
        <div class="webview-bar">
          <div class="page-title" style="font-size:20px">Apple Music 官方网页播放器</div>
          <div style="flex:1"></div>
          <button class="action-btn" id="am-browser">用浏览器打开</button>
          <button class="action-btn" id="am-home">返回主页</button>
        </div>
        <webview id="am-wv" class="webview-el" src="${esc(q)}" allowpopups></webview>
      </div>`
    $('am-browser').onclick = () => window.harbor.openExternal(q)
    $('am-home').onclick = () => { $('am-wv').src = 'https://music.apple.com/cn/browse' }
    return
  }
  if (p.type === 'biliVideo') {
    const bvid = String(p.track.id).split(':')[0]
    el.innerHTML = `
      <div class="webview-shell">
        <div class="webview-bar">
          <div class="page-title" style="font-size:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.track.title)}</div>
          <div style="flex:1"></div>
          <button class="action-btn strong" id="bv-audio">切回纯音频听歌</button>
        </div>
        <webview class="webview-el" src="https://www.bilibili.com/video/${esc(bvid)}" allowpopups></webview>
      </div>`
    $('bv-audio').onclick = () => { state.biliVideoMode = false; persistState(); playAudioOnly(p.track, state.queue); go({ type: 'home' }, 'bilibili') }
    return
  }

  const rawTracks = getCurrentPageTracks()
  const rawMixes = getCurrentPageMixes()
  const artists = getCurrentPageArtists()
  const q = state.localFilter.trim().toLowerCase()
  const tracks = q && p.type !== 'mine' ? rawTracks.filter(t => `${t.title} ${t.artist} ${t.album || ''}`.toLowerCase().includes(q)) : rawTracks
  const mixes = q && p.type === 'mine' ? rawMixes.filter(m => `${m.name} ${SVC_MAP[m.source]?.name || ''}`.toLowerCase().includes(q)) : rawMixes

  let title = '发现音乐'
  if (p.type === 'home' && state.filter) title = SVC_MAP[state.filter].name
  else if (p.type === 'daily') title = '每日推荐'
  else if (p.type === 'likes') title = '我喜欢的'
  else if (p.type === 'recent') title = '最近播放'
  else if (p.type === 'mine') title = '我的歌单'
  else if (p.type === 'queue') title = '播放队列'
  else if (p.type === 'search') title = `“${p.query}” 的搜索结果`
  else if (p.type === 'list') title = p.mix.name
  else if (p.type === 'artist') title = p.artist.name

  const canFilterLocal = ['list', 'artist', 'mine', 'likes', 'recent'].includes(p.type)
  const svcs = connectedServices().filter(s => s !== 'apple')

  let html = `
    <div class="page-head">
      <div>
        ${p.type === 'home' && !state.filter ? `<div class="page-kicker">${new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })}</div>` : ''}
        <div class="page-title">${esc(title)}</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        ${state.filter === 'bilibili' ? `
          <div class="seg">
            <button id="bili-mode-audio" class="${!state.biliVideoMode ? 'active' : ''}">音频听歌</button>
            <button id="bili-mode-video" class="${state.biliVideoMode ? 'active' : ''}">视频 MV</button>
          </div>` : ''}
        ${p.type === 'list' && !p.mix.id.startsWith('local:') ? `
          <button class="action-btn ${state.savedMixes.some(m => mixKey(m) === mixKey(p.mix)) ? 'strong' : ''}" id="btn-save-mix">
            ${state.savedMixes.some(m => mixKey(m) === mixKey(p.mix)) ? '已收藏歌单' : '收藏歌单'}
          </button>` : ''}
        ${p.type === 'mine' ? `<button class="action-btn" id="btn-new-pl">＋ 新建歌单</button>` : ''}
        ${canFilterLocal ? `<input id="local-filter-input" value="${esc(state.localFilter)}" placeholder="在列表内筛选…" style="height:30px;padding:0 12px;border-radius:999px;border:1px solid var(--hairline);background:var(--card-bg);color:var(--ink);font-size:12px;outline:none;width:170px" />` : ''}
      </div>
    </div>
  `

  // Platform Filter Tabs
  if (['search', 'likes', 'recent', 'daily', 'mine'].includes(p.type) && svcs.length > 1) {
    html += `<div class="filter-tabs">
      <button class="tab-pill ${!state.filter ? 'active' : ''}" data-ft="">全部</button>
      ${svcs.map(id => `<button class="tab-pill ${state.filter === id ? 'active' : ''}" data-ft="${id}">${SVC_MAP[id].short}</button>`).join('')}
    </div>`
  }

  if (state.loading) {
    html += `<div class="empty-state">正在拉取曲库…</div>`
    el.innerHTML = html
    return
  }

  if (!connectedServices().length && ['home', 'search', 'daily', 'mine'].includes(p.type)) {
    html += `<div class="empty-state"><div class="empty-ico">♪</div><div>尚未登录或启用任何音乐平台，请先前往「平台账号」添加你常用的音乐平台</div><button class="action-btn strong" id="go-acc-empty">前往平台账号</button></div>`
    el.innerHTML = html
    $('go-acc-empty').onclick = () => go({ type: 'accounts' })
    return
  }

  // Search 2-Column Layout (Artists + Songs left, Playlists right)
  if (p.type === 'search') {
    html += `<div class="search-split"><div>`
    if (artists.length) {
      html += `<div class="section-head"><div class="section-title">相关艺人</div></div>
        <div class="artist-strip">${artists.slice(0, 6).map((a, i) => `
          <div class="artist-card" data-artist-idx="${i}">
            <img src="${esc(thumbUrl(a.avatar, 120))}" onerror="this.style.visibility='hidden'" />
            <div>
              <div style="font-size:13.5px;font-weight:600">${esc(a.name)}</div>
              <div style="font-size:11px;color:var(--ink-2);margin-top:2px">${SVC_MAP[a.source]?.short || ''}</div>
            </div>
          </div>`).join('')}
        </div>`
    }
    if (tracks.length) {
      html += `<div class="section-head"><div class="section-title">单曲</div><span class="count-pill">${tracks.length} 首</span><div class="spacer"></div><button class="action-btn strong" id="btn-play-all">▶ 播放全部</button></div>`
      html += `<div id="song-list-box">${renderSongRowsHTML(tracks)}</div>`
    }
    html += `</div>`
    if (mixes.length) {
      html += `<div><div class="section-head"><div class="section-title" style="font-size:16px">相关歌单</div><span class="count-pill">${mixes.length}</span></div>
        ${mixes.map((m, i) => `
          <div class="mix-compact" data-mix-idx="${i}">
            <img src="${esc(thumbUrl(m.cover, 120))}" loading="lazy" />
            <div style="min-width:0">
              <div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.name)}</div>
              <div style="font-size:11px;color:var(--ink-2);margin-top:2px">${SVC_MAP[m.source]?.short || ''}</div>
            </div>
          </div>`).join('')}
      </div>`
    }
    html += `</div>`
  } else {
    if (mixes.length) {
      const shown = p.type === 'home' ? mixes.slice(state.mixStart, state.mixStart + 6).concat(mixes.slice(0, Math.max(0, state.mixStart + 6 - mixes.length))).slice(0, 6) : mixes
      html += `<div class="section-head"><div class="section-title">${p.type === 'home' ? '推荐歌单' : '歌单'}</div><div class="spacer"></div>${p.type === 'home' && mixes.length > 6 ? `<button class="link-btn" id="btn-shuffle-mix">↻ 换一批</button>` : ''}</div>
        <div class="mix-grid">${shown.map((m, i) => `
          <div class="mix-card" data-mix-idx="${i}">
            <div class="mix-cover-wrap"><img src="${esc(thumbUrl(m.cover, 240))}" loading="lazy" /></div>
            <div class="mix-name">${esc(m.name)}</div>
            <div class="mix-src">${m.id.startsWith('local:') ? '自建歌单' : (SVC_MAP[m.source]?.short || '')}</div>
          </div>`).join('')}
        </div>`
      el.dataset.shownMixes = '1'
      window._shownMixes = shown
    }
    if (tracks.length) {
      const useBiliCards = state.filter === 'bilibili' && p.type === 'home'
      html += `<div class="section-head">
        <div class="section-title">${p.type === 'home' ? (useBiliCards ? 'B 站音乐精选推荐' : '单曲推荐') : '歌曲列表'}</div>
        <span class="count-pill">${tracks.length} 首</span>
        <div class="spacer"></div>
        ${p.type === 'recent' ? `<button class="action-btn" id="btn-clear-recent">清空记录</button>` : ''}
        <button class="action-btn strong" id="btn-play-all">▶ 播放全部</button>
      </div>`
      if (useBiliCards) {
        html += `<div class="bili-grid" id="bili-card-box">${tracks.map((t, i) => `
          <div class="bili-card" data-track-idx="${i}">
            <div class="bili-thumb-wrap">
              <img src="${esc(thumbUrl(t.cover, 400))}" loading="lazy" />
              ${t.duration ? `<span class="bili-dur mono">${clock(t.duration)}</span>` : ''}
            </div>
            <div class="mix-name">${esc(t.title)}</div>
            <div class="mix-src">${esc(t.artist)}</div>
          </div>`).join('')}
        </div>`
      } else {
        html += `<div class="song-table-head"><div>歌曲 / 歌手</div><div>专辑</div><div>平台</div><div style="text-align:right">时长</div><div></div></div>
        <div id="song-list-box">${renderSongRowsHTML(tracks)}</div>`
      }
    }
    if (!mixes.length && !tracks.length) {
      html += `<div class="empty-state"><div class="empty-ico">♪</div><div>暂无可显示的歌曲</div></div>`
    }
  }

  el.innerHTML = html

  // Bind events
  el.querySelectorAll('[data-ft]').forEach(b => {
    b.onclick = () => { state.filter = b.dataset.ft || null; renderMain() }
  })
  if ($('bili-mode-audio')) $('bili-mode-audio').onclick = () => { state.biliVideoMode = false; persistState(); renderMain() }
  if ($('bili-mode-video')) $('bili-mode-video').onclick = () => { state.biliVideoMode = true; persistState(); renderMain() }
  if ($('btn-save-mix')) $('btn-save-mix').onclick = () => toggleSaveMix(p.mix)
  if ($('btn-new-pl')) $('btn-new-pl').onclick = () => openCreatePlaylistModal()
  if ($('btn-clear-recent')) $('btn-clear-recent').onclick = () => { state.recent = []; persistState(); renderMain() }
  if ($('btn-play-all')) $('btn-play-all').onclick = () => { if (tracks.length) playTrack(tracks[0], tracks) }
  if ($('btn-shuffle-mix')) $('btn-shuffle-mix').onclick = () => { state.mixStart = (state.mixStart + 6) % mixes.length; renderMain() }
  if ($('local-filter-input')) {
    const inp = $('local-filter-input')
    inp.oninput = () => { state.localFilter = inp.value; renderMain(); $('local-filter-input')?.focus() }
  }
  el.querySelectorAll('[data-artist-idx]').forEach(c => {
    c.onclick = () => go({ type: 'artist', artist: artists[Number(c.dataset.artistIdx)], owner: artists[Number(c.dataset.artistIdx)].source })
  })
  const mixSourceList = p.type === 'search' ? mixes : (window._shownMixes || mixes)
  el.querySelectorAll('[data-mix-idx]').forEach(c => {
    c.onclick = () => {
      const m = mixSourceList[Number(c.dataset.mixIdx)]
      go({ type: 'list', mix: m, owner: m.id.startsWith('local:') ? null : m.source })
    }
  })
  if ($('song-list-box')) bindSongRows($('song-list-box'), tracks)
  if ($('bili-card-box')) {
    $('bili-card-box').querySelectorAll('.bili-card').forEach(card => {
      const t = tracks[Number(card.dataset.trackIdx)]
      card.addEventListener('click', () => playTrack(t, tracks))
      card.addEventListener('contextmenu', (e) => { e.preventDefault(); showTrackContextMenu(e.clientX, e.clientY, t, tracks) })
    })
  }
}

function renderMoodPage(el) {
  const profile = buildTasteProfile()
  el.innerHTML = `
    <div class="page-head">
      <div>
        <div class="page-kicker">为你定制 · 跨平台智能选歌</div>
        <div class="page-title">今日心情漫游</div>
        <div class="page-sub">✦ ${esc(profile.summary)}</div>
      </div>
      <div style="display:flex;gap:8px">
        ${state.moodTracks.length ? `
          <button class="action-btn" id="mood-save">＋ 存为歌单</button>
          <button class="action-btn strong" id="mood-play">▶ 一键无缝连播</button>` : ''}
      </div>
    </div>
    <div class="mood-grid">
      ${MOODS.map(m => {
        const active = state.moodPreset === m.id && !state.moodNote.trim()
        return `<button class="mood-card ${active ? 'active' : ''}" data-mood="${m.id}" style="${active ? `background:linear-gradient(135deg,${m.tint},${m.tint}cc)` : ''}">
          <div class="mood-ico" style="background:${active ? 'rgba(255,255,255,0.22)' : m.tint + '22'};color:${active ? '#fff' : m.tint}">${m.ico}</div>
          <div>
            <div style="font-size:13.5px;font-weight:700">${m.title}</div>
            <div style="font-size:11px;opacity:0.78;margin-top:2px">${m.sub}</div>
          </div>
        </button>`
      }).join('')}
    </div>
    <div class="mood-prompt-bar">
      <span>💬</span>
      <input id="mood-note-input" value="${esc(state.moodNote)}" placeholder="也可以直接写一句今天的心情或场景，例如：刚加班完有点累，想听温柔的老歌…" />
      <button class="action-btn" id="mood-gen-btn" ${state.moodLoading ? 'disabled' : ''}>↻ ${state.moodTracks.length ? '换一批' : '生成歌单'}</button>
    </div>
    ${state.moodLoading ? `<div class="empty-state">正在结合你的听歌口味与今日心情跨平台挑歌…</div>`
      : (!state.moodTracks.length ? `<div class="empty-state"><div class="empty-ico">✧</div><div>点选上方任意心情卡片，1 秒为你生成今日专属歌单</div></div>`
        : `<div class="section-head"><div class="section-title">${esc(state.moodHeadline)}</div><span class="count-pill">${state.moodTracks.length} 首</span></div>
           <div id="mood-list-box">${renderSongRowsHTML(state.moodTracks)}</div>`)}
  `
  el.querySelectorAll('[data-mood]').forEach(b => {
    b.onclick = () => { state.moodNote = ''; generateMoodMix(b.dataset.mood, '') }
  })
  $('mood-note-input').oninput = (e) => { state.moodNote = e.target.value }
  $('mood-note-input').onkeydown = (e) => { if (e.key === 'Enter' && state.moodNote.trim()) generateMoodMix(state.moodPreset, state.moodNote) }
  $('mood-gen-btn').onclick = () => generateMoodMix(state.moodPreset, state.moodNote)
  if ($('mood-play')) $('mood-play').onclick = () => playTrack(state.moodTracks[0], state.moodTracks)
  if ($('mood-save')) $('mood-save').onclick = () => {
    const name = `心情漫游 · ${state.moodLabel}`
    state.customLists.unshift({ id: String(Date.now()), name, tracks: [...state.moodTracks] })
    persistState()
    notify(`已保存歌单「${name}」`)
  }
  if ($('mood-list-box')) bindSongRows($('mood-list-box'), state.moodTracks)
  if (!state.moodTracks.length && !state.moodLoading && connectedServices().length) {
    generateMoodMix(state.moodPreset, state.moodNote)
  }
}

function renderAccountsPage(el) {
  el.innerHTML = `
    <div class="page-head">
      <div>
        <div class="page-title">平台账号</div>
        <div class="page-sub">只在下方已登录或已启用的平台才会展示在左侧栏、发现与搜索结果中。会话以 0600 私有文件保存在本地。</div>
      </div>
    </div>
    <div class="account-list">
      ${SERVICES.map(s => {
        const prof = state.accounts[s.id]
        const enabled = (s.id === 'kuwo' && state.kuwoEnabled) || (s.id === 'apple' && state.appleWebEnabled)
        const descMap = {
          huawei: '应用内授权 · 实际播放权限以账号为准',
          netease: '扫码登录后同步歌单、每日推荐与官方 YRC 真逐字歌词',
          qq: '手机 QQ 扫码登录 · 支持全网歌单/艺人搜索与跨平台版权补全',
          kugou: '酷狗 App 扫码登录 · 每日推荐与完整曲库',
          kuwo: '免扫码按需启用 · 热歌榜、搜索与无损播放',
          bilibili: 'B 站 App 扫码登录 · 支持多 P 合集自动展开与视频 MV 双模式',
          apple: '打开 Apple Music 官方网页，播放取决于账户订阅和网页支持',
        }
        return `
          <div class="account-card">
            <div class="plat-badge lg" style="background:${s.tint}">${s.badge}</div>
            <div class="account-info">
              <div class="account-name">
                <span>${s.name}</span>
                ${prof ? `<span class="status-tag">已登录</span>` : (enabled ? `<span class="status-tag">已启用</span>` : '')}
              </div>
              <div class="account-desc">${prof ? esc(prof.nickname || s.name) : descMap[s.id]}</div>
            </div>
            <div>
              ${s.id === 'kuwo' ? `<button class="action-btn ${!state.kuwoEnabled ? 'strong' : ''}" data-acc-act="toggle-kuwo">${state.kuwoEnabled ? '停用' : '启用'}</button>`
                : s.id === 'apple' ? `<button class="action-btn ${!state.appleWebEnabled ? 'strong' : ''}" data-acc-act="toggle-apple">${state.appleWebEnabled ? '停用' : '启用'}</button>`
                : prof ? `<button class="action-btn" data-acc-act="logout" data-svc="${s.id}">退出登录</button>`
                : `<button class="action-btn strong" data-acc-act="login" data-svc="${s.id}">${s.qr ? '扫码登录' : '登录'}</button>`}
            </div>
          </div>`
      }).join('')}
    </div>
  `
  el.querySelectorAll('[data-acc-act]').forEach(btn => {
    btn.onclick = async () => {
      const act = btn.dataset.accAct
      const svc = btn.dataset.svc
      if (act === 'toggle-kuwo') { state.kuwoEnabled = !state.kuwoEnabled; pageCache.clear(); persistState(); renderSidebar(); renderTopbar(); renderMain() }
      else if (act === 'toggle-apple') { state.appleWebEnabled = !state.appleWebEnabled; persistState(); renderSidebar(); renderTopbar(); renderMain() }
      else if (act === 'logout') {
        await window.harbor.request({ source: svc, op: 'logout' }).catch(() => {})
        delete state.accounts[svc]
        pageCache.clear()
        renderSidebar(); renderTopbar(); renderMain()
        notify(`已退出 ${SVC_MAP[svc].name}`)
      } else if (act === 'login') {
        if (svc === 'huawei') {
          try {
            notify('正在打开华为官方登录窗口…')
            const res = await window.harbor.request({ source: 'huawei', op: 'login' })
            if (res?.profile) {
              state.accounts.huawei = res.profile
              state.huaweiEnabled = true
              pageCache.clear()
              renderSidebar(); renderTopbar(); renderMain()
              notify('华为音乐 · 登录成功')
            }
          } catch (err) { notify(err.message || '华为登录取消或失败') }
        } else {
          openQRLoginModal(svc)
        }
      }
    }
  })
}

// Modals (QR Login, Settings, Add to Playlist)
let qrPollTimer = null
async function openQRLoginModal(svc) {
  const s = SVC_MAP[svc]
  showModal(`
    <div style="text-align:center">
      <div style="font-size:18px;font-weight:700;margin-bottom:6px">${s.name} · 扫码登录</div>
      <div id="qr-status" style="font-size:12.5px;color:var(--ink-2);margin-bottom:16px">正在生成二维码…</div>
      <div id="qr-img-wrap" style="width:210px;height:210px;margin:0 auto 18px;border-radius:14px;background:#fff;display:flex;align-items:center;justify-content:center;padding:10px"></div>
      <button class="action-btn" id="qr-cancel">取消</button>
    </div>
  `)
  $('qr-cancel').onclick = () => { clearInterval(qrPollTimer); hideModal() }
  try {
    const res = await window.harbor.request({ source: svc, op: 'qr' })
    const wrap = $('qr-img-wrap')
    if (res.image) {
      wrap.innerHTML = `<img src="data:image/png;base64,${res.image}" style="width:100%;height:100%;object-fit:contain" />`
    } else if (res.qrText) {
      wrap.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(res.qrText)}" style="width:100%;height:100%;object-fit:contain" />`
    }
    $('qr-status').textContent = `请打开 ${s.name} 手机 App 扫描上方二维码`
    clearInterval(qrPollTimer)
    qrPollTimer = setInterval(async () => {
      try {
        const st = await window.harbor.request({ source: svc, op: 'poll' })
        if (st.status === 'scanned') $('qr-status').textContent = '已扫码，请在手机上点击确认…'
        else if (st.status === 'expired') { $('qr-status').textContent = '二维码已过期，请关闭重试'; clearInterval(qrPollTimer) }
        else if (st.status === 'success') {
          clearInterval(qrPollTimer)
          state.accounts[svc] = st.profile || { nickname: s.name }
          pageCache.clear()
          hideModal()
          renderSidebar(); renderTopbar(); renderMain()
          notify(`${s.name} · 登录成功`)
        }
      } catch {}
    }, 2000)
  } catch (err) {
    $('qr-status').textContent = err.message || '获取二维码失败'
  }
}

async function openSettingsModal() {
  const bytes = await window.harbor.getCacheSize()
  const ver = await window.harbor.getVersion()
  const mb = (bytes / (1024 * 1024)).toFixed(1)
  showModal(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <div style="font-size:20px;font-weight:700">设置</div>
      <button class="icon-btn" id="set-close">✕</button>
    </div>
    <div class="setting-row">
      <div><div class="setting-title">首选音质</div><div class="setting-desc">实际音质取决于各平台账号会员权益</div></div>
      <div class="seg">
        <button data-q="exhigh" class="${state.quality === 'exhigh' ? 'active' : ''}">高品质</button>
        <button data-q="lossless" class="${state.quality === 'lossless' ? 'active' : ''}">无损优先</button>
      </div>
    </div>
    <div class="setting-row">
      <div><div class="setting-title">无缝切歌（AutoMix）</div><div class="setting-desc">分析片头响度和节拍，自动调整淡入淡出</div></div>
      <div class="seg">
        <button data-m="smart" class="${state.mixMode === 'smart' ? 'active' : ''}">智能混音</button>
        <button data-m="standard" class="${state.mixMode === 'standard' ? 'active' : ''}">柔和</button>
        <button data-m="off" class="${state.mixMode === 'off' ? 'active' : ''}">关闭</button>
      </div>
    </div>
    <div class="setting-row">
      <div><div class="setting-title">自动切换音源</div><div class="setting-desc">关闭后可单独验证每个平台的播放权益</div></div>
      <input type="checkbox" id="set-source-fallback" ${state.sourceFallback ? 'checked' : ''} />
    </div>
    <div class="setting-row">
      <div><div class="setting-title">同步听歌记录</div><div class="setting-desc">播放满 30 秒上报至网易云 / 华为音乐，优化每日推荐与年报</div></div>
      <input type="checkbox" id="set-sync" ${state.syncHistory ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--accent)" />
    </div>
    <div class="setting-row">
      <div><div class="setting-title">桌面悬浮歌词</div><div class="setting-desc">在 Windows 桌面置顶显示可拖动的半透明实时歌词条</div></div>
      <input type="checkbox" id="set-dlyrics" ${state.desktopLyrics ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--accent)" />
    </div>
    <div class="setting-row">
      <div><div class="setting-title">歌词字体</div><div class="setting-desc">播放页歌词高分渲染字体</div></div>
      <div class="seg">
        <button data-lf="system" class="${state.lyricFont === 'system' ? 'active' : ''}">默认</button>
        <button data-lf="songti" class="${state.lyricFont === 'songti' ? 'active' : ''}">宋体</button>
        <button data-lf="kaiti" class="${state.lyricFont === 'kaiti' ? 'active' : ''}">楷体</button>
      </div>
    </div>
    <div class="setting-row">
      <div><div class="setting-title">本地缓存</div><div class="setting-desc" id="set-cache-desc">在线流式播放不存歌曲文件 · 当前封面与网页缓存约 ${mb} MB</div></div>
      <button class="action-btn" id="set-clear-cache">清理缓存</button>
    </div>
    <div class="setting-row" style="flex-direction:column;align-items:stretch;gap:8px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div><div class="setting-title">AI 增强（可选）</div><div class="setting-desc">自定义 OpenAI 兼容接口或本地 Ollama；关闭时保持原生规则解析</div></div>
        <input type="checkbox" id="set-ai-on" ${state.aiEnabled ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--accent)" />
      </div>
      <div id="set-ai-panel" style="display:${state.aiEnabled ? 'flex' : 'none'};flex-direction:column;gap:8px;padding:10px;border-radius:10px;background:var(--card-bg);border:1px solid var(--border)">
        <div style="display:flex;gap:6px;align-items:center;font-size:11.5px;color:var(--ink-2)">
          <span>快捷预设：</span>
          <button class="action-btn" style="height:24px;padding:0 10px;font-size:11px" data-ai-preset="deepseek">DeepSeek</button>
          <button class="action-btn" style="height:24px;padding:0 10px;font-size:11px" data-ai-preset="ollama">本地 Ollama</button>
          <button class="action-btn" style="height:24px;padding:0 10px;font-size:11px" data-ai-preset="openai">OpenAI</button>
        </div>
        <input id="set-ai-url" value="${esc(state.aiBaseURL)}" placeholder="接口地址，如 https://api.deepseek.com/v1" style="height:30px;padding:0 10px;border-radius:7px;border:1px solid var(--hairline);background:var(--main-bg);color:var(--ink);font-size:12px" />
        <input id="set-ai-model" value="${esc(state.aiModel)}" placeholder="模型名称，如 deepseek-chat" style="height:30px;padding:0 10px;border-radius:7px;border:1px solid var(--hairline);background:var(--main-bg);color:var(--ink);font-size:12px" />
        <input id="set-ai-key" type="password" value="${esc(state.aiAPIKey)}" placeholder="API Key（本地 Ollama 可留空）" style="height:30px;padding:0 10px;border-radius:7px;border:1px solid var(--hairline);background:var(--main-bg);color:var(--ink);font-size:12px" />
        <div style="display:flex;gap:10px;align-items:center">
          <button class="action-btn" style="height:28px;font-size:12px" id="set-ai-test">测试连接</button>
          <span id="set-ai-status" style="font-size:11.5px;color:var(--ink-2)"></span>
        </div>
      </div>
    </div>
    <div style="display:flex;align-items:center;justify-content:space-between;margin-top:16px">
      <div style="font-size:13px;color:var(--ink-2)">声屿 SoundHarbor Windows v${ver}</div>
      <div style="display:flex;gap:8px">
        <button class="action-btn" id="set-check-upd">检查更新</button>
        <button class="action-btn strong" id="set-done">完成</button>
      </div>
    </div>
  `)
  $('set-close').onclick = hideModal
  $('set-done').onclick = hideModal
  $('modal-box').querySelectorAll('[data-q]').forEach(b => b.onclick = () => { state.quality = b.dataset.q; persistState(); openSettingsModal() })
  $('modal-box').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { state.mixMode = b.dataset.m; cancelCrossfade(); void prepareAudioGraph().catch(() => {}); persistState(); updatePlaybackUI(); openSettingsModal() })
  $('modal-box').querySelectorAll('[data-lf]').forEach(b => b.onclick = () => { state.lyricFont = b.dataset.lf; persistState(); renderLyricsDOM(); openSettingsModal() })
  $('set-source-fallback').onchange = event => { state.sourceFallback = event.target.checked; cancelCrossfade(); persistState() }
  $('set-sync').onchange = (e) => { state.syncHistory = e.target.checked; persistState() }
  $('set-dlyrics').onchange = (e) => {
    state.desktopLyrics = e.target.checked
    persistState()
    lastOverlayLine = ''
    window.harbor.updateLyricsOverlay({ enabled: state.desktopLyrics, text: state.current ? `${state.current.title} - ${state.current.artist}` : '声屿 · SoundHarbor', sub: '', playing: state.playing })
    updatePlaybackUI()
  }
  $('set-clear-cache').onclick = async () => {
    await window.harbor.clearCache()
    $('set-cache-desc').textContent = '已清理完毕 · 当前缓存 0.0 MB'
    notify('已清理本地缓存')
  }
  $('set-ai-on').onchange = (e) => { state.aiEnabled = e.target.checked; $('set-ai-panel').style.display = state.aiEnabled ? 'flex' : 'none'; persistState() }
  $('set-ai-url').oninput = (e) => { state.aiBaseURL = e.target.value; persistState() }
  $('set-ai-model').oninput = (e) => { state.aiModel = e.target.value; persistState() }
  $('set-ai-key').oninput = (e) => { state.aiAPIKey = e.target.value; persistState() }
  $('modal-box').querySelectorAll('[data-ai-preset]').forEach(b => b.onclick = () => {
    const p = b.dataset.aiPreset
    if (p === 'deepseek') { state.aiBaseURL = 'https://api.deepseek.com/v1'; state.aiModel = 'deepseek-chat' }
    else if (p === 'ollama') { state.aiBaseURL = 'http://127.0.0.1:11434/v1'; state.aiModel = 'qwen2.5:3b'; state.aiAPIKey = '' }
    else if (p === 'openai') { state.aiBaseURL = 'https://api.openai.com/v1'; state.aiModel = 'gpt-4o-mini' }
    persistState(); openSettingsModal()
  })
  $('set-ai-test').onclick = async () => {
    const stEl = $('set-ai-status')
    stEl.textContent = '测试中…'; stEl.style.color = 'var(--ink-2)'
    const res = await window.harbor.aiTest(getAIConfig())
    stEl.textContent = res?.message || (res?.ok ? '连接成功' : '连接失败')
    stEl.style.color = res?.ok ? '#16a34a' : '#d97706'
  }
  $('set-check-upd').onclick = async () => {
    const button = $('set-check-upd')
    button.disabled = true
    try {
      const info = await window.harbor.checkUpdate()
      if (!info?.version) { notify('没有发现更高版本的 Windows 安装包'); return }
      if (!info.installed) {
        notify('发现新版，正在打开发布页')
        await window.harbor.openExternal('https://github.com/PAOPAOovo/SoundHarbor/releases')
        return
      }
      button.textContent = '准备更新…'
      await window.harbor.installUpdate()
    } catch (error) {
      notify(error.message || '更新失败')
    } finally {
      if (button.isConnected) {
        button.disabled = false
        button.textContent = '检查更新'
      }
    }
  }
}

function openCreatePlaylistModal(initialTrack = null) {
  showModal(`
    <div style="font-size:17px;font-weight:700;margin-bottom:12px">新建自建歌单</div>
    <input id="new-pl-name" placeholder="输入歌单名称…" style="width:100%;height:36px;padding:0 12px;border-radius:10px;border:1px solid var(--hairline);background:var(--card-bg);color:var(--ink);font-size:13.5px;margin-bottom:16px" />
    <div style="display:flex;justify-content:flex-end;gap:8px">
      <button class="action-btn" id="pl-cancel">取消</button>
      <button class="action-btn strong" id="pl-ok">创建</button>
    </div>
  `)
  $('pl-cancel').onclick = hideModal
  $('pl-ok').onclick = () => {
    const name = $('new-pl-name').value.trim()
    if (!name) return
    state.customLists.unshift({ id: String(Date.now()), name, tracks: initialTrack ? [initialTrack] : [] })
    persistState()
    hideModal()
    renderMain()
    notify(`已创建歌单「${name}」`)
  }
  $('new-pl-name').focus()
}

function openAddToPlaylistModal(track) {
  showModal(`
    <div style="font-size:17px;font-weight:700;margin-bottom:10px">添加到歌单</div>
    <div style="font-size:12.5px;color:var(--ink-2);margin-bottom:12px">${esc(track.title)} · ${esc(track.artist)}</div>
    <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:14px">
      ${state.customLists.map(pl => `<button class="nav-item" data-add-pl="${pl.id}"><span>▤</span><span>${esc(pl.name)}（${pl.tracks.length} 首）</span></button>`).join('') || '<div style="font-size:12.5px;color:var(--ink-2);padding:8px 0">暂无自建歌单</div>'}
    </div>
    <div style="display:flex;justify-content:space-between">
      <button class="action-btn" id="ap-new">＋ 新建歌单</button>
      <button class="action-btn" id="ap-close">关闭</button>
    </div>
  `)
  $('ap-close').onclick = hideModal
  $('ap-new').onclick = () => openCreatePlaylistModal(track)
  $('modal-box').querySelectorAll('[data-add-pl]').forEach(b => {
    b.onclick = () => {
      const pl = state.customLists.find(x => x.id === b.dataset.addPl)
      if (pl && !pl.tracks.some(x => trackKey(x) === trackKey(track))) {
        pl.tracks.push(track)
        persistState()
        notify(`已加入「${pl.name}」`)
      } else {
        notify('歌曲已在该歌单中')
      }
      hideModal()
    }
  })
}

function showModal(html) {
  $('modal-box').innerHTML = html
  $('modal-backdrop').classList.remove('hidden')
}
function hideModal() {
  clearInterval(qrPollTimer)
  $('modal-backdrop').classList.add('hidden')
}

function showTrackContextMenu(x, y, track, list) {
  const menu = $('ctx-menu')
  const liked = state.likes.some(i => trackKey(i) === trackKey(track))
  const items = []
  if (track.source === 'bilibili') {
    items.push({ label: '以视频 / MV 模式观看', fn: () => openBiliVideo(track) })
    items.push({ label: '仅播放音频（听歌模式）', fn: () => playAudioOnly(track, list) })
    const bvid = String(track.id).split(':')[0]
    items.push({ label: '展开 B 站分 P / 合集列表', fn: () => go({ type: 'list', mix: { id: `bvid:${bvid}`, source: 'bilibili', name: track.title, cover: track.cover }, owner: 'bilibili' }) })
  }
  items.push({ label: '搜索其他版本', fn: () => go({ type: 'search', query: `${track.title} ${track.artist}` }) })
  items.push({ label: `搜索 ${track.artist}`, fn: () => go({ type: 'search', query: track.artist }) })
  items.push({ label: liked ? '取消喜欢' : '加入喜欢', fn: () => toggleLike(track) })
  items.push({ label: '添加到歌单…', fn: () => openAddToPlaylistModal(track) })
  items.push({ label: '加入播放队列', fn: () => { if (!state.queue.some(i => trackKey(i) === trackKey(track))) { state.queue.push(track); notify('已加入播放队列') } } })

  menu.innerHTML = items.map((it, i) => `<button data-ci="${i}">${esc(it.label)}</button>`).join('')
  menu.style.left = `${Math.min(x, window.innerWidth - 200)}px`
  menu.style.top = `${Math.min(y, window.innerHeight - items.length * 36 - 12)}px`
  menu.classList.remove('hidden')
  menu.querySelectorAll('[data-ci]').forEach(b => {
    b.onclick = () => { menu.classList.add('hidden'); items[Number(b.dataset.ci)].fn() }
  })
}

// Playback UI Sync
function updateScrubbers() {
  const dur = Math.max(1, state.duration || 1)
  const cur = Math.min(dur, state.time || 0)
  $('pb-time').textContent = clock(cur)
  $('pb-dur').textContent = clock(state.duration || 0)
  $('pb-slider').max = dur
  $('pb-slider').value = cur
  $('np-time').textContent = clock(cur)
  $('np-dur').textContent = clock(state.duration || 0)
  $('np-slider').max = dur
  $('np-slider').value = cur
}

let mediaTrackKey = ''
function updatePlaybackUI() {
  const t = state.current
  if ('mediaSession' in navigator) {
    const key = t ? trackKey(t) : ''
    if (key !== mediaTrackKey) {
      mediaTrackKey = key
      navigator.mediaSession.metadata = t ? new MediaMetadata({
        title: t.title, artist: t.artist || '', album: t.album || '',
      }) : null
    }
    navigator.mediaSession.playbackState = t ? (state.playing ? 'playing' : 'paused') : 'none'
  }
  const liked = t && state.likes.some(x => trackKey(x) === trackKey(t))

  $('pb-play').textContent = state.preparing ? '…' : (state.playing ? '❚❚' : '▶')
  $('np-play').textContent = state.preparing ? '…' : (state.playing ? '❚❚' : '▶')
  $('pb-shuffle').classList.toggle('on', state.shuffle)
  $('np-shuffle').classList.toggle('on', state.shuffle)
  $('pb-repeat').classList.toggle('on', state.repeatOne)
  $('np-repeat').classList.toggle('on', state.repeatOne)
  $('pb-mix').classList.toggle('on', state.mixMode !== 'off')
  $('np-mix').classList.toggle('on', state.mixMode !== 'off')
  $('pb-lyrics-overlay').classList.toggle('on', state.desktopLyrics)
  $('pb-like').textContent = liked ? '♥' : '♡'
  $('pb-like').classList.toggle('on', Boolean(liked))
  $('np-like').textContent = liked ? '♥' : '♡'
  $('np-like').classList.toggle('on', Boolean(liked))

  const badgeText = state.mixingBadge || state.level
  $('pb-badge').textContent = badgeText
  $('pb-badge').classList.toggle('hidden', !badgeText)
  $('np-mix-badge').textContent = state.mixingBadge
  $('np-mix-badge').classList.toggle('hidden', !state.mixingBadge)

  $('np-vinyl').classList.toggle('spinning', state.playing)
  $('np-tonearm').classList.toggle('engaged', state.playing)

  if (t) {
    const cov = thumbUrl(t.cover, 160)
    const hiCov = thumbUrl(t.cover, 800)
    if (cov) { $('pb-cover').src = cov; $('pb-cover').classList.remove('hidden'); $('pb-cover-empty').classList.add('hidden') }
    else { $('pb-cover').classList.add('hidden'); $('pb-cover-empty').classList.remove('hidden') }
    $('pb-title').textContent = t.title
    $('pb-artist').textContent = `${t.artist} · ${SVC_MAP[t.source]?.short || ''}`

    $('np-title').textContent = t.title
    $('np-sub').textContent = [t.artist, t.album].filter(Boolean).join(' · ')
    $('np-cover').src = hiCov || cov || ''
    $('np-backdrop').style.backgroundImage = hiCov ? `url("${hiCov}")` : 'none'
    $('np-source-badge').textContent = `${SVC_MAP[t.source]?.name || ''}${state.level ? ' · ' + state.level : ''}`
  }
  renderQueueDrawer()
}

function renderQueueDrawer() {
  $('qd-count').textContent = `${state.queue.length} 首歌曲`
  const curKey = state.current ? trackKey(state.current) : ''
  $('qd-list').innerHTML = state.queue.map((t, i) => `
    <div class="qd-row ${trackKey(t) === curKey ? 'active' : ''}" data-qi="${i}">
      <img src="${esc(thumbUrl(t.cover, 100))}" loading="lazy" />
      <div class="info">
        <div class="t">${esc(t.title)}</div>
        <div class="a">${esc(t.artist)} · ${SVC_MAP[t.source]?.short || ''}</div>
      </div>
    </div>
  `).join('')
  $('qd-list').querySelectorAll('[data-qi]').forEach(el => {
    el.onclick = () => playAudioOnly(state.queue[Number(el.dataset.qi)], state.queue)
  })
}

// Bootstrap & Bindings
async function init() {
  const saved = await window.harbor.loadState()
  Object.assign(state, {
    kuwoEnabled: Boolean(saved.kuwoEnabled),
    appleWebEnabled: Boolean(saved.appleWebEnabled),
    biliVideoMode: Boolean(saved.biliVideoMode),
    quality: saved.quality || 'exhigh',
    mixMode: saved.mixMode || 'smart',
    syncHistory: saved.syncHistory !== undefined ? saved.syncHistory : true,
    sourceFallback: saved.sourceFallback !== false,
    desktopLyrics: Boolean(saved.desktopLyrics),
    lyricFont: saved.lyricFont || 'system',
    aiEnabled: Boolean(saved.aiEnabled),
    aiBaseURL: saved.aiBaseURL || 'https://api.deepseek.com/v1',
    aiAPIKey: saved.aiAPIKey || '',
    aiModel: saved.aiModel || 'deepseek-chat',
    volume: typeof saved.volume === 'number' ? saved.volume : 0.78,
    likes: saved.likes || [],
    recent: saved.recent || [],
    savedMixes: saved.savedMixes || [],
    customLists: saved.customLists || [],
    lyricOffsets: saved.lyricOffsets || {},
  })
  setMixOutput(activeAudio, state.volume)
  $('pb-vol').value = state.volume
  $('np-vol').value = state.volume

  // Wire UI controls
  document.querySelectorAll('.sidebar .nav-item[data-page]').forEach(b => {
    b.onclick = () => go({ type: b.dataset.page })
  })
  $('btn-back').onclick = () => {
    const prev = state.history.pop()
    if (prev) go(prev.page, prev.filter, false)
  }
  $('btn-refresh').onclick = () => loadPageData(true)
  $('btn-accounts-pill').onclick = () => go({ type: 'accounts' })
  $('btn-settings').onclick = openSettingsModal

  const sInp = $('search-input')
  sInp.oninput = () => $('btn-search-clear').classList.toggle('hidden', !sInp.value)
  sInp.onkeydown = (e) => {
    if (e.key === 'Enter' && sInp.value.trim()) go({ type: 'search', query: sInp.value.trim() })
  }
  $('btn-search-clear').onclick = () => { sInp.value = ''; $('btn-search-clear').classList.add('hidden') }

  $('pb-track-btn').onclick = (e) => {
    if (e.target.closest('#pb-like')) return
    if (!state.current) return
    state.showNowPlaying = true
    $('now-playing').classList.remove('hidden')
    if (lastActiveLyricIdx >= 0) setTimeout(() => scrollToLyricRow(lastActiveLyricIdx, false), 30)
  }
  $('np-close').onclick = () => {
    state.showNowPlaying = false
    $('now-playing').classList.add('hidden')
    $('lyric-tools-pop').classList.add('hidden')
  }

  $('pb-play').onclick = togglePlay
  $('np-play').onclick = togglePlay
  $('pb-prev').onclick = () => skip(-1)
  $('np-prev').onclick = () => skip(-1)
  $('pb-next').onclick = () => skip(1)
  $('np-next').onclick = () => skip(1)
  $('pb-shuffle').onclick = $('np-shuffle').onclick = () => { state.shuffle = !state.shuffle; updatePlaybackUI() }
  $('pb-repeat').onclick = $('np-repeat').onclick = () => { state.repeatOne = !state.repeatOne; updatePlaybackUI() }
  $('pb-like').onclick = $('np-like').onclick = () => { if (state.current) toggleLike(state.current) }
  $('np-add-pl').onclick = () => { if (state.current) openAddToPlaylistModal(state.current) }
  $('pb-mix').onclick = $('np-mix').onclick = () => {
    state.mixMode = state.mixMode === 'smart' ? 'standard' : (state.mixMode === 'standard' ? 'off' : 'smart')
    persistState()
    updatePlaybackUI()
    notify(state.mixMode === 'smart' ? '已开启智能混音' : (state.mixMode === 'standard' ? '无缝切歌：柔和淡化' : '已关闭无缝切歌'))
  }
  $('pb-lyrics-overlay').onclick = () => {
    state.desktopLyrics = !state.desktopLyrics
    persistState()
    lastOverlayLine = ''
    window.harbor.updateLyricsOverlay({ enabled: state.desktopLyrics, text: state.current ? `${state.current.title} - ${state.current.artist}` : '声屿 · SoundHarbor', sub: '', playing: state.playing })
    updatePlaybackUI()
    notify(state.desktopLyrics ? '已开启桌面悬浮歌词' : '已隐藏桌面悬浮歌词')
  }
  $('pb-queue-btn').onclick = () => go({ type: 'queue' })
  $('np-queue-toggle').onclick = () => {
    state.showQueueDrawer = !state.showQueueDrawer
    $('np-queue-drawer').classList.toggle('hidden', !state.showQueueDrawer)
  }
  $('qd-close').onclick = () => { state.showQueueDrawer = false; $('np-queue-drawer').classList.add('hidden') }

  $('pb-slider').oninput = (e) => seek(Number(e.target.value))
  $('np-slider').oninput = (e) => seek(Number(e.target.value))
  const setVol = (v) => { state.volume = v; if (!crossfading) setMixOutput(activeAudio, v); $('pb-vol').value = v; $('np-vol').value = v; persistState() }
  $('pb-vol').oninput = (e) => setVol(Number(e.target.value))
  $('np-vol').oninput = (e) => setVol(Number(e.target.value))
  $('pb-mute').onclick = () => setVol(state.volume > 0 ? 0 : 0.78)

  // Lyric tools popover
  $('np-lyric-tools-btn').onclick = () => $('lyric-tools-pop').classList.toggle('hidden')
  $('lt-reset').onclick = () => { state.lyricOffset = 0; if (state.current) delete state.lyricOffsets[trackKey(state.current)]; persistState(); updateLyricOffsetDisplay() }
  $('lyric-tools-pop').querySelectorAll('[data-delta]').forEach(b => {
    b.onclick = () => adjustLyricOffset(Number(b.dataset.delta))
  })
  $('lt-match-btn').onclick = () => { manualMatchLyrics($('lt-query').value); $('lyric-tools-pop').classList.add('hidden') }
  $('lt-query').onkeydown = (e) => { if (e.key === 'Enter') { manualMatchLyrics($('lt-query').value); $('lyric-tools-pop').classList.add('hidden') } }

  $('modal-backdrop').onclick = (e) => { if (e.target === $('modal-backdrop')) hideModal() }
  window.addEventListener('click', () => $('ctx-menu').classList.add('hidden'))

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return
    if (e.code === 'Space') { e.preventDefault(); togglePlay() }
    else if (e.key === 'Escape' && state.showNowPlaying) $('np-close').click()
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); $('search-input').focus() }
    else if ((e.ctrlKey || e.metaKey) && e.key === ',') { e.preventDefault(); openSettingsModal() }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r') { e.preventDefault(); loadPageData(true) }
  })

  // Windows media keys and System Media Transport Controls.
  if ('mediaSession' in navigator) {
    const actions = {
      play: () => { if (!state.playing) togglePlay() },
      pause: () => { if (state.playing) togglePlay() },
      previoustrack: () => skip(-1),
      nexttrack: () => skip(1),
      seekto: ({ seekTime }) => { if (Number.isFinite(seekTime)) seek(seekTime) },
    }
    for (const [action, handler] of Object.entries(actions)) {
      try { navigator.mediaSession.setActionHandler(action, handler) } catch {}
    }
  }

  window.harbor.onUpdateProgress(percent => {
    const button = $('set-check-upd')
    if (button) button.textContent = '下载更新 ' + percent + '%'
  })
  window.harbor.onUpdateAvailable(version => notify('声屿 ' + version + ' 可更新，见设置'))

  // Tray actions
  window.harbor.onTrayAction((act) => {
    if (act === 'toggle') togglePlay()
    else if (act === 'prev') skip(-1)
    else if (act === 'next') skip(1)
    else if (act === 'toggleLyrics') $('pb-lyrics-overlay').click()
  })

  setupLyricsInteraction()
  startLyricsLoop()

  // Restore sessions across platforms
  await Promise.all([
    ...['netease', 'qq', 'kugou', 'bilibili'].map(async (s) => {
      try {
        const res = await window.harbor.request({ source: s, op: 'profile' })
        if (res?.profile) state.accounts[s] = res.profile
      } catch {}
    }),
    (async () => {
      try {
        const res = await window.harbor.request({ source: 'huawei', op: 'start' })
        state.huaweiEnabled = true
        if (res?.profile) state.accounts.huawei = res.profile
      } catch {}
    })(),
  ])

  renderSidebar()
  renderTopbar()
  updatePlaybackUI()
  if (state.desktopLyrics) window.harbor.updateLyricsOverlay({ enabled: true, text: '声屿 · SoundHarbor', sub: '', playing: false })
  loadPageData(false)
}

init()
