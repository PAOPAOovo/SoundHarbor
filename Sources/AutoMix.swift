import Foundation
import AVFoundation
import Accelerate

enum MixMode:String,CaseIterable,Identifiable {
    case smart, standard, off
    var id:String {rawValue}
    var title:String {
        switch self {
        case .smart:return "智能混音"
        case .standard:return "柔和淡化"
        case .off:return "关闭"
        }
    }
    var detail:String {
        switch self {
        case .smart:return "低功耗本地声学分析，自动跳过静音、匹配节奏与能量曲线"
        case .standard:return "固定 4 秒等功率交叉淡入淡出"
        case .off:return "传统播完切歌"
        }
    }
}

struct TrackCue:Sendable {
    var cueIn:Double = 0       // Seconds to skip leading silence on incoming track
    var mixOutFromEnd:Double = 6 // Seconds before end where outgoing track naturally fades
    var bpm:Double? = nil      // Estimated tempo (70...160 BPM)
    var introEnergy:Double = 0.5 // 0 (soft/ambient) ... 1 (punchy/immediate)
}

struct MixPlan:Sendable {
    var triggerRemaining:Double // Start crossfade when outgoing remaining time <= this
    var duration:Double         // Crossfade duration in seconds
    var cueIn:Double            // Starting timestamp for incoming track
    var summary:String          // Short badge text, e.g. "智能混音 · 4.8s"
}

/// Lightweight, low-CPU local acoustic analyzer using Apple Accelerate (vDSP).
/// Downloads only a small byte window (~320 KB) of the track's intro/outro,
/// downsamples to 11.025 kHz mono, runs vectorized RMS & onset/BPM analysis in < 10 ms,
/// and immediately discards all temporary buffers.
enum AudioAnalyzer {
    private static let sampleRate:Double = 11025
    private static let frameSize = 551 // ~50 ms per frame (20 Hz envelope)
    private static let introBytes = 360_000
    private static let outroBytes = 360_000

    static func analyzeIntro(_ url:URL) async -> TrackCue {
        guard let samples = await fetchPCMWindow(url:url, range:"bytes=0-\(introBytes - 1)", maxSeconds:16) else {
            return TrackCue()
        }
        return computeIntroCue(samples)
    }

    static func analyzeOutro(_ url:URL) async -> Double? {
        guard let samples = await fetchPCMWindow(url:url, range:"bytes=-\(outroBytes)", maxSeconds:16) else {
            return nil
        }
        return computeOutroFade(samples)
    }

    static func buildPlan(mode:MixMode, outgoingOutro:Double?, outgoingDuration:Double, incoming:TrackCue) -> MixPlan {
        guard mode == .smart else {
            return MixPlan(triggerRemaining:4.2, duration:4.0, cueIn:0, summary:"柔和淡化")
        }
        // Choose fade duration based on incoming intro softness:
        // Soft/ambient intros get a lush 5.5-7s blend; punchy intros get a crisp 3.0-4.2s transition.
        var fade = 6.6 - incoming.introEnergy * 3.2
        fade = min(7.2, max(2.8, fade))

        // If we estimated BPM, snap fade duration to an even number of beats (typically 4 or 8 beats)
        // so the incoming phrase lands naturally on the rhythmic grid.
        if let bpm = incoming.bpm, bpm >= 70, bpm <= 160 {
            let beatSec = 60.0 / bpm
            let targetBeats = max(4.0, (fade / beatSec).rounded())
            let evenBeats = targetBeats.truncatingRemainder(dividingBy:2) == 0 ? targetBeats : targetBeats + 1
            let snapped = evenBeats * beatSec
            if snapped >= 2.6 && snapped <= 7.8 { fade = snapped }
        }

        // Trigger slightly earlier if the outgoing track has trailing silence / long fade-out.
        let naturalOut = outgoingOutro ?? (fade + 0.5)
        let trigger = min(max(fade + 0.4, naturalOut), max(fade + 0.4, min(11.0, outgoingDuration * 0.25)))
        let secText = String(format:"%.1fs", fade)
        let bpmText = incoming.bpm.map { " · \(Int($0.rounded())) BPM" } ?? ""
        return MixPlan(triggerRemaining:trigger, duration:fade, cueIn:incoming.cueIn, summary:"智能混音 \(secText)\(bpmText)")
    }

    // MARK: - Vectorized DSP (Accelerate vDSP)

    private static func computeIntroCue(_ samples:[Float]) -> TrackCue {
        let env = rmsEnvelope(samples)
        guard env.count >= 12 else { return TrackCue() }

        var peak:Float = 0
        vDSP_maxv(env, 1, &peak, vDSP_Length(env.count))
        guard peak > 1e-4 else { return TrackCue() }

        // 1. Silence trim: skip leading frames below -36 dB relative to local peak (capped at 7.5s)
        let threshold = peak * 0.016
        let firstAudible = env.firstIndex { $0 >= threshold } ?? 0
        let rawCue = Double(firstAudible) * (Double(frameSize) / sampleRate)
        let cueIn = rawCue > 0.35 ? min(7.5, max(0, rawCue - 0.15)) : 0

        // 2. Intro energy profile (first 3.5 seconds after cueIn)
        let startIdx = min(env.count - 1, firstAudible)
        let endIdx = min(env.count, startIdx + 70) // 70 * 50ms = 3.5s
        var meanIntro:Float = 0
        if endIdx > startIdx {
            env.withUnsafeBufferPointer { buf in
                vDSP_meanv(buf.baseAddress! + startIdx, 1, &meanIntro, vDSP_Length(endIdx - startIdx))
            }
        }
        let introEnergy = min(1.0, max(0.0, Double(meanIntro / peak)))

        // 3. Lightweight BPM estimation via onset-envelope autocorrelation (72...158 BPM)
        let bpm = estimateBPM(env)
        return TrackCue(cueIn:cueIn, bpm:bpm, introEnergy:introEnergy)
    }

    private static func computeOutroFade(_ samples:[Float]) -> Double? {
        let env = rmsEnvelope(samples)
        guard env.count >= 20 else { return nil }

        var peak:Float = 0
        vDSP_maxv(env, 1, &peak, vDSP_Length(env.count))
        guard peak > 1e-4 else { return nil }

        // Walk backward from the end to find where energy drops below -22 dB of tail peak
        let fadeThreshold = peak * 0.08
        var lastStrong = env.count - 1
        while lastStrong > 0 && env[lastStrong] < fadeThreshold {
            lastStrong -= 1
        }
        let quietTail = Double(env.count - 1 - lastStrong) * (Double(frameSize) / sampleRate)
        // Return recommended seconds before end to start crossfading (clamped sensibly)
        return min(11.0, max(3.5, quietTail + 2.8))
    }

    private static func rmsEnvelope(_ samples:[Float]) -> [Float] {
        let count = samples.count / frameSize
        guard count > 0 else { return [] }
        var out = [Float](repeating:0, count:count)
        samples.withUnsafeBufferPointer { buf in
            guard let base = buf.baseAddress else { return }
            for i in 0..<count {
                var rms:Float = 0
                vDSP_rmsqv(base + i * frameSize, 1, &rms, vDSP_Length(frameSize))
                out[i] = rms
            }
        }
        return out
    }

    private static func estimateBPM(_ env:[Float]) -> Double? {
        guard env.count >= 60 else { return nil } // Need at least 3 seconds
        // Half-wave rectified first difference (onset strength)
        var onset = [Float](repeating:0, count:env.count - 1)
        for i in 0..<onset.count {
            let d = env[i + 1] - env[i]
            onset[i] = d > 0 ? d : 0
        }
        let fps = sampleRate / Double(frameSize) // ~20 Hz
        let minLag = max(4, Int((fps * 60.0 / 158.0).rounded())) // ~158 BPM
        let maxLag = min(onset.count / 2, Int((fps * 60.0 / 72.0).rounded())) // ~72 BPM
        guard maxLag > minLag else { return nil }

        var bestLag = 0
        var bestScore:Float = 0
        var avgScore:Float = 0
        onset.withUnsafeBufferPointer { buf in
            guard let base = buf.baseAddress else { return }
            for lag in minLag...maxLag {
                let len = vDSP_Length(onset.count - lag)
                var dot:Float = 0
                vDSP_dotpr(base, 1, base + lag, 1, &dot, len)
                let norm = dot / Float(len)
                avgScore += norm
                if norm > bestScore {
                    bestScore = norm
                    bestLag = lag
                }
            }
        }
        avgScore /= Float(maxLag - minLag + 1)
        // Require a clear rhythmic peak above average so ambient tracks don't get bogus BPM
        guard bestLag > 0, avgScore > 0, bestScore > avgScore * 1.35 else { return nil }
        return 60.0 * fps / Double(bestLag)
    }

    // MARK: - Partial HTTP Range Download & Low-Rate PCM Decode

    private static func fetchPCMWindow(url:URL, range:String, maxSeconds:Double) async -> [Float]? {
        var req = URLRequest(url:url, timeoutInterval:6)
        req.setValue(range, forHTTPHeaderField:"Range")
        req.setValue("identity", forHTTPHeaderField:"Accept-Encoding")
        guard let (data, resp) = try? await URLSession.shared.data(for:req),
              let http = resp as? HTTPURLResponse,
              http.statusCode == 206 || (http.statusCode == 200 && data.count <= 900_000),
              data.count >= 8192 else {
            return nil
        }

        let ext = url.pathExtension.isEmpty ? "mp3" : url.pathExtension
        let tmp = FileManager.default.temporaryDirectory
            .appendingPathComponent("sh-mix-\(UUID().uuidString).\(ext)")
        do {
            try data.write(to:tmp, options:.atomic)
        } catch {
            return nil
        }
        defer { try? FileManager.default.removeItem(at:tmp) }

        return await Task.detached(priority:.utility) {
            decodeMonoFloat(file:tmp, maxSeconds:maxSeconds)
        }.value
    }

    private static func decodeMonoFloat(file:URL, maxSeconds:Double) -> [Float]? {
        let asset = AVURLAsset(url:file)
        guard let track = asset.tracks(withMediaType:.audio).first,
              let reader = try? AVAssetReader(asset:asset) else { return nil }

        let settings:[String:Any] = [
            AVFormatIDKey: kAudioFormatLinearPCM,
            AVSampleRateKey: sampleRate,
            AVNumberOfChannelsKey: 1,
            AVLinearPCMBitDepthKey: 32,
            AVLinearPCMIsFloatKey: true,
            AVLinearPCMIsBigEndianKey: false,
            AVLinearPCMIsNonInterleaved: false
        ]
        let output = AVAssetReaderTrackOutput(track:track, outputSettings:settings)
        output.alwaysCopiesSampleData = false
        guard reader.canAdd(output) else { return nil }
        reader.add(output)
        guard reader.startReading() else { return nil }

        let maxSamples = Int(sampleRate * maxSeconds)
        var samples = [Float]()
        samples.reserveCapacity(min(maxSamples, 180_000))

        while reader.status == .reading && samples.count < maxSamples {
            guard let sb = output.copyNextSampleBuffer() else { break }
            defer { CMSampleBufferInvalidate(sb) }
            guard let block = CMSampleBufferGetDataBuffer(sb) else { continue }
            var length = 0
            var ptr:UnsafeMutablePointer<Int8>?
            if CMBlockBufferGetDataPointer(block, atOffset:0, lengthAtOffsetOut:nil, totalLengthOut:&length, dataPointerOut:&ptr) == kCMBlockBufferNoErr,
               let ptr, length >= 4 {
                let floatCount = min(length / 4, maxSamples - samples.count)
                ptr.withMemoryRebound(to:Float.self, capacity:floatCount) { fptr in
                    samples.append(contentsOf:UnsafeBufferPointer(start:fptr, count:floatCount))
                }
            }
        }
        reader.cancelReading()
        return samples.count >= frameSize * 12 ? samples : nil
    }
}
