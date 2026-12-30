// Optional OpenAI-compatible AI helper (zero extra dependencies, uses built-in fetch).

function isConfigReady(config) {
  if (!config || !config.enabled) return false
  const url = String(config.baseURL || '').trim()
  const model = String(config.model || '').trim()
  return Boolean(url && model && /^https?:\/\//i.test(url))
}

function getEndpoint(baseURL) {
  let s = String(baseURL || '').trim().replace(/\/+$/, '')
  if (s.endsWith('/chat/completions')) return s
  return `${s}/chat/completions`
}

function stripCodeFences(raw) {
  let s = String(raw || '').trim()
  if (s.startsWith('```')) {
    const nl = s.indexOf('\n')
    if (nl !== -1) s = s.slice(nl + 1)
    const end = s.lastIndexOf('```')
    if (end !== -1) s = s.slice(0, end)
  }
  return s.trim()
}

async function chat(system, user, config, timeoutMs = 12000) {
  if (!isConfigReady(config)) throw new Error('AI 接口地址或模型名称无效')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const headers = { 'Content-Type': 'application/json' }
    const key = String(config.apiKey || '').trim()
    if (key) headers['Authorization'] = `Bearer ${key}`
    const res = await fetch(getEndpoint(config.baseURL), {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: String(config.model).trim(),
        temperature: 0.2,
        max_tokens: 220,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(data?.error?.message || `AI 接口返回状态码 ${res.status}`)
    }
    const content = data?.choices?.[0]?.message?.content
    if (typeof content !== 'string') throw new Error('AI 返回格式无法解析')
    return stripCodeFences(content)
  } finally {
    clearTimeout(timer)
  }
}

async function testConnection(config) {
  const cfg = { ...config, enabled: true }
  if (!isConfigReady(cfg)) return { ok: false, message: '请填写有效的 API 地址（http/https）和模型名称' }
  try {
    const reply = await chat('只回复 OK 两个字母。', 'ping', cfg, 10000)
    return { ok: true, message: `连接成功（${reply.slice(0, 16)}）` }
  } catch (err) {
    return { ok: false, message: err.message || '连接失败' }
  }
}

async function parseBiliTrack(title, album, config) {
  if (!isConfigReady(config)) return null
  const sys = '你是一个音乐元数据提取器。请从B站视频/分P标题中提取真实歌曲名和原唱歌手名。忽略 UP 主名、分P编号（如P3、003）、音质词（无损、4K、Hi-Res、歌词版、纯享、MV、合集）。严格只输出 JSON：{"title":"歌名","artist":"歌手"}；看不出歌名返回 {"title":"","artist":""}。'
  const usr = `标题：${title || ''}\n合集/专辑：${album || ''}`
  try {
    const raw = await chat(sys, usr, config, 8000)
    const obj = JSON.parse(raw)
    const parsedTitle = String(obj?.title || '').trim()
    const parsedArtist = String(obj?.artist || '').trim()
    if (!parsedTitle) return null
    return { title: parsedTitle, artist: parsedArtist || null }
  } catch {
    return null
  }
}

async function recommendMoodQueries(note, topArtists, presetTitle, config) {
  if (!isConfigReady(config)) return null
  const sys = '你是一个懂华语与欧美音乐的私人 DJ。请根据用户今天的心情/场景和常听歌手，生成 4 个适合在音乐平台搜索的简短关键词（每个 2-6 个词，可以是具体歌曲、风格或场景词，不要解释）。严格只输出 JSON：{"label":"4到8字心情标题","queries":["关键词1","关键词2","关键词3","关键词4"]}。'
  const artistsStr = Array.isArray(topArtists) && topArtists.length ? topArtists.join('、') : '暂无'
  const usr = `心情/场景：${note || presetTitle}\n常听歌手：${artistsStr}`
  try {
    const raw = await chat(sys, usr, config, 10000)
    const obj = JSON.parse(raw)
    const queries = (Array.isArray(obj?.queries) ? obj.queries : [])
      .map(x => String(x || '').trim())
      .filter(Boolean)
      .slice(0, 4)
    if (!queries.length) return null
    return { label: String(obj?.label || '').trim() || presetTitle, queries }
  } catch {
    return null
  }
}

module.exports = { testConnection, parseBiliTrack, recommendMoodQueries }
