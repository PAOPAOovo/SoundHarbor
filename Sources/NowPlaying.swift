import SwiftUI

struct NowPlayingView:View {
    @EnvironmentObject var lib:Library
    let track:Track
    @State private var moving=false
    @State private var pos=0.0
    @State private var hoveredLine:Int?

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
        let t=lib.time + 0.18
        var idx = -1
        for (i,line) in lib.lyrics.enumerated() {
            if line.time <= t {idx=i} else {break}
        }
        return idx
    }

    var body:some View {
        ZStack {
            backdrop
            VStack(spacing:0) {
                topBar
                GeometryReader { geo in
                    let compact = geo.size.width < 1040
                    HStack(spacing: compact ? 32 : 56) {
                        leftColumn(size: compact ? 270 : 320)
                            .frame(width: compact ? 330 : 390)
                        rightLyricsColumn
                            .frame(maxWidth:.infinity,maxHeight:.infinity)
                    }
                    .padding(.horizontal, compact ? 36 : 56)
                    .padding(.bottom, 34)
                }
            }
        }
        .ignoresSafeArea()
        .preferredColorScheme(.dark)
    }

    private var backdrop:some View {
        ZStack {
            Color(red:0.06,green:0.06,blue:0.07)
            if let url=hiResCover {
                // Full-bleed soft atmospheric cover backdrop
                AsyncImage(url:url){ phase in
                    if let img=phase.image {
                        ZStack {
                            img.resizable().scaledToFill()
                                .scaleEffect(1.18)
                                .blur(radius:64)
                                .saturation(1.35)
                                .opacity(0.72)
                            // Left-anchored artistic cover wash fading smoothly into dark right side
                            img.resizable().scaledToFill()
                                .scaleEffect(1.06)
                                .blur(radius:14)
                                .opacity(0.42)
                                .mask(
                                    LinearGradient(
                                        stops:[
                                            .init(color:.white,location:0),
                                            .init(color:.white.opacity(0.65),location:0.38),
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
                    .init(color:Color.black.opacity(0.28),location:0),
                    .init(color:Color.black.opacity(0.56),location:0.45),
                    .init(color:Color.black.opacity(0.76),location:1)
                ],
                startPoint:.leading,endPoint:.trailing
            )
            RadialGradient(
                colors:[Color.clear,Color.black.opacity(0.48)],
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
        .padding(.bottom,14)
    }

    private func leftColumn(size:CGFloat) -> some View {
        let liked=lib.likes.contains{$0.key==track.key}
        return VStack(spacing:24) {
            Spacer(minLength:0)
            Cover(url:hiResCover?.absoluteString ?? track.cover,radius:20)
                .frame(width:size,height:size)
                .overlay(RoundedRectangle(cornerRadius:20,style:.continuous).stroke(Color.white.opacity(0.16),lineWidth:1))
                .shadow(color:.black.opacity(0.48),radius:28,y:14)
                .scaleEffect(lib.playing ? 1.0 : 0.94)
                .animation(.spring(response:0.42,dampingFraction:0.8),value:lib.playing)

            VStack(spacing:14) {
                // Progress slider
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

                // Transport controls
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

                // Secondary controls: Like, AutoMix, Volume
                HStack(spacing:14) {
                    glassButton(liked ? "heart.fill":"heart",liked ? "取消喜欢":"喜欢",active:liked,size:15){lib.toggleLike(track)}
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
                            .frame(width:96)
                    }
                }
                .padding(.top,2)
            }
            .frame(maxWidth:size)
            Spacer(minLength:0)
        }
    }

    private var rightLyricsColumn:some View {
        VStack(spacing:20) {
            VStack(spacing:6) {
                Text(track.title)
                    .font(.system(size:24,weight:.bold))
                    .foregroundStyle(.white)
                    .lineLimit(2)
                    .multilineTextAlignment(.center)
                Text([track.artist,track.album ?? ""].filter{!$0.isEmpty}.joined(separator:" · "))
                    .font(.system(size:13.5,weight:.medium))
                    .foregroundStyle(.white.opacity(0.62))
                    .lineLimit(1)
            }
            .padding(.top,6)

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
                ScrollViewReader { proxy in
                    ScrollView(showsIndicators:false) {
                        LazyVStack(spacing:22) {
                            Spacer().frame(height:90)
                            ForEach(Array(lib.lyrics.enumerated()),id:\.offset) { idx, line in
                                let isActive = idx == activeIndex
                                let dist = activeIndex >= 0 ? abs(idx - activeIndex) : 1
                                let opacity:Double = isActive ? 1.0 : (hoveredLine == idx ? 0.78 : (dist <= 2 ? 0.42 : 0.24))
                                Button{
                                    if line.time > 0 {lib.seek(line.time)}
                                }label:{
                                    VStack(spacing:6) {
                                        Text(line.text)
                                            .font(.system(size:isActive ? 25 : 20, weight:isActive ? .bold : .semibold))
                                            .foregroundStyle(.white.opacity(opacity))
                                            .multilineTextAlignment(.center)
                                            .shadow(color:isActive ? .white.opacity(0.22) : .clear, radius:12)
                                        if let trans=line.translation, !trans.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty {
                                            Text(trans)
                                                .font(.system(size:isActive ? 14.5 : 13, weight:.medium))
                                                .foregroundStyle(.white.opacity(isActive ? 0.75 : opacity * 0.85))
                                                .multilineTextAlignment(.center)
                                        }
                                    }
                                    .frame(maxWidth:.infinity)
                                    .padding(.vertical,4)
                                    .padding(.horizontal,16)
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)
                                .scaleEffect(isActive ? 1.03 : 1.0)
                                .animation(.easeOut(duration:0.25),value:isActive)
                                .onHover{hoveredLine = $0 ? idx : (hoveredLine == idx ? nil : hoveredLine)}
                                .id(idx)
                            }
                            Spacer().frame(height:140)
                        }
                    }
                    .mask(
                        LinearGradient(
                            stops:[
                                .init(color:.clear,location:0),
                                .init(color:.white,location:0.14),
                                .init(color:.white,location:0.84),
                                .init(color:.clear,location:1)
                            ],
                            startPoint:.top,endPoint:.bottom
                        )
                    )
                    .onChange(of:activeIndex) { _, newIdx in
                        guard newIdx >= 0 else{return}
                        withAnimation(.easeInOut(duration:0.42)) {
                            proxy.scrollTo(newIdx, anchor:.center)
                        }
                    }
                    .onAppear {
                        if activeIndex >= 0 {
                            proxy.scrollTo(activeIndex, anchor:.center)
                        }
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
