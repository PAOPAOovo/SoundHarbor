const test = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { analyze, plan, gains, rms } = require('../renderer/mix-analysis')
const { downloadUpdate, pickRelease } = require('../win-update')

test('synthetic quiet intro, rhythmic audio and equal-power gain', () => {
  const levels = [...Array(20).fill(0), ...Array.from({ length: 80 }, (_, i) => i % 10 < 2 ? 0.2 : 0.04)]
  const intro = analyze(levels)
  assert.ok(Math.abs(intro.bpm - 120) < 1)
  assert.equal(intro.cue, 1)
  const mix = plan(intro, [])
  assert.ok(mix.analyzed && mix.duration >= 2.8 && mix.duration <= 7.2)
  assert.equal(mix.cue, 1)
  assert.equal(analyze(Array(80).fill(0)), null)
  assert.equal(plan(null, []).duration, 4.5)
  assert.equal(rms([-1, 1]), 1)
  const [a, b] = gains(0.5)
  assert.ok(Math.abs(a*a + b*b - 1) < 0.0001)
})

test('select only newer verified Windows releases and reject corrupt downloads', async () => {
  const payload = Buffer.from('synthetic Windows installer fixture')
  const hash = createHash('sha256').update(payload).digest('hex')
  function release(version, properties = {}) {
    const name = 'SoundHarbor-' + version + '-win-x64-Setup.exe'
    return { tag_name: 'v' + version, assets: [{
      name, browser_download_url: 'https://github.com/PAOPAOovo/SoundHarbor/releases/download/v' + version + '/' + name,
      digest: 'sha256:' + hash, size: payload.length,
    }], ...properties }
  }
  const selected = pickRelease([
    release('1.0.7'), release('1.0.11', { prerelease: true }), release('1.0.10'), release('1.0.9'),
    release('3.0.0', { assets: [] }),
  ], '1.0.8')
  assert.equal(selected.version, '1.0.10')
  assert.equal(pickRelease([release('1.0.8')], '1.0.8'), null)
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'harbor-update-test-'))
  try {
    const { installer } = await downloadUpdate(selected, directory, () => {}, async () => new Response(payload))
    assert.deepEqual(await fs.readFile(installer), payload)
    const bits = Buffer.from(payload); bits[0] ^= 1
    await assert.rejects(downloadUpdate(selected, directory, () => {}, async () => new Response(bits)), /校验失败/)
    assert.equal((await fs.readdir(directory)).length, 1)
  } finally { await fs.rm(directory, { recursive: true, force: true }) }
})
