import SwiftUI

struct TurntableView:View {
    let coverURL:String?
    let playing:Bool
    let size:CGFloat

    @State private var baseAngle:Double = 0
    @State private var spinStart:Date? = nil
    private let degreesPerSecond:Double = 24.0 // ~15s per revolution, calm & realistic

    private func currentAngle(at date:Date) -> Double {
        guard playing, let start = spinStart else { return baseAngle }
        return baseAngle + date.timeIntervalSince(start) * degreesPerSecond
    }

    var body:some View {
        ZStack(alignment:.topTrailing) {
            // Platter + spinning vinyl disc
            TimelineView(.animation(minimumInterval:1.0/30.0, paused:!playing)) { timeline in
                let angle = currentAngle(at:timeline.date)
                ZStack {
                    // Subtle frosted platter halo
                    Circle()
                        .fill(Color.white.opacity(0.06))
                        .frame(width:size + 18, height:size + 18)
                        .overlay(Circle().stroke(Color.white.opacity(0.10), lineWidth:1))

                    // Spinning black vinyl + grooves + center album label
                    ZStack {
                        Circle()
                            .fill(
                                RadialGradient(
                                    colors:[Color(white:0.14),Color(white:0.05),Color(white:0.09),Color(white:0.03)],
                                    center:.center, startRadius:size * 0.22, endRadius:size * 0.5
                                )
                            )
                        // Fine concentric vinyl grooves
                        ForEach(0..<14, id:\.self) { i in
                            Circle()
                                .stroke(Color.white.opacity(i % 3 == 0 ? 0.09 : 0.035), lineWidth:0.6)
                                .padding(size * (0.04 + 0.017 * CGFloat(i)))
                        }
                        // Circular album cover in center
                        Cover(url:coverURL, radius:size * 0.30)
                            .frame(width:size * 0.60, height:size * 0.60)
                            .clipShape(Circle())
                            .overlay(Circle().stroke(Color.black.opacity(0.7), lineWidth:4))
                            .overlay(Circle().stroke(Color.white.opacity(0.16), lineWidth:0.8))

                        // Center spindle hole
                        Circle()
                            .fill(Color(white:0.12))
                            .frame(width:16, height:16)
                            .overlay(Circle().stroke(Color.white.opacity(0.35), lineWidth:1.2))
                    }
                    .frame(width:size, height:size)
                    .rotationEffect(.degrees(angle))

                    // Stationary realistic vinyl light reflection sheen
                    Circle()
                        .fill(
                            AngularGradient(
                                colors:[
                                    .clear, .white.opacity(0.11), .clear, .clear,
                                    .white.opacity(0.08), .clear, .clear
                                ],
                                center:.center
                            )
                        )
                        .frame(width:size, height:size)
                        .allowsHitTesting(false)
                }
                .shadow(color:.black.opacity(0.55), radius:26, y:14)
            }
            .padding(.top, 26)
            .padding(.trailing, 18)

            // Realistic metallic Tonearm (唱针)
            TonearmView(length:size * 0.54)
                .rotationEffect(.degrees(playing ? 4 : -26), anchor:UnitPoint(x:0.5, y:0.12))
                .animation(.spring(response:0.58, dampingFraction:0.78), value:playing)
                .offset(x:8, y:-4)
        }
        .onAppear {
            if playing { spinStart = Date() }
        }
        .onChange(of:playing) { _, isNowPlaying in
            if isNowPlaying {
                spinStart = Date()
            } else if let start = spinStart {
                baseAngle = (baseAngle + Date().timeIntervalSince(start) * degreesPerSecond)
                    .truncatingRemainder(dividingBy:360)
                spinStart = nil
            }
        }
    }
}

private struct TonearmView:View {
    let length:CGFloat
    var body:some View {
        ZStack(alignment:.top) {
            // Arm shaft + angled headshell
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

            // Headshell / stylus cartridge at tip
            RoundedRectangle(cornerRadius:3.5, style:.continuous)
                .fill(LinearGradient(colors:[Color(white:0.28),Color(white:0.14)], startPoint:.top, endPoint:.bottom))
                .frame(width:12, height:22)
                .overlay(RoundedRectangle(cornerRadius:3.5, style:.continuous).stroke(Color.white.opacity(0.28), lineWidth:0.8))
                .rotationEffect(.degrees(22))
                .offset(x:-length * 0.24, y:18 + length - 10)
                .shadow(color:.black.opacity(0.5), radius:4, y:2)

            // Pivot base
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

private struct LyricYKey:PreferenceKey {
    static var defaultValue:[Int:CGFloat] = [:]
    static func reduce(value:inout [Int:CGFloat], nextValue:()->[Int:CGFloat]) {
        value.merge(nextValue(), uniquingKeysWith:{ _, new in new })
    }
}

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

struct NowPlayingView:View {
    @EnvironmentObject var lib:Library
    let track:Track
    @State private var moving=false
    @State private var pos=0.0
    @State private var hoveredLine:Int?
    @State private var lineMidY=[Int:CGFloat]()
    @State private var manualOffset:CGFloat=0
    @State private var manualBrowsing=false
    @State private var resumeTask:Task<Void,Never>?

    private var hiResCover:URL? {
        guard var raw=track.cover?.replacingOccurrences(of:"http://",with:"https://"),!raw.isEmpty else{return nil}
        if raw.contains("music.126.net"), let q=raw.range(of:"?param=") {
            raw=String(raw[..<q.lowerBound])+"?param=800y800"
        }else if raw.contains("y.gtimg.cn") {
            raw=raw.replacingOccurrences(of:"T002R300x300M000",with:"T002R800x800M000")
        }
        return URL(string:raw)
    }

    private func indexAt(_ t:Double) -> Int {
        guard !lib.lyrics.isEmpty else{return -1}
        var idx = -1
        for (i,line) in lib.lyrics.enumerated() {
            if line.time <= t {idx=i} else {break}
        }
        return idx
    }

    private var activeIndex:Int { indexAt(lib.time + 0.14) }
    private var scrollIndex:Int { max(0, indexAt(lib.time + 0.50)) }

    var body:some View {
        VStack(spacing:0) {
            topBar
            GeometryReader { geo in
                let compact = geo.size.width < 1040
                HStack(spacing: compact ? 28 : 52) {
                    leftColumn(size: compact ? 256 : 296)
                        .frame(width: compact ? 330 : 390)
                    rightLyricsColumn
                        .frame(maxWidth:.infinity,maxHeight:.infinity)
                }
                .padding(.horizontal, compact ? 34 : 54)
                .padding(.bottom, 32)
            }
        }
        .frame(maxWidth:.infinity,maxHeight:.infinity)
        .background { backdrop.ignoresSafeArea() }
        .preferredColorScheme(.dark)
    }

    private var backdrop:some View {
        ZStack {
            Color(red:0.06,green:0.06,blue:0.07)
            if let url=hiResCover {
                AsyncImage(url:url){ phase in
                    if let img=phase.image {
                        ZStack {
                            img.resizable().scaledToFill()
                                .scaleEffect(1.18)
                                .blur(radius:64)
                                .saturation(1.38)
                                .opacity(0.72)
                            img.resizable().scaledToFill()
                                .scaleEffect(1.06)
                                .blur(radius:16)
                                .opacity(0.38)
                                .mask(
                                    LinearGradient(
                                        stops:[
                                            .init(color:.white,location:0),
                                            .init(color:.white.opacity(0.60),location:0.38),
                                            .init(color:.clear,location:0.78)
                                        ],
                                        startPoint:.leading,endPoint:.trailing
                                    )
                                )
                        }
                    }
                }
                .allowsHitTesting(false)
            }
            LinearGradient(
                stops:[
                    .init(color:Color.black.opacity(0.26),location:0),
                    .init(color:Color.black.opacity(0.56),location:0.45),
                    .init(color:Color.black.opacity(0.76),location:1)
                ],
                startPoint:.leading,endPoint:.trailing
            )
            RadialGradient(
                colors:[Color.clear,Color.black.opacity(0.46)],
                center:.center,startRadius:220,endRadius:900
            )
        }
        .clipped()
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
            TurntableView(coverURL:hiResCover?.absoluteString ?? track.cover, playing:lib.playing, size:size)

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

                HStack(spacing:12) {
                    glassButton(liked ? "heart.fill":"heart",liked ? "取消喜欢":"喜欢",active:liked,size:15){lib.toggleLike(track)}
                    glassButton("folder.badge.plus","添加到歌单",size:14){lib.pendingAddTrack=track}
                    glassButton("infinity","无缝切歌：\(lib.mixMode.title)",active:lib.mixMode != .off,size:14){
                        switch lib.mixMode {
                        case .smart: lib.mixMode = .standard; lib.notify("无缝切歌：柔和淡化（4秒）")
                        case .standard: lib.mixMode = .off; lib.notify("已关闭无缝切歌")
                        case .off: lib.mixMode = .smart; lib.notify("已开启智能混音")
                        }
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
                            .frame(width:84)
                    }
                }
                .padding(.top,2)
            }
            .frame(maxWidth:size + 16)
            Spacer(minLength:0)
        }
    }

    private var rightLyricsColumn:some View {
        VStack(spacing:18) {
            VStack(spacing:7) {
                Text(track.title)
                    .font(.system(size:26,weight:.semibold,design:.default))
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

            if lib.lyricsLoading {
                VStack(spacing:12) {
                    ProgressView().controlSize(.regular)
                    Text("正在获取歌词…").font(.system(size:14)).foregroundStyle(.white.opacity(0.55))
                }
                .frame(maxWidth:.infinity,maxHeight:.infinity)
            }else if lib.lyrics.isEmpty {
                VStack(spacing:10) {
                    Image(systemName:"music.quarternote.3").font(.system(size:30)).foregroundStyle(.white.opacity(0.32))
                    Text("暂无同步歌词，请静心欣赏").font(.system(size:15,weight:.medium)).foregroundStyle(.white.opacity(0.48))
                }
                .frame(maxWidth:.infinity,maxHeight:.infinity)
            }else{
                GeometryReader { geo in
                    let focusY = geo.size.height * 0.44
                    let targetMid = lineMidY[scrollIndex] ?? lineMidY[0] ?? 0
                    let autoY = focusY - targetMid
                    let totalMaxY = (lineMidY.values.max() ?? 0)
                    let minY = focusY - totalMaxY - 40
                    let maxY = focusY + 40
                    let currentY = manualBrowsing ? min(maxY, max(minY, manualOffset)) : autoY

                    ZStack(alignment:.top) {
                        VStack(spacing:22) {
                            ForEach(Array(lib.lyrics.enumerated()),id:\.offset) { idx, line in
                                let isActive = idx == activeIndex
                                let isHovered = hoveredLine == idx
                                let dist = activeIndex >= 0 ? abs(idx - activeIndex) : 1
                                let opacity:Double = isActive ? 1.0 : (isHovered ? 0.86 : (dist == 1 ? 0.48 : (dist == 2 ? 0.30 : 0.18)))
                                Button{
                                    manualBrowsing=false
                                    resumeTask?.cancel()
                                    if line.time > 0 {lib.seek(line.time)}
                                }label:{
                                    VStack(spacing:6) {
                                        Text(line.text)
                                            .font(.system(size:22.5, weight:isActive ? .semibold : .regular))
                                            .tracking(0.35)
                                            .lineSpacing(4)
                                            .foregroundStyle(.white.opacity(opacity))
                                            .multilineTextAlignment(.center)
                                            .shadow(color:isActive ? .black.opacity(0.35) : .clear, radius:3, y:1)
                                        if let trans=line.translation, !trans.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty {
                                            Text(trans)
                                                .font(.system(size:13.5, weight:.regular))
                                                .tracking(0.2)
                                                .foregroundStyle(.white.opacity(isActive ? 0.78 : opacity * 0.80))
                                                .multilineTextAlignment(.center)
                                        }
                                    }
                                    .frame(maxWidth:.infinity)
                                    .padding(.vertical,4)
                                    .padding(.horizontal,22)
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)
                                .scaleEffect(isActive ? 1.05 : 0.96, anchor:.center)
                                .animation(.easeInOut(duration:0.42), value:isActive)
                                .animation(.easeOut(duration:0.16), value:isHovered)
                                .onHover{hoveredLine = $0 ? idx : (hoveredLine == idx ? nil : hoveredLine)}
                                .background(
                                    GeometryReader { rowGeo in
                                        Color.clear.preference(key:LyricYKey.self, value:[idx: rowGeo.frame(in:.named("lyricsStack")).midY])
                                    }
                                )
                            }
                        }
                        .coordinateSpace(name:"lyricsStack")
                        .onPreferenceChange(LyricYKey.self) { vals in
                            if !vals.isEmpty { lineMidY = vals }
                        }
                        .offset(y:currentY)
                        .animation(manualBrowsing ? nil : .spring(response:0.72, dampingFraction:0.88), value:scrollIndex)
                        .animation(.spring(response:0.65, dampingFraction:0.88), value:manualBrowsing)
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
                                try? await Task.sleep(for:.seconds(3.2))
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
                    .onChange(of:track.key) { _, _ in
                        lineMidY=[:]; manualBrowsing=false; resumeTask?.cancel()
                    }
                }
            }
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
