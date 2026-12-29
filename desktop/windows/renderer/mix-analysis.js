'use strict'

;(function (root) {
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
  const mean = values => values.reduce((sum, n) => sum + n, 0) / Math.max(1, values.length)

  function rms(samples) {
    let sum = 0
    for (const sample of samples) sum += sample * sample
    return Math.sqrt(sum / Math.max(1, samples.length))
  }

  function tempo(frames, interval) {
    const onset = frames.slice(1).map((level, index) => Math.max(0, level - frames[index]))
    let best = null
    let strongest = 0
    for (let lag = Math.ceil(60 / (158 * interval)); lag <= Math.floor(60 / (72 * interval)); lag++) {
      if (onset.length < lag * 3) continue
      let xy = 0, xx = 0, yy = 0
      for (let i = lag; i < onset.length; i++) {
        const a = onset[i], b = onset[i - lag]
        xy += a * b; xx += a * a; yy += b * b
      }
      const score = xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : 0
      if (score > strongest + 0.035) {
        strongest = score
        best = 60 / (lag * interval)
      }
    }
    return strongest >= 0.47 ? best : null
  }

  function analyze(frames, interval = 0.05) {
    if (frames.length < 24 || frames.some(n => !Number.isFinite(n))) return null
    const peak = Math.max(...frames)
    if (peak < 0.001) return null
    const threshold = clamp(peak * 0.1, 0.002, 0.02)
    const cueIndex = frames.findIndex((_, i) => frames.slice(i, i + 3).length === 3 &&
      frames.slice(i, i + 3).every(n => n >= threshold))
    const cue = cueIndex > 0 && cueIndex * interval <= 3 ? cueIndex * interval : 0
    const audible = frames.slice(Math.round(cue / interval))
    return { cue, energy: clamp(mean(audible) / 0.17, 0, 1), bpm: tempo(audible, interval) }
  }

  function plan(intro, tail) {
    if (!intro) return { duration: 4.5, cue: 0, bpm: null, analyzed: false }
    let duration = 6.6 - intro.energy * 3.2
    if (intro.bpm) {
      const beat = 60 / intro.bpm
      duration = Math.round(duration / (2 * beat)) * 2 * beat
    }
    if (tail.length >= 30 && mean(tail.slice(-12)) < mean(tail.slice(0, -12)) * 0.3) duration -= 0.5
    return { duration: clamp(duration, 2.8, 7.2), cue: intro.cue, bpm: intro.bpm, analyzed: true }
  }

  function gains(progress) {
    const angle = clamp(progress, 0, 1) * Math.PI / 2
    return [Math.cos(angle), Math.sin(angle)]
  }

  const api = { rms, analyze, plan, gains }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.harborMix = api
})(globalThis)
