const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

const httpsUrl = (u?: string) => {
  if (!u) return undefined
  const s = String(u).trim()
  if (!s) return undefined
  if (s.startsWith('http://')) return 'https://' + s.slice(7)
  if (s.startsWith('https://')) return s
  if (s.startsWith('//')) return 'https:' + s
  return 'https://img4.kuwo.cn/star/albumcover/' + s
}

const clean = (s: any) => String(s || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim()

async function kwJson(url: string): Promise<any> {
  const resp = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://www.kuwo.cn/' }, signal: AbortSignal.timeout(12000) })
  if (!resp.ok) throw Error(`酷我音乐返回异常状态（${resp.status}）`)
  const text = await resp.text()
  try { return JSON.parse(text) } catch {
    const fixed = text.replace(/'/g, '"')
    return JSON.parse(fixed)
  }
}

export const kuwoProvider: any = {
  source: 'kuwo',
  async featured() {
    const [plRes, bangRes] = await Promise.allSettled([
      kwJson('https://wapi.kuwo.cn/api/pc/classify/playlist/getRcmPlayList?pn=1&rn=15&order=hot'),
      kwJson('https://kbangserver.kuwo.cn/ksong.s?from=pc&fmt=json&pn=0&rn=24&type=bang&data=content&id=93&show_copyright_off=0&pcmp4=1&isbang=1'),
    ])
    const playlists = plRes.status === 'fulfilled'
      ? (plRes.value?.data?.data || []).map((p: any) => ({
          id: String(p.id),
          source: 'kuwo',
          name: clean(p.name),
          cover: httpsUrl(p.img),
        })).filter((p: any) => p.id && p.name)
      : []
    const tracks = bangRes.status === 'fulfilled'
      ? (bangRes.value?.musiclist || []).map((m: any) => ({
          id: String(m.id),
          source: 'kuwo',
          title: clean(m.name),
          artist: clean(m.artist),
          album: clean(m.album),
          cover: undefined,
          duration: Number(m.duration) || undefined,
        })).filter((t: any) => t.id && t.title)
      : []
    return { tracks, playlists, charts: [] }
  },
  async newReleases() { return this.featured() },
  async search(keyword: string, type: string, offset = 0, limit = 30) {
    const pn = Math.floor(offset / limit)
    if (type === 'playlist') {
      const data = await kwJson(`https://search.kuwo.cn/r.s?all=${encodeURIComponent(keyword)}&ft=playlist&rformat=json&encoding=utf8&rn=${limit}&pn=${pn}&client=kt&mobi=1`)
      const items = (data?.abslist || []).map((p: any) => ({
        id: String(p.playlistid),
        source: 'kuwo',
        name: clean(p.name),
        cover: httpsUrl(p.pic),
      })).filter((p: any) => p.id && p.name)
      return { items, hasMore: false }
    }
    if (type === 'artist') {
      const data = await kwJson(`https://search.kuwo.cn/r.s?all=${encodeURIComponent(keyword)}&ft=artist&rformat=json&encoding=utf8&rn=4&pn=0&client=kt&mobi=1`)
      const items = (data?.abslist || []).map((a: any) => ({
        id: String(a.ARTISTID),
        source: 'kuwo',
        name: clean(a.ARTIST),
        avatar: httpsUrl(a.hts_PICPATH || a.PICPATH),
        songCount: Number(a.SONGNUM) || undefined,
        albumCount: Number(a.ALBUMNUM) || undefined,
      })).filter((a: any) => a.id && a.name)
      return { items, hasMore: false }
    }
    const data = await kwJson(`https://search.kuwo.cn/r.s?all=${encodeURIComponent(keyword)}&ft=music&rformat=json&encoding=utf8&rn=${limit}&pn=${pn}&vipver=1&client=kt&cluster=0&strategy=2012&vermerge=1&mobi=1`)
    const items = (data?.abslist || []).map((m: any) => ({
      id: String(m.MUSICRID || '').replace(/^MUSIC_/, ''),
      source: 'kuwo',
      title: clean(m.SONGNAME || m.NAME),
      artist: clean(m.ARTIST),
      album: clean(m.ALBUM),
      cover: httpsUrl(m.hts_MVPIC || m.web_albumpic_short),
      duration: Number(m.DURATION) || undefined,
    })).filter((t: any) => t.id && t.title)
    const total = Number(data?.TOTAL) || 0
    return { items, hasMore: offset + items.length < total }
  },
  async artistSongs(id: string, offset = 0, limit = 50) {
    const pn = Math.floor(offset / limit)
    const data = await kwJson(`https://search.kuwo.cn/r.s?stype=artist2music&artistid=${encodeURIComponent(id)}&pn=${pn}&rn=${limit}&rformat=json&encoding=utf8&mobi=1`)
    const items = (data?.musiclist || []).map((m: any) => ({
      id: String(m.musicrid || m.rid || '').replace(/^MUSIC_/, ''),
      source: 'kuwo',
      title: clean(m.name),
      artist: clean(m.artist),
      album: clean(m.album),
      cover: httpsUrl(m.web_albumpic_short),
      duration: Number(m.duration) || undefined,
    })).filter((t: any) => t.id && t.title)
    return { items, hasMore: items.length >= limit }
  },
  async playlistDetail(id: string, offset = 0, limit = 50) {
    const pn = Math.floor(offset / limit)
    const data = await kwJson(`https://nplserver.kuwo.cn/pl.svc?op=getlistinfo&pid=${encodeURIComponent(id)}&pn=${pn}&rn=${limit}&encode=utf8&keyset=pl2012&identity=kuwo&pcmp4=1&vipver=MUSIC_9.0.5.0_W1&newver=1`)
    const tracks = (data?.musiclist || []).map((m: any) => ({
      id: String(m.id),
      source: 'kuwo',
      title: clean(m.name),
      artist: clean(m.artist),
      album: clean(m.album),
      duration: Number(m.duration) || undefined,
    })).filter((t: any) => t.id && t.title)
    const total = Number(data?.total) || 0
    return { tracks, hasMore: offset + tracks.length < total }
  },
  async songSource(rid: string, quality: string) {
    const br = quality === 'lossless' ? '2000kflac' : '320kmp3'
    for (const rate of [br, '320kmp3', '128kmp3']) {
      const resp = await fetch(
        `https://mobi.kuwo.cn/mobi.s?f=web&source=kwplayer_ar_5.1.0.0_B_jiakong_vh.apk&from=pc&type=convert_url_with_sign&br=${rate}&rid=${encodeURIComponent(rid)}`,
        { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) }
      )
      const json: any = await resp.json().catch(() => null)
      const u = json?.data?.url
      if (u && typeof u === 'string' && u.startsWith('http')) {
        return { url: u.replace(/^http:\/\//, 'https://'), level: rate.includes('flac') ? 'lossless' : 'exhigh' }
      }
    }
    throw Error('酷我音乐未返回可用播放地址')
  },
  async lyrics(rid: string) {
    const resp = await fetch(`https://m.kuwo.cn/newh5/singles/songinfoandlrc?musicId=${encodeURIComponent(rid)}`, {
      headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000),
    })
    const json: any = await resp.json().catch(() => null)
    const list = json?.data?.lrclist || []
    return {
      lines: list.map((x: any) => ({ time: Number(x.time) || 0, text: clean(x.lineLyric) })).filter((x: any) => x.text),
      synced: list.length > 0,
    }
  },
}
