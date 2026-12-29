'use strict'

const { createHash } = require('node:crypto')
const { createWriteStream } = require('node:fs')
const fs = require('node:fs/promises')
const { Readable, Transform } = require('node:stream')
const { pipeline } = require('node:stream/promises')
const path = require('node:path')

const repo = 'PAOPAOovo/SoundHarbor'
const releases = 'https://api.github.com/repos/' + repo + '/releases?per_page=30'
const versionPattern = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/
const maximumInstaller = 400 * 1024 * 1024

function compare(a, b) {
  const left = a.split('.').map(Number)
  const right = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] - right[i]
  }
  return 0
}

function pickRelease(entries, current) {
  if (!versionPattern.test(current) || !Array.isArray(entries)) return null
  return entries.flatMap(release => {
    const tag = release.tag_name || ''
    const version = tag.replace(/^v/, '')
    if (release.draft || release.prerelease || !versionPattern.test(version) || compare(version, current) <= 0) return []
    const name = 'SoundHarbor-' + version + '-win-x64-Setup.exe'
    const url = 'https://github.com/' + repo + '/releases/download/' + tag + '/' + name
    const asset = release.assets?.find(item => item.name === name && item.browser_download_url === url &&
      /^sha256:[a-f0-9]{64}$/i.test(item.digest || '') &&
      Number.isSafeInteger(item.size) && item.size > 0 && item.size <= maximumInstaller)
    return asset ? [{ version, url, name, sha256: asset.digest.slice(7).toLowerCase(), bytes: asset.size }] : []
  }).sort((a, b) => compare(b.version, a.version))[0] || null
}

async function findUpdate(current, fetcher = fetch) {
  const reply = await fetcher(releases, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'SoundHarbor-Windows' },
    signal: AbortSignal.timeout(15000),
  })
  if (!reply.ok) throw new Error('无法查询 Windows 更新')
  return pickRelease(await reply.json(), current)
}

async function downloadUpdate(update, folder, onProgress, fetcher = fetch) {
  await fs.mkdir(folder, { recursive: true })
  const temporary = await fs.mkdtemp(path.join(folder, 'pending-'))
  const installer = path.join(temporary, update.name)
  const signal = AbortSignal.timeout(10 * 60 * 1000)
  try {
    const response = await fetcher(update.url, { signal })
    if (!response.ok || !response.body) throw new Error('无法下载 Windows 安装包')
    const source = new URL(response.url || update.url)
    const isGitHub = source.protocol === 'https:' && (
      source.hostname === 'github.com' || source.hostname === 'release-assets.githubusercontent.com' ||
      source.hostname === 'objects.githubusercontent.com'
    )
    if (!isGitHub) throw new Error('下载地址不属于 GitHub Releases')
    const hash = createHash('sha256')
    let bytes = 0
    let lastPercent = -1
    const validate = new Transform({
      transform(chunk, _encoding, next) {
        bytes += chunk.length
        if (bytes > update.bytes) return next(new Error('Windows 安装包大小不符'))
        hash.update(chunk)
        const percent = Math.floor(bytes * 100 / update.bytes)
        if (percent !== lastPercent) onProgress(lastPercent = percent)
        next(null, chunk)
      },
    })
    await pipeline(Readable.fromWeb(response.body), validate, createWriteStream(installer, { flags: 'wx' }), { signal })
    if (bytes !== update.bytes || hash.digest('hex') !== update.sha256) throw new Error('Windows 安装包完整性校验失败')
    return { installer, temporary }
  } catch (error) {
    await fs.rm(temporary, { recursive: true, force: true }).catch(() => {})
    throw error
  }
}

module.exports = { pickRelease, findUpdate, downloadUpdate }
