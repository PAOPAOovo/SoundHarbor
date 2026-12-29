import SwiftUI
import AppKit
import QuartzCore
import Combine

// MARK: - 1. Isolated Static Backdrop (0 redraws during playback)

private struct NowPlayingBackdrop:View, Equatable {
    let coverURL:URL?
    static func ==(lhs:Self,rhs:Self)->Bool { lhs.coverURL == rhs.coverURL }
    var body:some View {
        ZStack {
            Color(red:0.12,green:0.12,blue:0.14)
            if let url=coverURL {
                AsyncImage(url:url) { phase in
                    if let img=phase.image {
                        img.resizable().scaledToFill()
                            .scaleEffect(1.24)
                            .blur(radius:46)
                            .saturation(1.45)
                            .brightness(0.04)
                            .opacity(0.96)
                    }
                }
                .allowsHitTesting(false)
            }
            // Light frosted atmospheric scrim — preserves bright/white cover tones while keeping white lyrics crisp
            LinearGradient(
                stops:[
                    .init(color:Color.black.opacity(0.16),location:0),
                    .init(color:Color.black.opacity(0.30),location:0.50),
                    .init(color:Color.black.opacity(0.42),location:1)
                ],
                startPoint:.leading,endPoint:.trailing
            )
            RadialGradient(
                colors:[Color.white.opacity(0.06),Color.black.opacity(0.22)],
                center:.topLeading,startRadius:120,endRadius:960
            )
        }
        .clipped()
        .drawingGroup()
    }
}

// MARK: - 2. True 120Hz GPU-Spinning Vinyl Disc (CABasicAnimation, 0% CPU)

private struct GPUVinylSpinner:NSViewRepresentable {
    let playing:Bool
    let coverURL:URL?
    let size:CGFloat

    func makeNSView(context:Context) -> VinylCanvasView {
        let v = VinylCanvasView(size:size)
        v.update(coverURL:coverURL, playing:playing)
        return v
    }
    func updateNSView(_ nsView:VinylCanvasView, context:Context) {
        nsView.update(coverURL:coverURL, playing:playing)
    }

    final class VinylCanvasView:NSView {
        private let discLayer = CALayer()
        private let coverLayer = CALayer()
        private var currentURL:URL?
        private var isSpinning = false
        private let discSize:CGFloat

        init(size:CGFloat) {
            self.discSize = size
            super.init(frame:NSRect(x:0,y:0,width:size,height:size))
            wantsLayer = true
            layer?.masksToBounds = false
            setupLayers()
        }
        required init?(coder:NSCoder) { fatalError() }

        private func setupLayers() {
            let s = discSize
            discLayer.frame = CGRect(x:0,y:0,width:s,height:s)
            discLayer.cornerRadius = s / 2
            discLayer.masksToBounds = true
            discLayer.backgroundColor = NSColor(white:0.06,alpha:1).cgColor

            // Render vinyl grooves once into a crisp Retina image
            discLayer.contents = Self.renderVinylTexture(size:s)
            discLayer.contentsScale = NSScreen.main?.backingScaleFactor ?? 2.0

            let coverSize = s * 0.60
            coverLayer.frame = CGRect(x:(s - coverSize)/2, y:(s - coverSize)/2, width:coverSize, height:coverSize)
            coverLayer.cornerRadius = coverSize / 2
            coverLayer.masksToBounds = true
            coverLayer.contentsGravity = .resizeAspectFill
            coverLayer.borderWidth = 3.5
            coverLayer.borderColor = NSColor.black.withAlphaComponent(0.75).cgColor
            coverLayer.backgroundColor = NSColor(white:0.15,alpha:1).cgColor
            discLayer.addSublayer(coverLayer)

            let spindle = CALayer()
            spindle.frame = CGRect(x:(s - 16)/2, y:(s - 16)/2, width:16, height:16)
            spindle.cornerRadius = 8
            spindle.backgroundColor = NSColor(white:0.10,alpha:1).cgColor
            spindle.borderWidth = 1.2
            spindle.borderColor = NSColor.white.withAlphaComponent(0.38).cgColor
            discLayer.addSublayer(spindle)

            layer?.addSublayer(discLayer)

            // Start continuous GPU rotation animation (paused/resumed via layer speed/timeOffset)
            let spin = CABasicAnimation(keyPath:"transform.rotation.z")
            spin.fromValue = 0
            spin.toValue = -Double.pi * 2 // clockwise in macOS flipped=false coords
            spin.duration = 16.0
            spin.repeatCount = .infinity
            spin.isRemovedOnCompletion = false
            discLayer.add(spin, forKey:"spin")
            discLayer.speed = 0
        }

        func update(coverURL:URL?, playing:Bool) {
            if coverURL != currentURL {
                currentURL = coverURL
                if let url = coverURL {
                    Task {
                        if let (data,_) = try? await URLSession.shared.data(from:url),
                           let img = NSImage(data:data) {
                            await MainActor.run {
                                if self.currentURL == url {
                                    self.coverLayer.contents = img
                                }
                            }
                        }
                    }
                } else {
                    coverLayer.contents = nil
                }
            }
            if playing != isSpinning {
                isSpinning = playing
                if playing {
                    let pausedTime = discLayer.timeOffset
                    discLayer.speed = 1.0
                    discLayer.timeOffset = 0
                    discLayer.beginTime = 0
                    let timeSincePause = discLayer.convertTime(CACurrentMediaTime(), from:nil) - pausedTime
                    discLayer.beginTime = timeSincePause
                } else {
                    let pausedTime = discLayer.convertTime(CACurrentMediaTime(), from:nil)
                    discLayer.speed = 0
                    discLayer.timeOffset = pausedTime
                }
            }
        }

        private static func renderVinylTexture(size:CGFloat) -> CGImage? {
            let scale:CGFloat = 2
            let px = Int(size * scale)
            guard let ctx = CGContext(
                data:nil, width:px, height:px, bitsPerComponent:8, bytesPerRow:0,
                space:CGColorSpaceCreateDeviceRGB(),
                bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue
            ) else { return nil }
            ctx.scaleBy(x:scale, y:scale)
            let center = CGPoint(x:size/2, y:size/2)
            let colors = [NSColor(white:0.15,alpha:1).cgColor, NSColor(white:0.04,alpha:1).cgColor, NSColor(white:0.10,alpha:1).cgColor, NSColor(white:0.03,alpha:1).cgColor] as CFArray
            if let grad = CGGradient(colorsSpace:CGColorSpaceCreateDeviceRGB(), colors:colors, locations:[0.0,0.45,0.72,1.0]) {
                ctx.drawRadialGradient(grad, startCenter:center, startRadius:size*0.24, endCenter:center, endRadius:size*0.5, options:.drawsAfterEndLocation)
            }
            for i in 0..<18 {
                let r = size * (0.315 + 0.0095 * CGFloat(i))
                ctx.setStrokeColor(NSColor.white.withAlphaComponent(i % 4 == 0 ? 0.085 : 0.032).cgColor)
                ctx.setLineWidth(0.55)
                ctx.addEllipse(in:CGRect(x:center.x - r, y:center.y - r, width:r*2, height:r*2))
                ctx.strokePath()
            }
            return ctx.makeImage()
        }
    }
}

private struct TurntableView:View, Equatable {
    let coverURL:URL?
    let playing:Bool
    let size:CGFloat

    static func ==(lhs:Self,rhs:Self)->Bool {
        lhs.coverURL == rhs.coverURL && lhs.playing == rhs.playing && lhs.size == rhs.size
    }

    var body:some View {
        ZStack(alignment:.topTrailing) {
            ZStack {
                Circle()
                    .fill(Color.white.opacity(0.06))
                    .frame(width:size + 18, height:size + 18)
                    .overlay(Circle().stroke(Color.white.opacity(0.11), lineWidth:1))

                GPUVinylSpinner(playing:playing, coverURL:coverURL, size:size)
                    .id(Int(size))
                    .frame(width:size, height:size)

                // Stationary glossy specular highlight
                Circle()
                    .fill(
                        AngularGradient(
                            colors:[.clear, .white.opacity(0.11), .clear, .clear, .white.opacity(0.07), .clear, .clear],
                            center:.center
                        )
                    )
                    .frame(width:size, height:size)
                    .allowsHitTesting(false)
            }
            .shadow(color:.black.opacity(0.52), radius:24, y:12)
            .padding(.top, 26)
            .padding(.trailing, 18)

            TonearmView(length:size * 0.54)
                .rotationEffect(.degrees(playing ? 4 : -26), anchor:UnitPoint(x:0.5, y:0.12))
                .animation(.spring(response:0.55, dampingFraction:0.80), value:playing)
                .offset(x:8, y:-4)
        }
    }
}

private struct TonearmView:View {
    let length:CGFloat
    var body:some View {
        ZStack(alignment:.top) {
            Path { p in
                let cx:CGFloat = 24
                let topY:CGFloat = 22
                let bendY = topY + length * 0.68
                let tipX = cx - length * 0.24
                let tipY = topY + length
                p.move(to:CGPoint(x:cx, y:topY))
                p.addLine(to:CGPoint(x:cx + 2, y:bendY))
                p.addLine(to:CGPoint(x:tipX, y:tipY))
            }
            .stroke(
                LinearGradient(colors:[Color(white:0.88),Color(white:0.58),Color(white:0.82)], startPoint:.top, endPoint:.bottom),
                style:StrokeStyle(lineWidth:4.5, lineCap:.round, lineJoin:.round)
            )
            .shadow(color:.black.opacity(0.45), radius:4, y:3)

            RoundedRectangle(cornerRadius:3.5, style:.continuous)
                .fill(LinearGradient(colors:[Color(white:0.28),Color(white:0.14)], startPoint:.top, endPoint:.bottom))
                .frame(width:12, height:22)
                .overlay(RoundedRectangle(cornerRadius:3.5, style:.continuous).stroke(Color.white.opacity(0.28), lineWidth:0.8))
                .rotationEffect(.degrees(22))
                .offset(x:-length * 0.24, y:18 + length - 10)
                .shadow(color:.black.opacity(0.5), radius:4, y:2)

            ZStack {
                Circle()
                    .fill(RadialGradient(colors:[Color(white:0.85),Color(white:0.42)], center:.topLeading, startRadius:2, endRadius:22))
                    .frame(width:34, height:34)
                    .shadow(color:.black.opacity(0.45), radius:6, y:3)
                Circle()
                    .fill(Color(white:0.22))
                    .frame(width:14, height:14)
                    .overlay(Circle().stroke(Color.white.opacity(0.4), lineWidth:1))
            }
            .offset(y:5)
        }
        .frame(width:48, height:length + 40, alignment:.top)
        .allowsHitTesting(false)
    }
}

// MARK: - 3. Isolated 120Hz Silky Lyrics Stage (Only updates when activeIndex changes!)

// Native 120Hz AppKit NSScrollView Lyrics Stage — 0 SwiftUI redraws during drag/scroll, 0 text overlap

private final class FlippedLyricDocView:NSView {
    override var isFlipped:Bool { true }
}

private final class LyricRowNSView:NSView {
    let index:Int
    let time:Double
    let rawText:String
    let words:[LyricWord]?
    private let fontStyle:LyricFontStyle
    private let baseFontSize:CGFloat
    private let scaleHost = FlippedLyricDocView()
    private let mainLabel:NSTextField
    private let litLabel:NSTextField
    private let transLabel:NSTextField?
    private let litMaskRoot = CALayer()
    private struct LineBand {
        let layer:CAGradientLayer
        let minX:CGFloat
        let maxX:CGFloat
        let startFrac:CGFloat
        let endFrac:CGFloat
    }
    private var lineBands = [LineBand]()
    private var isSinging = false
    private var isBrowsingFocus = false
    private var currentScale:CGFloat = 0.78
    private var lastProgress:CGFloat = 0
    private var hasWordTiming:Bool { !(words ?? []).isEmpty }

    override var isFlipped:Bool { true }

    private static func makeLabel(_ text:String, font:NSFont, alpha:CGFloat) -> NSTextField {
        let tf = NSTextField(wrappingLabelWithString:text)
        tf.isEditable = false
        tf.isSelectable = false
        tf.drawsBackground = false
        tf.isBezeled = false
        tf.alignment = .center
        tf.lineBreakMode = .byWordWrapping
        tf.maximumNumberOfLines = 0
        tf.font = font
        tf.textColor = NSColor.white.withAlphaComponent(alpha)
        return tf
    }

    init(index:Int, line:LyricLine, fontStyle:LyricFontStyle, fontSize:CGFloat) {
        self.index = index
        self.time = line.time
        self.rawText = line.text
        self.words = line.words
        self.fontStyle = fontStyle
        self.baseFontSize = fontSize

        // Render natively at full active fontSize so active line (scale 1.00) is 1:1 pixel-perfect Retina sharp!
        let mainFont = fontStyle.nsFont(size:fontSize, bold:true)
        self.mainLabel = Self.makeLabel(line.text, font:mainFont, alpha:0.32)
        self.litLabel = Self.makeLabel(line.text, font:mainFont, alpha:1.0)

        let cleanTrans = line.translation?.trimmingCharacters(in:.whitespacesAndNewlines) ?? ""
        if !cleanTrans.isEmpty {
            let trFont = fontStyle.nsFont(size:round(fontSize * 0.56), bold:false)
            self.transLabel = Self.makeLabel(cleanTrans, font:trFont, alpha:0.24)
        } else {
            self.transLabel = nil
        }

        super.init(frame:.zero)
        wantsLayer = true
        layer?.masksToBounds = false

        scaleHost.wantsLayer = true
        scaleHost.layer?.masksToBounds = false
        addSubview(scaleHost)

        scaleHost.addSubview(mainLabel)

        litLabel.wantsLayer = true
        litLabel.isHidden = true
        litLabel.layer?.mask = litMaskRoot
        litLabel.layer?.shadowColor = NSColor.white.cgColor
        litLabel.layer?.shadowRadius = 1.5
        litLabel.layer?.shadowOpacity = 0.12
        litLabel.layer?.shadowOffset = .zero
        scaleHost.addSubview(litLabel)

        if let tr = transLabel { scaleHost.addSubview(tr) }
    }
    required init?(coder:NSCoder) { fatalError() }

    private func centeredScaleTransform(_ scale:CGFloat, size:CGSize) -> CATransform3D {
        let cx = size.width * 0.5
        let cy = size.height * 0.5
        var t = CATransform3DIdentity
        t = CATransform3DTranslate(t, cx, cy, 0)
        t = CATransform3DScale(t, scale, scale, 1)
        t = CATransform3DTranslate(t, -cx, -cy, 0)
        return t
    }

    func layoutForWidth(_ width:CGFloat) -> CGFloat {
        // Active line renders at 1.00x native 26pt (zero upscaling blur), inactive lines scale down to 0.78x
        let padX:CGFloat = 24
        let contentW = max(160, width - padX * 2)
        mainLabel.preferredMaxLayoutWidth = contentW
        litLabel.preferredMaxLayoutWidth = contentW
        let mainSize = mainLabel.sizeThatFits(NSSize(width:contentW, height:.greatestFiniteMagnitude))
        let topPad:CGFloat = 10
        let mainFrame = NSRect(x:padX, y:topPad, width:contentW, height:ceil(mainSize.height))
        mainLabel.frame = mainFrame
        litLabel.frame = mainFrame

        var totalH = topPad + ceil(mainSize.height)
        if let tr = transLabel {
            tr.preferredMaxLayoutWidth = contentW
            let trSize = tr.sizeThatFits(NSSize(width:contentW, height:.greatestFiniteMagnitude))
            let gap:CGFloat = 5
            tr.frame = NSRect(x:padX, y:totalH + gap, width:contentW, height:ceil(trSize.height))
            totalH += gap + ceil(trSize.height)
        }
        totalH += 10

        let hostSize = CGSize(width:width, height:totalH)
        scaleHost.frame = NSRect(origin:.zero, size:hostSize)
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        scaleHost.layer?.transform = centeredScaleTransform(currentScale, size:hostSize)
        rebuildLineBands(in:mainFrame)
        CATransaction.commit()
        if isSinging && hasWordTiming { setKaraokeProgress(lastProgress) }
        return totalH
    }

    private func rebuildLineBands(in mainFrame:NSRect) {
        litMaskRoot.sublayers?.forEach { $0.removeFromSuperlayer() }
        lineBands.removeAll(keepingCapacity:true)
        litMaskRoot.frame = CGRect(origin:.zero, size:mainFrame.size)

        let paragraph = NSMutableParagraphStyle()
        paragraph.alignment = .center
        paragraph.lineBreakMode = .byWordWrapping
        let attrs:[NSAttributedString.Key:Any] = [
            .font: fontStyle.nsFont(size:baseFontSize, bold:true),
            .paragraphStyle: paragraph
        ]
        let storage = NSTextStorage(string:rawText, attributes:attrs)
        let lm = NSLayoutManager()
        let tc = NSTextContainer(size:NSSize(width:mainFrame.width, height:.greatestFiniteMagnitude))
        tc.lineFragmentPadding = 0
        lm.addTextContainer(tc)
        storage.addLayoutManager(lm)
        lm.ensureLayout(for:tc)

        let totalGlyphs = lm.numberOfGlyphs
        guard totalGlyphs > 0 else { return }

        var fragments:[(rect:CGRect, glyphCount:Int)] = []
        var g = 0
        while g < totalGlyphs {
            var effRange = NSRange(location:0, length:0)
            let usedRect = lm.lineFragmentUsedRect(forGlyphAt:g, effectiveRange:&effRange)
            fragments.append((usedRect, max(1, effRange.length)))
            g = NSMaxRange(effRange)
        }
        let totalCount = CGFloat(fragments.reduce(0) { $0 + $1.glyphCount })
        var acc:CGFloat = 0

        for frag in fragments {
            let startF = acc / totalCount
            acc += CGFloat(frag.glyphCount)
            let endF = acc / totalCount

            let grad = CAGradientLayer()
            grad.frame = CGRect(x:0, y:frag.rect.minY - 4, width:mainFrame.width, height:frag.rect.height + 8)
            grad.startPoint = CGPoint(x:0, y:0.5)
            grad.endPoint = CGPoint(x:1, y:0.5)
            grad.colors = [NSColor.white.cgColor, NSColor.white.cgColor, NSColor.clear.cgColor]
            grad.locations = [0, 0, 0]
            litMaskRoot.addSublayer(grad)

            lineBands.append(LineBand(
                layer:grad,
                minX:max(0, frag.rect.minX - 2),
                maxX:min(mainFrame.width, frag.rect.maxX + 2),
                startFrac:startF,
                endFrac:endF
            ))
        }
    }

    func setKaraokeProgress(_ progress:CGFloat) {
        let p = min(1, max(0, progress))
        lastProgress = p
        guard !lineBands.isEmpty else { return }
        let w = max(1, litMaskRoot.bounds.width)
        let feather = min(0.06, 18.0 / w)

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for band in lineBands {
            if p <= band.startFrac {
                band.layer.locations = [0, 0, 0]
            } else if p >= band.endFrac {
                band.layer.locations = [0, 1, 1]
            } else {
                let localP = (p - band.startFrac) / max(0.0001, band.endFrac - band.startFrac)
                let edgeX = band.minX + (band.maxX - band.minX) * localP
                let norm = min(1, max(0, edgeX / w))
                let solid = max(0, norm - feather)
                let fadeEnd = min(1, norm + feather * 0.45)
                band.layer.locations = [0, NSNumber(value:Double(solid)), NSNumber(value:Double(fadeEnd))]
            }
        }
        CATransaction.commit()
    }

    func applyStyle(singing:Bool, browsingFocus:Bool, distance:Int, animated:Bool = true) {
        isSinging = singing
        isBrowsingFocus = browsingFocus

        let targetScale:CGFloat = singing ? 1.00 : (browsingFocus ? 0.90 : 0.78)
        if let layer = scaleHost.layer {
            let hostSize = scaleHost.bounds.size
            let toT = centeredScaleTransform(targetScale, size:hostSize)
            if abs(targetScale - currentScale) > 0.001 {
                let fromScale = currentScale
                currentScale = targetScale
                let fromT = centeredScaleTransform(fromScale, size:hostSize)
                if animated && hostSize.width > 0 {
                    let anim = CASpringAnimation(keyPath:"transform")
                    anim.fromValue = NSValue(caTransform3D:fromT)
                    anim.toValue = NSValue(caTransform3D:toT)
                    anim.stiffness = 220
                    anim.damping = 24
                    anim.mass = 0.9
                    anim.duration = anim.settlingDuration
                    layer.transform = toT
                    layer.add(anim, forKey:"centeredScale")
                } else {
                    CATransaction.begin()
                    CATransaction.setDisableActions(true)
                    layer.transform = toT
                    CATransaction.commit()
                }
            } else if hostSize.width > 0 && !CATransform3DEqualToTransform(layer.transform, toT) {
                CATransaction.begin()
                CATransaction.setDisableActions(true)
                layer.transform = toT
                CATransaction.commit()
            }
        }

        if singing {
            if hasWordTiming {
                // True KTV per-word timing: dim base + liquid bright sweep locked to singer's voice
                mainLabel.textColor = NSColor.white.withAlphaComponent(0.36)
                litLabel.isHidden = false
            } else {
                // Line-level LRC only: crisp full-line pure white highlight (never drifts out of sync)
                mainLabel.textColor = NSColor.white.withAlphaComponent(1.0)
                litLabel.isHidden = true
            }
            transLabel?.textColor = NSColor.white.withAlphaComponent(0.84)
        } else {
            litLabel.isHidden = true
            let alpha:CGFloat
            if browsingFocus { alpha = 0.98 }
            else if distance == 1 { alpha = 0.46 }
            else if distance == 2 { alpha = 0.28 }
            else { alpha = 0.16 }
            mainLabel.textColor = NSColor.white.withAlphaComponent(alpha)
            transLabel?.textColor = NSColor.white.withAlphaComponent(browsingFocus ? 0.78 : alpha * 0.78)
        }
    }
}

private final class LyricsScrollContainer:NSView {
    let scrollView = NSScrollView()
    let docView = FlippedLyricDocView()
    private let fadeMask = CAGradientLayer()
    private var rows = [LyricRowNSView]()
    private var lyricsData = [LyricLine]()
    private var rowCenters = [CGFloat]()
    private var lastLayoutWidth:CGFloat = 0
    private var lastLayoutHeight:CGFloat = 0
    private var trackKey = ""
    private var lyricsCount = 0
    private var fontStyle:LyricFontStyle = .system
    private var baseFontSize:CGFloat = 27
    private var lyricOffset:Double = 0
    private var activeIndex = -1
    private var isPlaying = false
    private var scrollEnabled = true

    private var browsing = false
    private var dragging = false
    private var lastUserScrollTime:CFTimeInterval = 0
    private var dragStartWinY:CGFloat = 0
    private var dragStartOriginY:CGFloat = 0
    private var dragMoved = false
    private var clickedRowIndex:Int? = nil
    private var lastReportedCenter = -1
    private var resumeWork:DispatchWorkItem?
    private var scrollObserver:NSObjectProtocol?
    private var programmaticScroll = false

    // 60fps KTV karaoke sweep state (0 SwiftUI redraws)
    private weak var boundClock:PlaybackClock?
    private var timeCancellable:AnyCancellable?
    private var karaokeTimer:Timer?
    private var anchorPlayTime:Double = 0
    private var anchorWallTime:CFTimeInterval = CACurrentMediaTime()

    var onBrowsingChange:((Bool, Int)->Void)?
    var onSeek:((Double)->Void)?

    override init(frame:NSRect) {
        super.init(frame:frame)
        wantsLayer = true
        layer?.masksToBounds = true

        scrollView.drawsBackground = false
        scrollView.borderType = .noBorder
        scrollView.hasVerticalScroller = false
        scrollView.hasHorizontalScroller = false
        scrollView.verticalScrollElasticity = .allowed
        scrollView.horizontalScrollElasticity = .none
        scrollView.documentView = docView
        scrollView.contentView.postsBoundsChangedNotifications = true
        scrollView.autoresizingMask = [.width, .height]
        scrollView.frame = bounds
        addSubview(scrollView)

        fadeMask.colors = [
            NSColor.clear.cgColor,
            NSColor.white.cgColor,
            NSColor.white.cgColor,
            NSColor.clear.cgColor
        ]
        fadeMask.locations = [0.0, 0.14, 0.84, 1.0]
        fadeMask.startPoint = CGPoint(x:0.5, y:1.0)
        fadeMask.endPoint = CGPoint(x:0.5, y:0.0)
        layer?.mask = fadeMask

        scrollObserver = NotificationCenter.default.addObserver(
            forName:NSView.boundsDidChangeNotification,
            object:scrollView.contentView,
            queue:.main
        ) { [weak self] _ in
            self?.handleClipBoundsChanged()
        }
    }
    required init?(coder:NSCoder) { fatalError() }

    deinit {
        if let o = scrollObserver { NotificationCenter.default.removeObserver(o) }
        resumeWork?.cancel()
        karaokeTimer?.invalidate()
        timeCancellable?.cancel()
    }

    func bindClock(_ clock:PlaybackClock) {
        guard boundClock !== clock else { return }
        boundClock = clock
        anchorPlayTime = clock.time
        anchorWallTime = CACurrentMediaTime()
        timeCancellable?.cancel()
        timeCancellable = clock.$time.sink { [weak self] t in
            guard let self else { return }
            self.anchorPlayTime = t
            self.anchorWallTime = CACurrentMediaTime()
            if !self.isPlaying { self.updateKaraokeFrame(now:t) }
        }
    }

    private func updateKaraokeTimerState() {
        let hasWords = activeIndex >= 0 && lyricsData.indices.contains(activeIndex) && !(lyricsData[activeIndex].words ?? []).isEmpty
        let shouldRun = isPlaying && !browsing && hasWords && rows.indices.contains(activeIndex)
        if shouldRun {
            if karaokeTimer == nil {
                let t = Timer(timeInterval:1.0 / 60.0, repeats:true) { [weak self] _ in
                    Task { @MainActor in
                        guard let self, self.isPlaying else { return }
                        let now = self.anchorPlayTime + (CACurrentMediaTime() - self.anchorWallTime)
                        self.updateKaraokeFrame(now:now)
                    }
                }
                RunLoop.main.add(t, forMode:.common)
                karaokeTimer = t
            }
        } else {
            karaokeTimer?.invalidate()
            karaokeTimer = nil
        }
    }

    private func updateKaraokeFrame(now:Double) {
        guard activeIndex >= 0, rows.indices.contains(activeIndex), lyricsData.indices.contains(activeIndex) else { return }
        guard let words = lyricsData[activeIndex].words, !words.isEmpty else { return }
        let adjNow = now + lyricOffset
        let totalChars = max(1.0, Double(words.reduce(0) { $0 + $1.text.count }))
        var sungChars = 0.0
        for w in words {
            let wLen = Double(w.text.count)
            let dur = max(0.04, w.duration)
            let wEnd = w.start + dur
            if adjNow >= wEnd {
                sungChars += wLen
            } else if adjNow > w.start {
                sungChars += wLen * ((adjNow - w.start) / dur)
                break
            } else {
                break
            }
        }
        rows[activeIndex].setKaraokeProgress(CGFloat(min(1.0, max(0.0, sungChars / totalChars))))
    }

    override func layout() {
        super.layout()
        scrollView.frame = bounds
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        fadeMask.frame = bounds
        CATransaction.commit()
        if abs(bounds.width - lastLayoutWidth) > 1 || abs(bounds.height - lastLayoutHeight) > 1 {
            relayoutRows()
            if !browsing { scrollToRow(activeIndex, animated:false) }
        }
    }

    func configure(trackKey:String, lyrics:[LyricLine], activeIndex:Int, playing:Bool, fontStyle:LyricFontStyle, fontSize:CGFloat, lyricOffset:Double, scrollEnabled:Bool, clock:PlaybackClock) {
        self.scrollEnabled = scrollEnabled
        self.isPlaying = playing
        self.lyricOffset = lyricOffset
        bindClock(clock)

        let wordsChanged = (lyrics.first?.words?.count ?? 0) != (self.lyricsData.first?.words?.count ?? 0)
        let sizeChanged = abs(fontSize - self.baseFontSize) > 0.5
        let needsRebuild = (trackKey != self.trackKey) || (lyrics.count != self.lyricsCount) || (fontStyle != self.fontStyle) || sizeChanged || wordsChanged
        if needsRebuild {
            self.trackKey = trackKey
            self.lyricsCount = lyrics.count
            self.fontStyle = fontStyle
            self.baseFontSize = fontSize
            self.lyricsData = lyrics
            self.activeIndex = activeIndex
            exitBrowsing(animated:false)
            rebuildRows(lyrics, fontStyle:fontStyle, fontSize:fontSize)
            relayoutRows()
            refreshRowStyles(focusIndex:activeIndex, isBrowsing:false, animated:false)
            scrollToRow(activeIndex, animated:false)
            updateKaraokeFrame(now:clock.time)
            updateKaraokeTimerState()
            return
        }

        if activeIndex != self.activeIndex {
            self.activeIndex = activeIndex
            if !browsing {
                refreshRowStyles(focusIndex:activeIndex, isBrowsing:false, animated:true)
                scrollToRow(activeIndex, animated:true)
                updateKaraokeFrame(now:clock.time)
            }
        }
        updateKaraokeTimerState()
    }

    func exitBrowsing(animated:Bool) {
        resumeWork?.cancel()
        resumeWork = nil
        let wasBrowsing = browsing
        browsing = false
        dragging = false
        lastReportedCenter = -1
        if wasBrowsing {
            onBrowsingChange?(false, max(0, activeIndex))
            refreshRowStyles(focusIndex:activeIndex, isBrowsing:false, animated:animated)
            scrollToRow(activeIndex, animated:animated)
            if let c = boundClock { updateKaraokeFrame(now:c.time) }
        }
        updateKaraokeTimerState()
    }

    private func rebuildRows(_ lyrics:[LyricLine], fontStyle:LyricFontStyle, fontSize:CGFloat) {
        rows.forEach { $0.removeFromSuperview() }
        rows.removeAll(keepingCapacity:true)
        for (i, line) in lyrics.enumerated() {
            let r = LyricRowNSView(index:i, line:line, fontStyle:fontStyle, fontSize:fontSize)
            docView.addSubview(r)
            rows.append(r)
        }
    }

    private func relayoutRows() {
        programmaticScroll = true
        defer { programmaticScroll = false }
        let w = max(240, bounds.width)
        let h = max(200, bounds.height)
        lastLayoutWidth = w
        lastLayoutHeight = h

        let focusOffset = h * 0.44
        let spacing:CGFloat = baseFontSize >= 32 ? 26 : 20
        var y = focusOffset
        rowCenters.removeAll(keepingCapacity:true)

        for r in rows {
            let rh = r.layoutForWidth(w)
            r.frame = NSRect(x:0, y:y, width:w, height:rh)
            rowCenters.append(y + rh * 0.5)
            y += rh + spacing
        }
        let totalH = y + max(h - focusOffset, 120)
        docView.frame = NSRect(x:0, y:0, width:w, height:totalH)
    }

    private func refreshRowStyles(focusIndex:Int, isBrowsing:Bool, animated:Bool) {
        for (i, r) in rows.enumerated() {
            let dist = focusIndex >= 0 ? abs(i - focusIndex) : 1
            let singing = !isBrowsing && i == activeIndex
            let bFocus = isBrowsing && i == focusIndex
            r.applyStyle(singing:singing, browsingFocus:bFocus, distance:dist, animated:animated)
        }
    }

    private func targetOriginY(for index:Int) -> CGFloat {
        guard !rowCenters.isEmpty else { return 0 }
        let idx = min(max(0, index), rowCenters.count - 1)
        let focusOffset = bounds.height * 0.44
        let rawY = rowCenters[idx] - focusOffset
        let maxOrigin = max(0, docView.frame.height - bounds.height)
        return min(maxOrigin, max(0, rawY))
    }

    private func scrollToRow(_ index:Int, animated:Bool) {
        guard !rowCenters.isEmpty, bounds.height > 10 else { return }
        let targetY = targetOriginY(for:index)
        let clip = scrollView.contentView
        if !animated {
            programmaticScroll = true
            clip.setBoundsOrigin(NSPoint(x:0, y:targetY))
            scrollView.reflectScrolledClipView(clip)
            programmaticScroll = false
            return
        }
        programmaticScroll = true
        NSAnimationContext.runAnimationGroup({ ctx in
            ctx.duration = 0.48
            ctx.timingFunction = CAMediaTimingFunction(controlPoints:0.22, 1.0, 0.36, 1.0)
            clip.animator().setBoundsOrigin(NSPoint(x:0, y:targetY))
        }, completionHandler:{ [weak self] in
            Task { @MainActor in
                self?.programmaticScroll = false
            }
        })
    }

    private func centeredIndexForCurrentOrigin() -> Int {
        guard !rowCenters.isEmpty else { return 0 }
        let focusY = scrollView.contentView.bounds.origin.y + bounds.height * 0.44
        var lo = 0, hi = rowCenters.count - 1
        while lo < hi {
            let mid = (lo + hi) / 2
            if rowCenters[mid] < focusY { lo = mid + 1 } else { hi = mid }
        }
        if lo > 0 && abs(rowCenters[lo - 1] - focusY) < abs(rowCenters[lo] - focusY) {
            return lo - 1
        }
        return lo
    }

    private func handleClipBoundsChanged() {
        guard !programmaticScroll, !rows.isEmpty else { return }
        let recentUserInput = dragging || (CACurrentMediaTime() - lastUserScrollTime < 0.85)
        guard browsing || recentUserInput else { return }
        if !browsing {
            browsing = true
            updateKaraokeTimerState()
        }
        let c = centeredIndexForCurrentOrigin()
        if c != lastReportedCenter {
            lastReportedCenter = c
            refreshRowStyles(focusIndex:c, isBrowsing:true, animated:true)
            onBrowsingChange?(true, c)
        }
        if !dragging {
            scheduleAutoResume()
        }
    }

    private func scheduleAutoResume() {
        resumeWork?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self, !self.dragging else { return }
            self.exitBrowsing(animated:true)
        }
        resumeWork = work
        DispatchQueue.main.asyncAfter(deadline:.now() + 3.2, execute:work)
    }

    override func hitTest(_ point:NSPoint) -> NSView? {
        guard scrollEnabled else { return nil }
        return bounds.contains(convert(point, from:superview)) ? self : nil
    }

    override func scrollWheel(with event:NSEvent) {
        guard scrollEnabled else { return }
        lastUserScrollTime = CACurrentMediaTime()
        resumeWork?.cancel()
        scrollView.scrollWheel(with:event)
    }

    override func mouseDown(with event:NSEvent) {
        guard scrollEnabled, !rows.isEmpty else { return }
        dragging = true
        dragMoved = false
        dragStartWinY = event.locationInWindow.y
        dragStartOriginY = scrollView.contentView.bounds.origin.y
        resumeWork?.cancel()

        let docPt = docView.convert(event.locationInWindow, from:nil)
        clickedRowIndex = rows.firstIndex { $0.frame.contains(docPt) }
    }

    override func mouseDragged(with event:NSEvent) {
        guard dragging else { return }
        let dy = event.locationInWindow.y - dragStartWinY
        if !dragMoved && abs(dy) < 4 { return }
        dragMoved = true
        lastUserScrollTime = CACurrentMediaTime()
        let maxOrigin = max(0, docView.frame.height - bounds.height)
        let newY = min(maxOrigin, max(0, dragStartOriginY + dy))
        let clip = scrollView.contentView
        clip.setBoundsOrigin(NSPoint(x:0, y:newY))
        scrollView.reflectScrolledClipView(clip)
    }

    override func mouseUp(with event:NSEvent) {
        guard dragging else { return }
        dragging = false
        if !dragMoved {
            if let idx = clickedRowIndex, rows.indices.contains(idx) {
                let targetTime = max(0, rows[idx].time)
                exitBrowsing(animated:false)
                onSeek?(targetTime)
            }
        } else {
            scheduleAutoResume()
        }
        clickedRowIndex = nil
    }
}

private struct NativeLyricsRepresentable:NSViewRepresentable {
    let playbackClock:PlaybackClock
    let trackKey:String
    let lyrics:[LyricLine]
    let activeIndex:Int
    let playing:Bool
    let fontStyle:LyricFontStyle
    let fontSize:CGFloat
    let lyricOffset:Double
    let scrollEnabled:Bool
    let resetToken:Int
    let onBrowsingChange:(Bool, Int)->Void
    let onSeek:(Double)->Void

    func makeNSView(context:Context) -> LyricsScrollContainer {
        let v = LyricsScrollContainer(frame:.zero)
        v.onBrowsingChange = onBrowsingChange
        v.onSeek = onSeek
        v.configure(trackKey:trackKey, lyrics:lyrics, activeIndex:activeIndex, playing:playing, fontStyle:fontStyle, fontSize:fontSize, lyricOffset:lyricOffset, scrollEnabled:scrollEnabled, clock:playbackClock)
        context.coordinator.lastResetToken = resetToken
        return v
    }

    func updateNSView(_ nsView:LyricsScrollContainer, context:Context) {
        nsView.onBrowsingChange = onBrowsingChange
        nsView.onSeek = onSeek
        if context.coordinator.lastResetToken != resetToken {
            context.coordinator.lastResetToken = resetToken
            nsView.exitBrowsing(animated:false)
        }
        nsView.configure(trackKey:trackKey, lyrics:lyrics, activeIndex:activeIndex, playing:playing, fontStyle:fontStyle, fontSize:fontSize, lyricOffset:lyricOffset, scrollEnabled:scrollEnabled, clock:playbackClock)
    }

    func makeCoordinator() -> Coordinator { Coordinator() }
    final class Coordinator { var lastResetToken = 0 }
}

private struct LyricsStageView:View, Equatable {
    let playbackClock:PlaybackClock
    let trackKey:String
    let lyrics:[LyricLine]
    let loading:Bool
    let activeIndex:Int
    let playing:Bool
    let fontStyle:LyricFontStyle
    let fontSize:CGFloat
    let lyricOffset:Double
    let scrollEnabled:Bool
    let onSeek:(Double)->Void

    static func ==(lhs:Self,rhs:Self)->Bool {
        lhs.trackKey == rhs.trackKey
        && lhs.loading == rhs.loading
        && lhs.activeIndex == rhs.activeIndex
        && lhs.playing == rhs.playing
        && lhs.fontStyle == rhs.fontStyle
        && abs(lhs.fontSize - rhs.fontSize) < 0.5
        && abs(lhs.lyricOffset - rhs.lyricOffset) < 0.01
        && lhs.lyrics.count == rhs.lyrics.count
        && (lhs.lyrics.first?.words?.count ?? 0) == (rhs.lyrics.first?.words?.count ?? 0)
        && lhs.scrollEnabled == rhs.scrollEnabled
    }

    @State private var browsing = false
    @State private var centeredIndex = 0
    @State private var resetToken = 0

    var body:some View {
        if loading {
            VStack(spacing:12) {
                ProgressView().controlSize(.regular)
                Text("正在获取歌词…").font(.system(size:14)).foregroundStyle(.white.opacity(0.55))
            }
            .frame(maxWidth:.infinity,maxHeight:.infinity)
        }else if lyrics.isEmpty {
            VStack(spacing:10) {
                Image(systemName:"music.quarternote.3").font(.system(size:30)).foregroundStyle(.white.opacity(0.32))
                Text("暂无同步歌词，请静心欣赏").font(.system(size:15,weight:.medium)).foregroundStyle(.white.opacity(0.48))
            }
            .frame(maxWidth:.infinity,maxHeight:.infinity)
        }else{
            GeometryReader { geo in
                let focusY = geo.size.height * 0.44
                ZStack {
                    NativeLyricsRepresentable(
                        playbackClock:playbackClock,
                        trackKey:trackKey,
                        lyrics:lyrics,
                        activeIndex:activeIndex,
                        playing:playing,
                        fontStyle:fontStyle,
                        fontSize:fontSize,
                        lyricOffset:lyricOffset,
                        scrollEnabled:scrollEnabled,
                        resetToken:resetToken,
                        onBrowsingChange:{ isBrowsing, idx in
                            if browsing != isBrowsing { browsing = isBrowsing }
                            if centeredIndex != idx { centeredIndex = idx }
                        },
                        onSeek:{ t in
                            browsing = false
                            onSeek(t)
                        }
                    )

                    if browsing, lyrics.indices.contains(centeredIndex) {
                        let targetLine = lyrics[centeredIndex]
                        HStack(spacing:10) {
                            Text(clock(max(0, targetLine.time)))
                                .font(.system(size:11.5, weight:.semibold).monospacedDigit())
                                .foregroundStyle(.white.opacity(0.92))
                                .padding(.horizontal, 8).padding(.vertical, 3)
                                .background(Color.black.opacity(0.34), in:Capsule())
                                .overlay(Capsule().stroke(Color.white.opacity(0.16), lineWidth:0.8))

                            Rectangle()
                                .fill(
                                    LinearGradient(
                                        colors:[.white.opacity(0.28), .white.opacity(0.06), .white.opacity(0.28)],
                                        startPoint:.leading, endPoint:.trailing
                                    )
                                )
                                .frame(height:1)

                            Button {
                                browsing = false
                                resetToken += 1
                                onSeek(max(0, targetLine.time))
                            } label: {
                                HStack(spacing:4) {
                                    Image(systemName:"play.fill").font(.system(size:9.5, weight:.bold))
                                    Text("跳转").font(.system(size:11, weight:.semibold))
                                }
                                .foregroundStyle(.black)
                                .padding(.horizontal, 10).padding(.vertical, 4)
                                .background(Color.white.opacity(0.92), in:Capsule())
                                .shadow(color:.black.opacity(0.25), radius:6, y:2)
                            }
                            .buttonStyle(.plain)
                            .help("跳转到此句歌词（\(clock(max(0, targetLine.time)))）")
                        }
                        .padding(.horizontal, 6)
                        .position(x:geo.size.width / 2, y:focusY)
                        .transition(.opacity)
                    }
                }
                .onChange(of:trackKey) { _, _ in
                    browsing = false
                    centeredIndex = 0
                }
            }
        }
    }
}

// MARK: - 4. Main NowPlayingView

private struct NowPlayingLyricsBridge:View {
    @ObservedObject var playbackClock:PlaybackClock
    let trackKey:String
    let lyrics:[LyricLine]
    let loading:Bool
    let playing:Bool
    let fontStyle:LyricFontStyle
    let fontSize:CGFloat
    let lyricOffset:Double
    let scrollEnabled:Bool
    let onSeek:(Double)->Void

    private var activeIndex:Int {
        guard !lyrics.isEmpty else{return -1}
        let t = playbackClock.time + lyricOffset + 0.15
        var idx = -1
        for (i,line) in lyrics.enumerated() {
            if line.time <= t {idx=i} else {break}
        }
        return idx
    }

    var body:some View {
        LyricsStageView(
            playbackClock:playbackClock,
            trackKey:trackKey,
            lyrics:lyrics,
            loading:loading,
            activeIndex:activeIndex,
            playing:playing,
            fontStyle:fontStyle,
            fontSize:fontSize,
            lyricOffset:lyricOffset,
            scrollEnabled:scrollEnabled,
            onSeek:{ onSeek(max(0, $0 - lyricOffset)) }
        )
        .equatable()
    }
}

private struct NowPlayingScrubber:View {
    @ObservedObject var playbackClock:PlaybackClock
    let onSeek:(Double)->Void
    @State private var moving=false
    @State private var pos=0.0
    var body:some View {
        VStack(spacing:6) {
            Slider(value:Binding(get:{moving ? pos : min(playbackClock.time,max(1,playbackClock.duration))},set:{pos=$0}),in:0...max(1,playbackClock.duration)){edit in
                moving=edit;if !edit{onSeek(pos)}
            }
            .controlSize(.mini)
            .tint(.white)
            .disabled(playbackClock.duration<=0)

            HStack {
                Text(clock(moving ? pos:playbackClock.time))
                Spacer()
                Text(clock(playbackClock.duration))
            }
            .font(.system(size:11,weight:.medium).monospacedDigit())
            .foregroundStyle(.white.opacity(0.56))
        }
    }
}

struct NowPlayingView:View {
    @EnvironmentObject var lib:Library
    let track:Track
    @State private var showQueue=false
    @State private var showLyricTools=false
    @State private var manualLyricQuery=""

    private var hiResCover:URL? {
        guard var raw=track.cover?.replacingOccurrences(of:"http://",with:"https://"),!raw.isEmpty else{return nil}
        if raw.contains("music.126.net"), let q=raw.range(of:"?param=") {
            raw=String(raw[..<q.lowerBound])+"?param=800y800"
        }else if raw.contains("y.gtimg.cn") {
            raw=raw.replacingOccurrences(of:"T002R300x300M000",with:"T002R800x800M000")
        }
        return URL(string:raw)
    }

    var body:some View {
        VStack(spacing:0) {
            topBar
            GeometryReader { geo in
                let w = geo.size.width
                let h = geo.size.height
                let compact = w < 1040
                let wide = w >= 1480
                let vinylSize:CGFloat = compact ? 256 : (wide ? min(430, max(320, min(h * 0.44, w * 0.22))) : 296)
                let leftColW:CGFloat = compact ? 330 : (wide ? vinylSize + 104 : 390)
                let titleSize:CGFloat = wide ? 34 : (compact ? 24 : 27)
                let subSize:CGFloat = wide ? 16 : 13.5
                let lyricFontSize:CGFloat = wide ? 34 : (compact ? 25 : 27)
                let stageMaxW:CGFloat = min(w - (compact ? 68 : 108), 1480)

                HStack(spacing: compact ? 28 : (wide ? 84 : 56)) {
                    leftColumn(size: vinylSize)
                        .frame(width: leftColW)
                    VStack(spacing: wide ? 24 : 18) {
                        VStack(spacing: wide ? 9 : 7) {
                            Text(track.title)
                                .font(.system(size:titleSize,weight:.semibold))
                                .tracking(0.4)
                                .foregroundStyle(.white)
                                .shadow(color:.black.opacity(0.35),radius:4,y:1)
                                .lineLimit(2)
                                .multilineTextAlignment(.center)
                            Text([track.artist,track.album ?? ""].filter{!$0.isEmpty}.joined(separator:" · "))
                                .font(.system(size:subSize,weight:.regular))
                                .tracking(0.2)
                                .foregroundStyle(.white.opacity(0.68))
                                .lineLimit(1)
                        }
                        .padding(.top, wide ? 10 : 4)

                        NowPlayingLyricsBridge(
                            playbackClock:lib.playbackClock,
                            trackKey:track.key,
                            lyrics:lib.lyrics,
                            loading:lib.lyricsLoading,
                            playing:lib.playing,
                            fontStyle:lib.lyricFont,
                            fontSize:lyricFontSize,
                            lyricOffset:lib.lyricOffset,
                            scrollEnabled:!showQueue,
                            onSeek:{ lib.seek($0) }
                        )
                    }
                    .frame(maxWidth:.infinity,maxHeight:.infinity)
                }
                .frame(maxWidth:stageMaxW, maxHeight:.infinity)
                .frame(maxWidth:.infinity, maxHeight:.infinity)
                .padding(.bottom, wide ? 44 : 32)
            }
        }
        .frame(maxWidth:.infinity,maxHeight:.infinity)
        .overlay(alignment:.trailing) {
            if showQueue {
                queueDrawer
                    .transition(.move(edge:.trailing).combined(with:.opacity))
            }
        }
        .animation(.spring(response:0.32, dampingFraction:0.86), value:showQueue)
        .background { NowPlayingBackdrop(coverURL:hiResCover).equatable().ignoresSafeArea() }
        .environment(\.colorScheme,.dark)
    }

    private var queueDrawer:some View {
        VStack(spacing:0) {
            HStack {
                VStack(alignment:.leading,spacing:2) {
                    Text("播放队列").font(.system(size:16,weight:.semibold)).foregroundStyle(.white)
                    Text("\(lib.queue.count) 首歌曲").font(.system(size:11.5)).foregroundStyle(.white.opacity(0.55))
                }
                Spacer()
                Button{
                    withAnimation(.spring(response:0.30,dampingFraction:0.86)){showQueue=false}
                }label:{
                    Image(systemName:"xmark")
                        .font(.system(size:12,weight:.semibold))
                        .foregroundStyle(.white.opacity(0.85))
                        .frame(width:28,height:28)
                        .background(Color.white.opacity(0.12),in:Circle())
                }.buttonStyle(.plain)
            }
            .padding(.horizontal,18).padding(.top,18).padding(.bottom,14)

            Rectangle().fill(Color.white.opacity(0.10)).frame(height:1)

            if lib.queue.isEmpty {
                VStack(spacing:8) {
                    Image(systemName:"music.note.list").font(.system(size:24)).foregroundStyle(.white.opacity(0.35))
                    Text("播放队列为空").font(.system(size:13)).foregroundStyle(.white.opacity(0.55))
                }.frame(maxWidth:.infinity,maxHeight:.infinity)
            }else{
                ScrollView(showsIndicators:true) {
                    LazyVStack(spacing:4) {
                        ForEach(lib.queue, id:\.key) { item in
                            let active = item.key == lib.current?.key
                            HStack(spacing:10) {
                                Button{
                                    lib.play(item, lib.queue)
                                }label:{
                                    HStack(spacing:10) {
                                        Cover(url:item.cover, radius:6).frame(width:38,height:38)
                                            .overlay{
                                                if active {
                                                    RoundedRectangle(cornerRadius:6,style:.continuous).fill(.black.opacity(0.45))
                                                    Image(systemName:lib.playing ? "waveform":"play.fill")
                                                        .font(.system(size:12,weight:.bold)).foregroundStyle(.white)
                                                }
                                            }
                                        VStack(alignment:.leading,spacing:2) {
                                            Text(item.title)
                                                .font(.system(size:13, weight:active ? .semibold : .medium))
                                                .foregroundStyle(active ? accentInk : .white.opacity(0.92))
                                                .lineLimit(1)
                                            Text(item.artist + " · " + item.source.short)
                                                .font(.system(size:11))
                                                .foregroundStyle(.white.opacity(0.55))
                                                .lineLimit(1)
                                        }
                                        Spacer(minLength:0)
                                    }.contentShape(Rectangle())
                                }.buttonStyle(.plain)

                                Button{
                                    lib.queue.removeAll{$0.key==item.key}
                                }label:{
                                    Image(systemName:"xmark")
                                        .font(.system(size:10.5,weight:.medium))
                                        .foregroundStyle(.white.opacity(0.42))
                                        .frame(width:24,height:24)
                                        .contentShape(Rectangle())
                                }.buttonStyle(.plain).help("从队列移除")
                            }
                            .padding(.horizontal,10).padding(.vertical,6)
                            .background(active ? Color.white.opacity(0.12) : Color.clear, in:RoundedRectangle(cornerRadius:9,style:.continuous))
                        }
                    }
                    .padding(10)
                }
            }
        }
        .frame(width:330)
        .frame(maxHeight:.infinity)
        .background(.ultraThinMaterial, in:RoundedRectangle(cornerRadius:18,style:.continuous))
        .background(Color.black.opacity(0.48), in:RoundedRectangle(cornerRadius:18,style:.continuous))
        .overlay(RoundedRectangle(cornerRadius:18,style:.continuous).stroke(Color.white.opacity(0.14),lineWidth:1))
        .shadow(color:.black.opacity(0.45),radius:24,x:-6)
        .padding(.top,84).padding(.bottom,26).padding(.trailing,24)
    }

    private var topBar:some View {
        HStack(spacing:12) {
            Button{
                withAnimation(.spring(response:0.32,dampingFraction:0.88)){lib.showNowPlaying=false}
            }label:{
                Image(systemName:"chevron.down")
                    .font(.system(size:14,weight:.semibold))
                    .foregroundStyle(.white.opacity(0.9))
                    .frame(width:34,height:34)
                    .background(Color.white.opacity(0.12),in:Circle())
                    .overlay(Circle().stroke(Color.white.opacity(0.14),lineWidth:0.8))
            }
            .buttonStyle(.plain)
            .keyboardShortcut(.cancelAction)
            .help("收起播放界面（Esc）")

            Spacer()

            HStack(spacing:8) {
                if !lib.mixingBadge.isEmpty {
                    HStack(spacing:5) {
                        Image(systemName:"infinity").font(.system(size:10.5,weight:.bold))
                        Text(lib.mixingBadge).font(.system(size:11.5,weight:.semibold))
                    }
                    .foregroundStyle(.white)
                    .padding(.horizontal,10).padding(.vertical,5)
                    .background(LinearGradient(colors:[accentInk,recordLabel],startPoint:.leading,endPoint:.trailing),in:Capsule())
                }
                HStack(spacing:6) {
                    Image(systemName:track.source.symbol).font(.system(size:11,weight:.semibold)).foregroundStyle(track.source.tint)
                    Text(track.source.name).font(.system(size:11.5,weight:.medium)).foregroundStyle(.white.opacity(0.88))
                    if !lib.level.isEmpty {
                        Text("·").foregroundStyle(.white.opacity(0.4))
                        Text(lib.level).font(.system(size:11,weight:.semibold)).foregroundStyle(.white.opacity(0.85))
                    }
                }
                .padding(.horizontal,11).padding(.vertical,5)
                .background(Color.white.opacity(0.11),in:Capsule())
                .overlay(Capsule().stroke(Color.white.opacity(0.12),lineWidth:0.8))
            }
        }
        .padding(.horizontal,30)
        .padding(.top,38)
        .padding(.bottom,10)
    }

    private func leftColumn(size:CGFloat) -> some View {
        let liked=lib.likes.contains{$0.key==track.key}
        return VStack(spacing:24) {
            Spacer(minLength:0)
            TurntableView(coverURL:hiResCover, playing:lib.playing, size:size).equatable()

            VStack(spacing:14) {
                NowPlayingScrubber(playbackClock:lib.playbackClock){ lib.seek($0) }

                HStack(spacing:20) {
                    glassButton("shuffle","随机播放",active:lib.shuffle,size:14){lib.shuffle.toggle()}
                    glassButton("backward.end.fill","上一首",size:18){lib.skip(-1)}.disabled(lib.queue.isEmpty)
                    Button{lib.toggle()}label:{
                        ZStack{
                            Circle().fill(Color.white).frame(width:52,height:52)
                                .shadow(color:.black.opacity(0.25),radius:10,y:4)
                            if lib.preparing{ProgressView().controlSize(.small).colorScheme(.light)}
                            else{
                                Image(systemName:lib.playing ? "pause.fill":"play.fill")
                                    .font(.system(size:20,weight:.bold))
                                    .foregroundStyle(.black)
                                    .offset(x:lib.playing ? 0:2)
                            }
                        }
                    }.buttonStyle(.plain).keyboardShortcut(.space,modifiers:[])
                    glassButton("forward.end.fill","下一首",size:18){lib.skip(1)}.disabled(lib.queue.isEmpty)
                    glassButton(lib.repeatOne ? "repeat.1":"repeat","单曲循环",active:lib.repeatOne,size:14){lib.repeatOne.toggle()}
                }

                HStack(spacing:10) {
                    glassButton(liked ? "heart.fill":"heart",liked ? "取消喜欢":"喜欢",active:liked,size:15){lib.toggleLike(track)}
                    glassButton("folder.badge.plus","添加到歌单",size:14){lib.pendingAddTrack=track}
                    glassButton("infinity","无缝切歌：\(lib.mixMode.title)",active:lib.mixMode != .off,size:14){
                        switch lib.mixMode {
                        case .smart: lib.mixMode = .standard; lib.notify("无缝切歌：柔和淡化（4秒）")
                        case .standard: lib.mixMode = .off; lib.notify("已关闭无缝切歌")
                        case .off: lib.mixMode = .smart; lib.notify("已开启智能混音")
                        }
                    }
                    glassButton("list.bullet","播放队列",active:showQueue,size:14){
                        withAnimation(.spring(response:0.32,dampingFraction:0.86)){showQueue.toggle()}
                    }
                    glassButton("timer","歌词时间校准与手动匹配",active:showLyricTools || abs(lib.lyricOffset) >= 0.05,size:14){
                        manualLyricQuery=""
                        showLyricTools.toggle()
                    }
                    .popover(isPresented:$showLyricTools,arrowEdge:.top) {
                        lyricToolsPopover
                    }
                    Spacer()
                    if !lib.isApple {
                        Image(systemName:lib.volume>0 ? "speaker.wave.2.fill":"speaker.slash.fill")
                            .font(.system(size:12))
                            .foregroundStyle(.white.opacity(0.65))
                            .onTapGesture{lib.volume=lib.volume>0 ? 0:0.75}
                        Slider(value:$lib.volume,in:0...1)
                            .controlSize(.mini)
                            .tint(.white.opacity(0.85))
                            .frame(width:68)
                    }
                }
                .padding(.top,2)
            }
            .frame(maxWidth:size + 16)
            Spacer(minLength:0)
        }
    }

    private var lyricToolsPopover:some View {
        VStack(alignment:.leading,spacing:14) {
            HStack {
                Text("歌词校准与匹配").font(.system(size:14,weight:.semibold)).foregroundStyle(.white)
                Spacer()
                if abs(lib.lyricOffset) >= 0.05 {
                    Button("重置") { lib.resetLyricOffset() }
                        .font(.system(size:11.5,weight:.medium))
                        .foregroundStyle(accentInk)
                        .buttonStyle(.plain)
                }
            }

            VStack(alignment:.leading,spacing:7) {
                HStack {
                    Text("时间偏移").font(.system(size:12)).foregroundStyle(.white.opacity(0.68))
                    Spacer()
                    let sign = lib.lyricOffset > 0 ? "+" : ""
                    Text(abs(lib.lyricOffset) < 0.05 ? "0.0s（默认）" : "\(sign)\(String(format:"%.1f",lib.lyricOffset))s")
                        .font(.system(size:12,weight:.semibold).monospacedDigit())
                        .foregroundStyle(abs(lib.lyricOffset) < 0.05 ? .white.opacity(0.75) : accentInk)
                }
                HStack(spacing:8) {
                    Button { lib.adjustLyricOffset(-1.0) } label: {
                        Text("-1.0s").font(.system(size:11.5,weight:.medium).monospacedDigit())
                            .frame(maxWidth:.infinity).padding(.vertical,5)
                            .background(Color.white.opacity(0.10),in:RoundedRectangle(cornerRadius:7,style:.continuous))
                    }.buttonStyle(.plain).help("歌词偏快时点此延后 1 秒")

                    Button { lib.adjustLyricOffset(-0.5) } label: {
                        Text("延后 0.5s").font(.system(size:11.5,weight:.medium))
                            .frame(maxWidth:.infinity).padding(.vertical,5)
                            .background(Color.white.opacity(0.12),in:RoundedRectangle(cornerRadius:7,style:.continuous))
                    }.buttonStyle(.plain).help("歌词偏快时点此延后 0.5 秒")

                    Button { lib.adjustLyricOffset(0.5) } label: {
                        Text("提前 0.5s").font(.system(size:11.5,weight:.medium))
                            .frame(maxWidth:.infinity).padding(.vertical,5)
                            .background(Color.white.opacity(0.12),in:RoundedRectangle(cornerRadius:7,style:.continuous))
                    }.buttonStyle(.plain).help("歌词偏慢时点此提前 0.5 秒")

                    Button { lib.adjustLyricOffset(1.0) } label: {
                        Text("+1.0s").font(.system(size:11.5,weight:.medium).monospacedDigit())
                            .frame(maxWidth:.infinity).padding(.vertical,5)
                            .background(Color.white.opacity(0.10),in:RoundedRectangle(cornerRadius:7,style:.continuous))
                    }.buttonStyle(.plain).help("歌词偏慢时点此提前 1 秒")
                }
                .foregroundStyle(.white.opacity(0.92))
                Text("校准值会按歌曲自动记住（B 站视频有片头时可按「延后」）")
                    .font(.system(size:10.5)).foregroundStyle(.white.opacity(0.48))
            }

            Divider().overlay(Color.white.opacity(0.12))

            VStack(alignment:.leading,spacing:7) {
                Text("手动搜歌词匹配").font(.system(size:12)).foregroundStyle(.white.opacity(0.68))
                HStack(spacing:6) {
                    TextField("输入歌名或歌手，如：晴天 周杰伦",text:$manualLyricQuery)
                        .textFieldStyle(.plain)
                        .font(.system(size:12))
                        .foregroundStyle(.white)
                        .padding(.horizontal,9).padding(.vertical,6)
                        .background(Color.white.opacity(0.10),in:RoundedRectangle(cornerRadius:7,style:.continuous))
                        .onSubmit {
                            lib.manualMatchLyrics(keyword:manualLyricQuery)
                            showLyricTools = false
                        }
                    Button("匹配") {
                        lib.manualMatchLyrics(keyword:manualLyricQuery)
                        showLyricTools = false
                    }
                    .font(.system(size:12,weight:.semibold))
                    .foregroundStyle(.black)
                    .padding(.horizontal,11).padding(.vertical,6)
                    .background(Color.white.opacity(0.92),in:RoundedRectangle(cornerRadius:7,style:.continuous))
                    .buttonStyle(.plain)
                    .disabled(manualLyricQuery.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty)
                }
            }
        }
        .padding(16)
        .frame(width:310)
        .background(Color(red:0.12,green:0.12,blue:0.14))
        .environment(\.colorScheme,.dark)
    }

    private func glassButton(_ symbol:String,_ help:String,active:Bool=false,size:CGFloat=15,_ action:@escaping ()->Void) -> some View {
        Button(action:action) {
            Image(systemName:symbol)
                .font(.system(size:size,weight:.semibold))
                .foregroundStyle(active ? accentInk : .white.opacity(0.82))
                .frame(width:34,height:34)
                .background(active ? Color.white.opacity(0.16) : Color.white.opacity(0.06),in:Circle())
                .contentShape(Circle())
        }.buttonStyle(.plain).help(help)
    }
}
