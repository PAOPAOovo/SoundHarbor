import { session } from './memory'

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'
const REFERER = 'https://www.bilibili.com/'

let cachedBuvid = ''
async function ensureBuvid(): Promise<string> {
  if (cachedBuvid) return cachedBuvid
  try {
    const r = await fetch('https://api.bilibili.com/x/frontend/finger/spi', {
      headers: { 'User-Agent': UA, Referer: REFERER },
      signal: AbortSignal.timeout(6000),
    })
    const j: any = await r.json().catch(() => null)
    const b3 = j?.data?.b_3, b4 = j?.data?.b_4
    if (b3) cachedBuvid = b4 ? `buvid3=${b3}; buvid4=${b4}` : `buvid3=${b3}`
  } catch {}
  return cachedBuvid
}

function cookieHeader(): string {
  const c = session.get('bilibili')?.cookie || {}
  const pairs = Object.entries(c).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`)
  if (cachedBuvid && !c.buvid3) pairs.push(cachedBuvid)
  return pairs.join('; ')
}

function parseSetCookie(resp: Response): Record<string, string> {
  const out: Record<string, string> = {}
  const list = (resp.headers as any).getSetCookie?.() || []
  for (const line of list) {
    const first = String(line).split(';')[0]
    const eq = first.indexOf('=')
    if (eq > 0) out[first.slice(0, eq).trim()] = first.slice(eq + 1).trim()
  }
  return out
}

async function biliFetch(url: string, withAuth = true): Promise<any> {
  if (withAuth && !cachedBuvid) await ensureBuvid()
  const headers: Record<string, string> = { 'User-Agent': UA, Referer: REFERER }
  const ck = withAuth ? cookieHeader() : ''
  if (ck) headers.Cookie = ck
  const resp = await fetch(url, { headers, signal: AbortSignal.timeout(12000) })
  if (!resp.ok) throw Error(`哔哩哔哩返回异常状态（${resp.status}）`)
  const json: any = await resp.json().catch(() => null)
  if (!json) throw Error('哔哩哔哩返回数据无法解析')
  return { json, resp }
}

const stripHtml = (s: string) => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()
const httpsUrl = (u?: string) => {
  if (!u) return undefined
  if (u.startsWith('//')) return 'https:' + u
  return u.replace(/^http:\/\//, 'https://')
}
function parseDuration(raw: any): number | undefined {
  if (typeof raw === 'number' && raw > 0) return raw
  const parts = String(raw || '').split(':').map(Number)
  if (parts.some(Number.isNaN)) return undefined
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  return undefined
}

async function fetchNav() {
  const { json } = await biliFetch('https://api.bilibili.com/x/web-interface/nav', true)
  const d = json?.data
  if (!d?.isLogin) return null
  return { nickname: String(d.uname || 'B站用户'), vipType: Number(d.vipStatus || 0), mid: String(d.mid || '') }
}

export const bilibiliProvider: any = {
  source: 'bilibili',
  account: {
    async profile() {
      const cur = session.get('bilibili')
      if (!cur?.cookie?.SESSDATA) return null
      try {
        const nav = await fetchNav()
        if (!nav) { session.clear('bilibili', { expired: true }); return null }
        if (nav.mid && !cur.cookie.DedeUserID) session.updateCookie('bilibili', { DedeUserID: nav.mid })
        const profile = { nickname: nav.nickname, vipType: nav.vipType }
        session.setProfile('bilibili', profile, {})
        return profile
      } catch {
        return cur.profile || { nickname: 'B站用户' }
      }
    },
    async qrCreate() {
      const { json } = await biliFetch('https://passport.bilibili.com/x/passport-login/web/qrcode/generate', false)
      const d = json?.data
      if (!d?.qrcode_key || !d?.url) throw Error('无法获取哔哩哔哩登录二维码')
      return { key: d.qrcode_key, url: d.url }
    },
    async qrCheck(key: string) {
      const { json, resp } = await biliFetch(`https://passport.bilibili.com/x/passport-login/web/qrcode/poll?qrcode_key=${encodeURIComponent(key)}`, false)
      const code = Number(json?.data?.code)
      if (code === 86101) return { status: 'waiting' }
      if (code === 86090) return { status: 'scanned' }
      if (code === 86038) return { status: 'expired' }
      if (code === 0) {
        const cookies = parseSetCookie(resp)
        const urlStr = String(json?.data?.url || '')
        if (urlStr) {
          try {
            const u = new URL(urlStr)
            for (const k of ['SESSDATA', 'bili_jct', 'DedeUserID']) {
              const v = u.searchParams.get(k)
              if (v && !cookies[k]) cookies[k] = v
            }
          } catch {}
        }
        if (!cookies.SESSDATA) throw Error('未获取到哔哩哔哩登录凭据')
        session.set('bilibili', cookies, { nickname: 'B站用户' })
        const nav = await fetchNav().catch(() => null)
        const profile = { nickname: nav?.nickname || 'B站用户', vipType: nav?.vipType || 0 }
        if (nav?.mid) cookies.DedeUserID = nav.mid
        session.set('bilibili', cookies, profile)
        return { status: 'success', profile }
      }
      return { status: 'waiting' }
    },
    async userPlaylists() {
      const mid = session.get('bilibili')?.cookie?.DedeUserID
      if (!mid) throw Error('请先登录哔哩哔哩账号')
      const { json } = await biliFetch(`https://api.bilibili.com/x/v3/fav/folder/created/list-all?up_mid=${encodeURIComponent(mid)}`, true)
      const list = json?.data?.list || []
      return list.map((f: any) => ({
        id: String(f.id),
        source: 'bilibili',
        name: String(f.title || '默认收藏夹'),
        cover: httpsUrl(f.cover),
      }))
    },
  },
  async featured() {
    const year = new Date().getFullYear()
    const keywords = [
      `${year} 新歌`,
      `${year} 热门歌曲`,
      `${year} 翻唱`,
      `${year} 华语新歌`,
      `${year} 音乐现场`,
      `${year} 歌单`,
      `${year} 欧美热歌`,
      `${year} 流行音乐`,
    ]
    // Pick 2 distinct keyword pools and random pages (1..3) so every refresh returns fresh content
    const shuffledKw = keywords.slice().sort(() => Math.random() - 0.5).slice(0, 2)
    const minPubdate = Math.floor(Date.now() / 1000) - 365 * 86400

    const mapSearchItem = (v: any) => ({
      id: String(v.bvid),
      source: 'bilibili',
      title: stripHtml(v.title),
      artist: String(v.author || 'UP主'),
      album: String(v.typename || 'B站音乐区'),
      cover: httpsUrl(v.pic),
      duration: parseDuration(v.duration),
      pubdate: Number(v.pubdate) || 0,
    })

    const queries = shuffledKw.map(kw => {
      const pn = 1 + Math.floor(Math.random() * 3)
      const order = Math.random() < 0.65 ? 'totalrank' : 'pubdate'
      return biliFetch(
        `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(kw)}&order=${order}&tids=3&page=${pn}`,
        true
      ).catch(() => null)
    })

    const results = await Promise.all(queries)
    const seen = new Set<string>()
    const recentPool: any[] = []
    const fallbackPool: any[] = []

    for (const res of results) {
      const list = Array.isArray(res?.json?.data?.result) ? res.json.data.result : []
      for (const v of list) {
        const item = mapSearchItem(v)
        if (!item.id || !item.title || seen.has(item.id)) continue
        seen.add(item.id)
        if (item.pubdate >= minPubdate) {
          recentPool.push(item)
        } else {
          fallbackPool.push(item)
        }
      }
    }

    let pool = recentPool.length >= 12 ? recentPool : recentPool.concat(fallbackPool)
    if (!pool.length) {
      // Last-resort fallback to ranking/v2 if search API temporarily fails
      const rankRes = await biliFetch('https://api.bilibili.com/x/web-interface/ranking/v2?rid=3', true).catch(() => null)
      const list = Array.isArray(rankRes?.json?.data?.list) ? rankRes.json.data.list : []
      pool = list.map((v: any) => ({
        id: String(v.bvid),
        source: 'bilibili',
        title: stripHtml(v.title),
        artist: String(v.owner?.name || 'UP主'),
        album: String(v.tname || 'B站音乐区'),
        cover: httpsUrl(v.pic),
        duration: parseDuration(v.duration),
      })).filter((t: any) => t.id && t.title)
    }

    // Shuffle so every refresh surfaces a genuinely fresh order
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp
    }
    const tracks = pool.slice(0, 36).map(({ pubdate, ...rest }) => rest)
    return { tracks, playlists: [], charts: [] }
  },
  async newReleases() {
    return this.featured()
  },
  async search(keyword: string, type: string, offset = 0, limit = 20) {
    if (type !== 'song') return { items: [], hasMore: false }
    const page = Math.floor(offset / 20) + 1
    let { json } = await biliFetch(
      `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(keyword)}&page=${page}&tids=3`,
      true
    )
    let list = json?.data?.result || []
    if (!list.length && page === 1) {
      const r2 = await biliFetch(
        `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(keyword)}&page=1`,
        true
      )
      list = r2.json?.data?.result || []
    }
    const items = list.slice(0, limit).map((v: any) => ({
      id: String(v.bvid),
      source: 'bilibili',
      title: stripHtml(v.title),
      artist: String(v.author || 'UP主'),
      album: String(v.typename || '哔哩哔哩'),
      cover: httpsUrl(v.pic),
      duration: parseDuration(v.duration),
    })).filter((t: any) => t.id && t.title)
    return { items, hasMore: items.length >= 20 }
  },
  async playlistDetail(id: string, offset = 0, limit = 20) {
    if (id.startsWith('bvid:')) {
      const bvid = id.slice(5).split(':')[0]
      const { json: view } = await biliFetch(`https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`, true)
      const data = view?.data
      if (!data) return { tracks: [], hasMore: false }
      const owner = String(data.owner?.name || 'UP主')
      const albumTitle = stripHtml(data.title || 'B站合集')
      const cover = httpsUrl(data.pic)
      const pages = Array.isArray(data.pages) ? data.pages : []
      if (pages.length > 1) {
        const tracks = pages.map((p: any, idx: number) => ({
          id: `${bvid}:${p.cid}`,
          source: 'bilibili',
          title: `P${p.page || idx + 1} ${stripHtml(p.part || albumTitle)}`,
          artist: owner,
          album: albumTitle,
          cover,
          duration: Number(p.duration) || 0,
        }))
        return { tracks, hasMore: false }
      }
      const sections = data.ugc_season?.sections || []
      const eps = sections.flatMap((sec: any) => Array.isArray(sec.episodes) ? sec.episodes : [])
      if (eps.length > 1) {
        const tracks = eps.filter((ep: any) => ep.bvid && ep.cid).map((ep: any) => ({
          id: `${ep.bvid}:${ep.cid}`,
          source: 'bilibili',
          title: stripHtml(ep.title || ep.arc?.title || albumTitle),
          artist: owner,
          album: stripHtml(data.ugc_season?.title || albumTitle),
          cover: httpsUrl(ep.arc?.pic || data.pic),
          duration: Number(ep.arc?.duration || ep.page?.duration) || 0,
        }))
        return { tracks, hasMore: false }
      }
      return {
        tracks: [{
          id: data.cid ? `${bvid}:${data.cid}` : bvid,
          source: 'bilibili',
          title: albumTitle,
          artist: owner,
          album: '哔哩哔哩',
          cover,
          duration: Number(data.duration) || 0,
        }],
        hasMore: false,
      }
    }
    // Auto-paginate Bilibili favorite folder so users see all tracks (not capped at 20 or stuck on deleted videos)
    const maxPages = 25
    const startPage = Math.floor(offset / 20) + 1
    const allTracks: any[] = []
    let hasMore = false
    for (let pn = startPage; pn < startPage + maxPages; pn++) {
      const { json } = await biliFetch(
        `https://api.bilibili.com/x/v3/fav/resource/list?media_id=${encodeURIComponent(id)}&pn=${pn}&ps=20`,
        true
      )
      const medias = json?.data?.medias || []
      if (!medias.length) { hasMore = false; break }
      for (const m of medias) {
        if (m.bvid && m.title && m.title !== '已失效视频') {
          allTracks.push({
            id: String(m.bvid),
            source: 'bilibili',
            title: stripHtml(m.title),
            artist: String(m.upper?.name || 'UP主'),
            album: 'B站收藏夹',
            cover: httpsUrl(m.cover),
            duration: parseDuration(m.duration),
          })
        }
      }
      hasMore = Boolean(json?.data?.has_more)
      if (!hasMore) break
    }
    return { tracks: allTracks, hasMore }
  },
  async songSource(rawId: string) {
    const [bvid, explicitCid] = String(rawId).split(':')
    let cid = explicitCid
    if (!cid) {
      const { json: view } = await biliFetch(`https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`, true)
      cid = view?.data?.cid ? String(view.data.cid) : ''
    }
    if (!cid) throw Error('未找到该视频音频信息')
    const { json: play } = await biliFetch(
      `https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${cid}&fnval=16&qn=80`,
      true
    )
    const audios = (play?.data?.dash?.audio || []).slice().sort((a: any, b: any) => (b.bandwidth || 0) - (a.bandwidth || 0))
    const rawUrl = audios[0]?.baseUrl || audios[0]?.base_url || play?.data?.durl?.[0]?.url
    if (!rawUrl) throw Error('哔哩哔哩未返回可用音频流')
    return { url: String(rawUrl).replace(/^http:\/\//, 'https://'), level: 'exhigh' }
  },
  async lyrics() {
    return { lines: [], synced: false }
  },
}
