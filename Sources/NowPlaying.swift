import SwiftUI
import AppKit
import QuartzCore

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

private struct ScrollWheelOverlay:NSViewRepresentable {
    var onScroll:(CGFloat)->Void
    func makeNSView(context:Context)->WheelView {
        let v=WheelView()
        v.onScroll=onScroll
        return v
    }
    func updateNSView(_ nsView:WheelView,context:Context){ nsView.onScroll=onScroll }
    final class WheelView:NSView {
        var onScroll:((CGFloat)->Void)?
        private var monitor:Any?
        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            if let m=monitor{NSEvent.removeMonitor(m);monitor=nil}
            guard window != nil else{return}
            monitor=NSEvent.addLocalMonitorForEvents(matching:.scrollWheel){[weak self] event in
                guard let self, let win=self.window, event.window===win else{return event}
                let pt=self.convert(event.locationInWindow,from:nil)
                if self.bounds.contains(pt) {
                    let dy=event.hasPreciseScrollingDeltas ? event.scrollingDeltaY : event.scrollingDeltaY * 14
                    self.onScroll?(dy)
                    return nil
                }
                return event
            }
        }
        deinit { if let m=monitor{NSEvent.removeMonitor(m)} }
    }
}

private struct LyricsStageView:View, Equatable {
    let trackKey:String
    let lyrics:[LyricLine]
    let loading:Bool
    let activeIndex:Int
    let onSeek:(Double)->Void

    static func ==(lhs:Self,rhs:Self)->Bool {
        lhs.trackKey == rhs.trackKey && lhs.loading == rhs.loading && lhs.activeIndex == rhs.activeIndex && lhs.lyrics.count == rhs.lyrics.count
    }

    @State private var hoveredLine:Int?
    @State private var manualOffset:CGFloat=0
    @State private var manualBrowsing=false
    @State private var resumeTask:Task<Void,Never>?

    private func rowHeight(for line:LyricLine, width:CGFloat) -> CGFloat {
        let charsPerLine = max(12, Int((width - 44) / 23))
        let mainLines = max(1, (line.text.count + charsPerLine - 1) / charsPerLine)
        let transH:CGFloat = (line.translation?.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty == false) ? 24 : 0
        return CGFloat(mainLines) * 32 + transH + 10
    }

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
                let w = max(260, geo.size.width)
                let spacing:CGFloat = 20
                let heights = lyrics.map { rowHeight(for:$0, width:w) }
                let centers:[CGFloat] = {
                    var res = [CGFloat](); res.reserveCapacity(heights.count)
                    var y:CGFloat = 0
                    for h in heights {
                        res.append(y + h / 2)
                        y += h + spacing
                    }
                    return res
                }()
                let focusY = geo.size.height * 0.44
                let targetIdx = min(max(0, activeIndex), max(0, centers.count - 1))
                let autoY = focusY - (centers.isEmpty ? 0 : centers[targetIdx])
                let totalH = heights.reduce(0, +) + CGFloat(max(0, heights.count - 1)) * spacing
                let minY = focusY - totalH - 40
                let maxY = focusY + 40
                let currentY = manualBrowsing ? min(maxY, max(minY, manualOffset)) : autoY

                ZStack(alignment:.top) {
                    VStack(spacing:spacing) {
                        ForEach(Array(lyrics.enumerated()), id:\.offset) { idx, line in
                            let isActive = idx == activeIndex
                            let isHovered = hoveredLine == idx
                            let dist = activeIndex >= 0 ? abs(idx - activeIndex) : 1
                            let opacity:Double = isActive ? 1.0 : (isHovered ? 0.85 : (dist == 1 ? 0.46 : (dist == 2 ? 0.28 : 0.16)))
                            Button {
                                manualBrowsing = false
                                resumeTask?.cancel()
                                if line.time > 0 { onSeek(line.time) }
                            } label: {
                                VStack(spacing:5) {
                                    Text(line.text)
                                        .font(.system(size:22, weight:isActive ? .semibold : .regular))
                                        .tracking(0.2)
                                        .lineSpacing(4)
                                        .foregroundStyle(.white.opacity(opacity))
                                        .multilineTextAlignment(.center)
                                    if let trans = line.translation, !trans.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty {
                                        Text(trans)
                                            .font(.system(size:13.5, weight:.regular))
                                            .foregroundStyle(.white.opacity(isActive ? 0.78 : opacity * 0.80))
                                            .multilineTextAlignment(.center)
                                    }
                                }
                                .frame(maxWidth:.infinity, minHeight:heights[idx])
                                .padding(.horizontal, 22)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .animation(.easeOut(duration:0.32), value:isActive)
                            .onHover { hoveredLine = $0 ? idx : (hoveredLine == idx ? nil : hoveredLine) }
                        }
                    }
                    .offset(y:currentY)
                    .animation(manualBrowsing ? nil : .timingCurve(0.22, 1.0, 0.36, 1.0, duration:0.62), value:activeIndex)
                    .animation(.timingCurve(0.22, 1.0, 0.36, 1.0, duration:0.52), value:manualBrowsing)
                }
                .frame(width:geo.size.width, height:geo.size.height, alignment:.top)
                .clipped()
                .background(
                    ScrollWheelOverlay { dy in
                        if !manualBrowsing {
                            manualOffset = autoY
                            manualBrowsing = true
                        }
                        manualOffset = min(maxY, max(minY, manualOffset + dy))
                        resumeTask?.cancel()
                        resumeTask = Task {
                            try? await Task.sleep(for:.seconds(3.0))
                            if !Task.isCancelled { manualBrowsing = false }
                        }
                    }
                )
                .mask(
                    LinearGradient(
                        stops:[
                            .init(color:.clear,location:0),
                            .init(color:.white,location:0.15),
                            .init(color:.white,location:0.83),
                            .init(color:.clear,location:1)
                        ],
                        startPoint:.top,endPoint:.bottom
                    )
                )
                .onChange(of:trackKey) { _, _ in
                    manualBrowsing = false; resumeTask?.cancel()
                }
            }
        }
    }
}

// MARK: - 4. Main NowPlayingView

struct NowPlayingView:View {
    @EnvironmentObject var lib:Library
    let track:Track
    @State private var moving=false
    @State private var pos=0.0
    @State private var showQueue=false

    private var hiResCover:URL? {
        guard var raw=track.cover?.replacingOccurrences(of:"http://",with:"https://"),!raw.isEmpty else{return nil}
        if raw.contains("music.126.net"), let q=raw.range(of:"?param=") {
            raw=String(raw[..<q.lowerBound])+"?param=800y800"
        }else if raw.contains("y.gtimg.cn") {
            raw=raw.replacingOccurrences(of:"T002R300x300M000",with:"T002R800x800M000")
        }
        return URL(string:raw)
    }

    private var activeIndex:Int {
        guard !lib.lyrics.isEmpty else{return -1}
        let t = lib.time + 0.25
        var idx = -1
        for (i,line) in lib.lyrics.enumerated() {
            if line.time <= t {idx=i} else {break}
        }
        return idx
    }

    var body:some View {
        VStack(spacing:0) {
            topBar
            GeometryReader { geo in
                let compact = geo.size.width < 1040
                HStack(spacing: compact ? 28 : 52) {
                    leftColumn(size: compact ? 256 : 296)
                        .frame(width: compact ? 330 : 390)
                    VStack(spacing:18) {
                        VStack(spacing:7) {
                            Text(track.title)
                                .font(.system(size:26,weight:.semibold))
                                .tracking(0.4)
                                .foregroundStyle(.white)
                                .shadow(color:.black.opacity(0.35),radius:4,y:1)
                                .lineLimit(2)
                                .multilineTextAlignment(.center)
                            Text([track.artist,track.album ?? ""].filter{!$0.isEmpty}.joined(separator:" · "))
                                .font(.system(size:13.5,weight:.regular))
                                .tracking(0.2)
                                .foregroundStyle(.white.opacity(0.68))
                                .lineLimit(1)
                        }
                        .padding(.top,4)

                        LyricsStageView(
                            trackKey:track.key,
                            lyrics:lib.lyrics,
                            loading:lib.lyricsLoading,
                            activeIndex:activeIndex,
                            onSeek:{ lib.seek($0) }
                        )
                        .equatable()
                    }
                    .frame(maxWidth:.infinity,maxHeight:.infinity)
                }
                .padding(.horizontal, compact ? 34 : 54)
                .padding(.bottom, 32)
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
                VStack(spacing:6) {
                    Slider(value:Binding(get:{moving ? pos : min(lib.time,max(1,lib.duration))},set:{pos=$0}),in:0...max(1,lib.duration)){edit in
                        moving=edit;if !edit{lib.seek(pos)}
                    }
                    .controlSize(.mini)
                    .tint(.white)
                    .disabled(lib.duration<=0)

                    HStack {
                        Text(clock(moving ? pos:lib.time))
                        Spacer()
                        Text(clock(lib.duration))
                    }
                    .font(.system(size:11,weight:.medium).monospacedDigit())
                    .foregroundStyle(.white.opacity(0.56))
                }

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
