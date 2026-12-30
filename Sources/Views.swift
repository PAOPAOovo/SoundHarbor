import SwiftUI

struct Side:View{
    @EnvironmentObject var lib:Library
    @State private var hoveredNav:String?
    func item(_ text:String,_ symbol:String,_ p:Page)->some View{
        let active=lib.page==p && lib.filter==nil
        let isHovered=hoveredNav==text
        return Button{lib.go(p)}label:{
            HStack(spacing:10){
                Image(systemName:symbol)
                    .symbolVariant(active ? .fill : .none)
                    .font(.system(size:14,weight:active ? .semibold:.medium))
                    .frame(width:20)
                    .foregroundStyle(active ? accentInk : primaryInk.opacity(0.74))
                Text(text)
                    .font(.system(size:13.5,weight:active ? .semibold:.medium))
                    .foregroundStyle(active ? primaryInk : primaryInk.opacity(0.84))
                Spacer()
                if p == .likes && !lib.likes.isEmpty{
                    Text("\(lib.likes.count)")
                        .font(.system(size:11,weight:.medium).monospacedDigit())
                        .foregroundStyle(active ? accentInk : secondaryInk)
                        .padding(.horizontal,6).padding(.vertical,2)
                        .background(active ? accentInk.opacity(0.12) : Color.primary.opacity(0.05),in:Capsule())
                }
            }
            .padding(.horizontal,11).frame(height:34)
            .background(active ? cardBG : (isHovered ? Color.primary.opacity(0.045):.clear),in:RoundedRectangle(cornerRadius:9,style:.continuous))
            .overlay(RoundedRectangle(cornerRadius:9,style:.continuous).stroke(active ? subtleBorder:Color.clear,lineWidth:0.8))
            .shadow(color:active ? .black.opacity(0.04):.clear,radius:3,y:1)
            .contentShape(Rectangle())
        }.buttonStyle(.plain)
            .onHover{hoveredNav=$0 ? text : (hoveredNav==text ? nil:hoveredNav)}
            .animation(.easeOut(duration:0.12),value:active)
    }
    func caption(_ text:String)->some View{
        Text(text)
            .foregroundStyle(secondaryInk)
            .font(.system(size:11,weight:.semibold))
            .tracking(0.5)
            .padding(.leading,12).padding(.top,18).padding(.bottom,5)
    }
    var body:some View{
        VStack(alignment:.leading,spacing:0){
            HStack(spacing:10){
                Vinyl(size:32)
                VStack(alignment:.leading,spacing:1){
                    Text("声屿").font(.system(size:18,weight:.bold)).foregroundStyle(primaryInk)
                    Text("SoundHarbor").font(.system(size:10,weight:.medium)).foregroundStyle(secondaryInk)
                }
            }.padding(.leading,10).padding(.top,32).padding(.bottom,16)
            ScrollView(.vertical,showsIndicators:false){
                VStack(alignment:.leading,spacing:3){
                    item("发现音乐","sparkles",.home)
                    item("每日推荐","calendar",.daily)
                    item("心情漫游","wand.and.stars",.mood)
                    caption("我的音乐")
                    item("我喜欢的","heart",.likes)
                    item("最近播放","clock",.recent)
                    item("我的歌单","rectangle.stack",.mine)
                    item("播放队列","list.bullet",.queue)
                    caption("已连平台")
                    if lib.sources.isEmpty {
                        Button{lib.go(.accounts)}label:{
                            HStack(spacing:8){
                                Image(systemName:"plus.circle.fill").font(.system(size:13)).foregroundStyle(accentInk)
                                Text("去添加音乐平台").font(.system(size:12.5,weight:.medium)).foregroundStyle(secondaryInk)
                                Spacer()
                            }
                            .padding(.horizontal,11).frame(height:34)
                            .background(Color.primary.opacity(0.04),in:RoundedRectangle(cornerRadius:9,style:.continuous))
                            .contentShape(Rectangle())
                        }.buttonStyle(.plain)
                    }else{
                        ForEach(lib.sources){s in
                            let active=(lib.filter==s && lib.page == .home) || (s == .apple && lib.page == .appleWeb)
                            let key="svc_"+s.rawValue
                            let isHovered=hoveredNav==key
                            Button{if s == .apple && !AppleCatalog.enabled{lib.openApple()}else{lib.go(.home,s)}}label:{
                                HStack(spacing:10){
                                    ZStack{
                                        RoundedRectangle(cornerRadius:6,style:.continuous)
                                            .fill(active ? s.tint : s.tint.opacity(0.14))
                                            .frame(width:22,height:22)
                                        Image(systemName:s.symbol)
                                            .font(.system(size:11,weight:.semibold))
                                            .foregroundStyle(active ? Color.white : s.tint)
                                    }
                                    Text(s.short)
                                        .font(.system(size:13,weight:active ? .semibold:.medium))
                                        .foregroundStyle(active ? primaryInk : primaryInk.opacity(0.84))
                                        .lineLimit(1).minimumScaleFactor(0.88).layoutPriority(1)
                                    Spacer()
                                    if lib.accounts[s] != nil {
                                        Circle().fill(Color.green).frame(width:7,height:7)
                                            .overlay(Circle().stroke(Color.green.opacity(0.3),lineWidth:3))
                                    }else if s == .apple && !AppleCatalog.enabled{
                                        Text("网页").font(.system(size:10,weight:.medium)).foregroundStyle(secondaryInk)
                                            .padding(.horizontal,5).padding(.vertical,2)
                                            .background(Color.primary.opacity(0.05),in:Capsule())
                                    }else if s == .kuwo{
                                        Text("已启用").font(.system(size:10,weight:.medium)).foregroundStyle(secondaryInk)
                                            .padding(.horizontal,5).padding(.vertical,2)
                                            .background(Color.primary.opacity(0.05),in:Capsule())
                                    }
                                }
                                .padding(.horizontal,9).frame(height:34)
                                .background(active ? cardBG : (isHovered ? Color.primary.opacity(0.045):.clear),in:RoundedRectangle(cornerRadius:9,style:.continuous))
                                .overlay(RoundedRectangle(cornerRadius:9,style:.continuous).stroke(active ? subtleBorder:Color.clear,lineWidth:0.8))
                                .shadow(color:active ? .black.opacity(0.04):.clear,radius:3,y:1)
                                .contentShape(Rectangle())
                            }.buttonStyle(.plain)
                                .onHover{hoveredNav=$0 ? key : (hoveredNav==key ? nil:hoveredNav)}
                                .animation(.easeOut(duration:0.12),value:active)
                        }
                    }
                }.padding(.bottom,8)
            }
            Rectangle().fill(hairline).frame(height:1).padding(.vertical,8)
            HStack(spacing:6){
                item("平台账号","person.crop.circle",.accounts)
                IconButton("gearshape","设置"){lib.showSettings=true}
            }
        }.padding(.horizontal,12).padding(.bottom,12).frame(width:214).frame(maxHeight:.infinity)
            .background(sidebarBG)
    }
}

struct Header:View {
    @EnvironmentObject var lib:Library
    @FocusState var typing:Bool
    var body:some View{
        HStack(spacing:12){
            IconButton("chevron.left","后退"){lib.back()}.disabled(lib.previous.isEmpty).keyboardShortcut("[",modifiers:.command)
            HStack(spacing:8){
                Image(systemName:"magnifyingglass").font(.system(size:13,weight:.medium)).foregroundStyle(typing ? accentInk:secondaryInk)
                TextField((lib.page == .home || lib.page.op=="search") ? (lib.filter.map{"搜索"+$0.name+"…"} ?? "搜索歌曲、歌手或歌单…"):"搜索歌曲、歌手或歌单…",text:$lib.query)
                    .textFieldStyle(.plain)
                    .font(.system(size:13.5))
                    .focused($typing)
                    .onSubmit{lib.search();typing=false}
                if !lib.query.isEmpty{
                    IconButton("xmark.circle.fill","清空",size:13){lib.query="";typing=true}
                }else{
                    Text("⌘F")
                        .font(.system(size:10.5,weight:.medium).monospaced())
                        .foregroundStyle(secondaryInk)
                        .padding(.horizontal,6).padding(.vertical,2)
                        .background(Color.primary.opacity(0.055),in:RoundedRectangle(cornerRadius:5,style:.continuous))
                }
            }
            .padding(.horizontal,13).frame(maxWidth:390).frame(height:36)
            .background(cardBG,in:Capsule())
            .overlay(Capsule().stroke(typing ? accentInk.opacity(0.55):hairline,lineWidth:typing ? 1.2:1))
            .shadow(color:.black.opacity(typing ? 0.06:0.025),radius:typing ? 6:3,y:1)
            .animation(.easeOut(duration:0.15),value:typing)
            Button(""){typing=true}.keyboardShortcut("f",modifiers:.command).frame(width:0,height:0).opacity(0)
            Spacer()
            if !lib.loaders.isEmpty{ProgressView().controlSize(.small).padding(.trailing,2)}
            if let upd=lib.availableUpdate {
                Button{lib.showUpdateSheet=true}label:{
                    HStack(spacing:5){
                        Image(systemName:"sparkles").font(.system(size:11,weight:.semibold))
                        Text("新版本 v\(upd.version)").font(.system(size:12,weight:.semibold))
                    }
                    .foregroundStyle(.white)
                    .padding(.horizontal,11).frame(height:30)
                    .background(LinearGradient(colors:[accentInk,recordLabel],startPoint:.leading,endPoint:.trailing),in:Capsule())
                    .shadow(color:accentInk.opacity(0.28),radius:5,y:2)
                }.buttonStyle(.plain).help("查看新版本更新内容并下载")
            }
            if lib.page.op != nil {
                IconButton("arrow.clockwise","刷新"){lib.refresh(force:true)}.keyboardShortcut("r",modifiers:.command)
            }
            if lib.page != .accounts{
                Button{lib.go(.accounts)}label:{
                    HStack(spacing:7){
                        if !lib.connected.isEmpty{
                            Circle().fill(Color.green).frame(width:7,height:7)
                            Text("已连 \(lib.connected.count) 平台").font(.system(size:12.5,weight:.medium))
                        }else{
                            Image(systemName:"person.crop.circle").font(.system(size:15))
                            Text("登录账号").font(.system(size:12.5,weight:.medium))
                        }
                    }
                    .foregroundStyle(primaryInk)
                    .padding(.horizontal,12).frame(height:32)
                    .background(cardBG,in:Capsule())
                    .overlay(Capsule().stroke(hairline,lineWidth:1))
                    .shadow(color:.black.opacity(0.03),radius:2,y:1)
                    .contentShape(Capsule())
                }.buttonStyle(.plain)
            }else{
                IconButton("gearshape","设置"){lib.showSettings=true}
            }
        }.padding(.horizontal,28).padding(.top,6).frame(height:62)
    }
}

struct PageHeading:View{
    @EnvironmentObject var lib:Library
    var body:some View{
        HStack(alignment:.lastTextBaseline,spacing:14){
            VStack(alignment:.leading,spacing:4){
                if lib.filter==nil{
                    Text(Date.now.formatted(.dateTime.locale(Locale(identifier:"zh_CN")).month().day().weekday()))
                        .foregroundStyle(accentInk)
                        .font(.system(size:12,weight:.semibold))
                }
                Text(lib.filter?.name ?? "发现音乐")
                    .font(.system(size:28,weight:.bold))
                    .foregroundStyle(primaryInk)
            }
            Spacer()
            if lib.filter == .bilibili {
                Picker("B站模式",selection:$lib.biliVideoMode){
                    Label("音频听歌",systemImage:"headphones").tag(false)
                    Label("视频 MV",systemImage:"play.tv").tag(true)
                }
                .labelsHidden()
                .pickerStyle(.segmented)
                .frame(width:210)
            }
            if lib.filter == .apple && !AppleCatalog.enabled {
                Button{lib.openApple()}label:{Label("打开官方播放器",systemImage:"globe")}.buttonStyle(ActionStyle(strong:true))
            }else if let s=lib.filter,lib.accounts[s]==nil{
                Button{lib.login(s)}label:{Label("扫码登录",systemImage:"qrcode")}.buttonStyle(ActionStyle(strong:true))
            }
        }
    }
}

struct SongRow:View, Equatable{
    let t:Track
    let active:Bool
    let playing:Bool
    let liked:Bool
    let localPlaylistID:String?
    let isQueue:Bool
    let lib:Library
    @State private var hover=false

    static func ==(lhs:Self,rhs:Self)->Bool {
        lhs.t.key == rhs.t.key
        && lhs.active == rhs.active
        && lhs.playing == rhs.playing
        && lhs.liked == rhs.liked
        && lhs.localPlaylistID == rhs.localPlaylistID
        && lhs.isQueue == rhs.isQueue
    }

    var browse:Bool{t.source == .apple && !AppleCatalog.enabled}
    var helpText:String {browse ? "在声屿中用 Apple 官方网页查找 · "+(t.region ?? "曲库"):"播放 "+t.title+" · "+t.source.name}
    var trackButton:some View {
        Button{lib.play(t,lib.tracks)}label:{
            HStack(spacing:13){
                Cover(url:t.cover,radius:8,pixelSize:120).equatable().frame(width:44,height:44)
                    .overlay{
                        if active || hover{
                            RoundedRectangle(cornerRadius:8,style:.continuous).fill(.black.opacity(0.45))
                            Image(systemName:active && playing ? "waveform" : (browse ? "globe":"play.fill"))
                                .font(.system(size:14,weight:.semibold))
                                .foregroundStyle(.white)
                        }
                    }
                VStack(alignment:.leading,spacing:3){
                    HStack(spacing:6){
                        Text(t.title)
                            .font(.system(size:14,weight:active ? .semibold:.medium))
                            .foregroundStyle(active ? accentInk:primaryInk)
                            .lineLimit(1)
                        if t.vip==true{
                            Text("VIP")
                                .font(.system(size:9,weight:.bold))
                                .foregroundStyle(.orange)
                                .padding(.horizontal,5).padding(.vertical,1.5)
                                .background(Color.orange.opacity(0.14),in:Capsule())
                                .fixedSize()
                        }
                    }
                    Text(t.artist).font(.system(size:12)).foregroundStyle(secondaryInk).lineLimit(1)
                }.frame(maxWidth:.infinity,alignment:.leading)
                Text(t.album ?? "")
                    .frame(maxWidth:.infinity,alignment:.leading)
                    .foregroundStyle(secondaryInk)
                    .lineLimit(1)
                    .font(.system(size:12))
                SourcePill(s:t.source).frame(width:106,alignment:.leading)
                Text(t.duration.map{clock($0)} ?? "—")
                    .font(.system(size:12).monospacedDigit())
                    .foregroundStyle(secondaryInk)
                    .frame(width:44,alignment:.trailing)
            }.contentShape(Rectangle())
        }.buttonStyle(.plain).help(helpText)
    }
    var body:some View{
        HStack(spacing:8){
            trackButton
            HStack(spacing:2){
                IconButton(liked ? "heart.fill":"heart",liked ? "取消喜欢":"喜欢",liked,size:13.5){lib.toggleLike(t)}
                    .opacity(liked || hover || active ? 1 : 0.35)
                if !browse{
                    IconButton("folder.badge.plus","添加到歌单",size:13.5){lib.pendingAddTrack=t}
                        .opacity(hover || active ? 1 : 0.35)
                    IconButton("text.badge.plus","加入队列",size:13.5){lib.add(t)}
                        .opacity(hover || active ? 1 : 0.35)
                }else{
                    Color.clear.frame(width:32,height:32)
                    IconButton("globe","用 Apple 官方网页查找",size:13.5){lib.openApple(AppleWeb.target(t))}
                        .opacity(hover || active ? 1 : 0.45)
                }
            }.frame(width:100,alignment:.trailing)
        }
        .padding(.horizontal,12).frame(height:60)
        .background(
            active ? accentSoft.opacity(0.75) : (hover ? cardBG : Color.clear),
            in:RoundedRectangle(cornerRadius:11,style:.continuous)
        )
        .overlay(
            RoundedRectangle(cornerRadius:11,style:.continuous)
                .stroke(active ? accentInk.opacity(0.22) : (hover ? subtleBorder : Color.clear),lineWidth:0.8)
        )
        .onHover{hover=$0}
        .contextMenu{
            if browse{Button("打开 Apple 官方播放器"){lib.openApple(AppleWeb.target(t))}}
            if t.source == .bilibili {
                Button("以视频 / MV 模式观看"){lib.openBiliVideo(t)}
                Button("仅播放音频（听歌模式）"){lib.playAudioOnly(t,lib.tracks)}
                let baseBvid = t.id.components(separatedBy:":").first ?? t.id
                Button("展开 B 站分 P / 合集列表"){
                    lib.go(.list(Mix(id:"bvid:\(baseBvid)",source:.bilibili,name:t.title,cover:t.cover)))
                }
            }
            Button("搜索其他版本"){lib.go(.search(t.title+" "+t.artist))}
            Button("搜索 "+t.artist){lib.go(.search(t.artist))}
            Button(liked ? "取消喜欢":"加入喜欢"){lib.toggleLike(t)}
            if !browse{
                Button("添加到歌单…"){lib.pendingAddTrack=t}
                Button("加入播放队列"){lib.add(t)}
            }
            if let lid = localPlaylistID {
                Button("从此歌单移除"){lib.removeTrack(t,fromCustomList:lid)}
            }
            if isQueue{Button("从队列移除"){lib.queue.removeAll{$0.key==t.key}}}
        }
    }
}

struct ArtistCard:View {
    let artist:Artist
    @EnvironmentObject var lib:Library
    @State private var hover=false
    var body:some View {
        Button{lib.go(.artist(artist))}label:{
            HStack(spacing:14){
                Cover(url:artist.avatar,radius:30)
                    .frame(width:58,height:58)
                    .clipShape(Circle())
                    .overlay(Circle().stroke(subtleBorder,lineWidth:1))
                    .shadow(color:.black.opacity(0.10),radius:5,y:2)
                VStack(alignment:.leading,spacing:5){
                    HStack(spacing:6){
                        Text(artist.name).font(.system(size:15,weight:.semibold)).foregroundStyle(primaryInk).lineLimit(1)
                        SourcePill(s:artist.source)
                    }
                    let info=[artist.songCount.map{"\($0) 首歌曲"},artist.albumCount.map{"\($0) 张专辑"}].compactMap{$0}.joined(separator:" · ")
                    Text(info.isEmpty ? "查看全部热门歌曲" : info)
                        .font(.system(size:12))
                        .foregroundStyle(secondaryInk)
                        .lineLimit(1)
                }
                Spacer(minLength:4)
                Image(systemName:"chevron.right")
                    .font(.system(size:12,weight:.semibold))
                    .foregroundStyle(secondaryInk.opacity(hover ? 1:0.5))
            }
            .padding(.horizontal,16).padding(.vertical,12)
            .frame(minWidth:260,maxWidth:310)
            .background(hover ? cardHoverBG : cardBG, in:RoundedRectangle(cornerRadius:14,style:.continuous))
            .overlay(RoundedRectangle(cornerRadius:14,style:.continuous).stroke(hover ? accentInk.opacity(0.28) : subtleBorder, lineWidth:1))
            .shadow(color:.black.opacity(hover ? 0.06:0.03),radius:hover ? 8:4,y:2)
            .contentShape(RoundedRectangle(cornerRadius:14,style:.continuous))
        }
        .buttonStyle(.plain)
        .onHover{hover=$0}
        .animation(.easeOut(duration:0.14),value:hover)
    }
}

struct MixCompactRow:View {
    let mix:Mix
    @EnvironmentObject var lib:Library
    @State private var hover=false
    var body:some View {
        Button{lib.go(.list(mix))}label:{
            HStack(spacing:11){
                Cover(url:mix.cover,radius:9).frame(width:50,height:50)
                    .shadow(color:.black.opacity(0.08),radius:4,y:2)
                VStack(alignment:.leading,spacing:4){
                    Text(mix.name)
                        .font(.system(size:13,weight:.semibold))
                        .foregroundStyle(primaryInk)
                        .lineLimit(2)
                        .multilineTextAlignment(.leading)
                    HStack(spacing:5){
                        Circle().fill(mix.source.tint).frame(width:6,height:6)
                        Text(mix.source.short).font(.system(size:11)).foregroundStyle(secondaryInk)
                    }
                }
                Spacer(minLength:0)
            }
            .padding(8)
            .background(hover ? cardBG : Color.clear, in:RoundedRectangle(cornerRadius:12,style:.continuous))
            .overlay(RoundedRectangle(cornerRadius:12,style:.continuous).stroke(hover ? subtleBorder : Color.clear, lineWidth:0.8))
            .shadow(color:hover ? .black.opacity(0.035) : .clear, radius:4, y:1)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .onHover{hover=$0}
        .animation(.easeOut(duration:0.12),value:hover)
        .help(mix.name)
        .contextMenu{
            let saved=lib.isMixSaved(mix)
            Button(saved ? "取消收藏歌单":"收藏到我的歌单"){lib.toggleSaveMix(mix)}
        }
    }
}

struct MixCard:View{
    let mix:Mix
    @EnvironmentObject var lib:Library
    @State private var hover=false
    var body:some View{
        Button{lib.go(.list(mix))}label:{
            VStack(alignment:.leading,spacing:10){
                ZStack(alignment:.bottomTrailing){
                    Cover(url:mix.cover,radius:12)
                        .shadow(color:.black.opacity(hover ? 0.18:0.10),radius:hover ? 12:6,y:hover ? 6:3)
                        .scaleEffect(hover ? 1.02:1)
                    if hover{
                        Circle()
                            .fill(accentInk)
                            .frame(width:34,height:34)
                            .overlay{Image(systemName:"play.fill").font(.system(size:13,weight:.bold)).foregroundStyle(.white).offset(x:1)}
                            .shadow(color:accentInk.opacity(0.45),radius:6,y:3)
                            .padding(10)
                            .transition(.scale(scale:0.8).combined(with:.opacity))
                    }
                }
                VStack(alignment:.leading,spacing:4){
                    Text(mix.name)
                        .font(.system(size:13.5,weight:.semibold))
                        .foregroundStyle(primaryInk)
                        .lineLimit(2)
                        .multilineTextAlignment(.leading)
                        .frame(minHeight:18,alignment:.topLeading)
                    HStack(spacing:5){
                        if mix.id.hasPrefix("local:"){
                            Circle().fill(accentInk).frame(width:6,height:6)
                            Text("自建歌单").font(.system(size:11.5)).foregroundStyle(secondaryInk)
                        }else{
                            Circle().fill(mix.source.tint).frame(width:6,height:6)
                            Text(mix.source.short).font(.system(size:11.5)).foregroundStyle(secondaryInk)
                        }
                    }
                }
            }
            .padding(8)
            .background(hover ? cardBG : Color.clear,in:RoundedRectangle(cornerRadius:15,style:.continuous))
            .overlay(RoundedRectangle(cornerRadius:15,style:.continuous).stroke(hover ? subtleBorder:Color.clear,lineWidth:0.8))
        }.buttonStyle(.plain)
            .onHover{hover=$0}
            .animation(.easeOut(duration:0.16),value:hover)
            .help(mix.name)
            .contextMenu{
                if mix.id.hasPrefix("local:"){
                    Button("删除此自建歌单"){lib.deleteCustomList(String(mix.id.dropFirst(6)))}
                }else{
                    let saved=lib.isMixSaved(mix)
                    Button(saved ? "取消收藏歌单":"收藏到我的歌单"){lib.toggleSaveMix(mix)}
                }
            }
    }
}

struct Feed:View {
    @EnvironmentObject var lib:Library
    @State private var mixStart=0
    @State private var artistIdx=0
    @State private var localFilter=""
    var home:Bool{lib.page == .home}
    var canLocalFilter:Bool{
        switch lib.page {
        case .list,.artist,.mine,.likes,.recent:return true
        default:return false
        }
    }
    var locked:Bool{
        lib.sources.isEmpty ||
        (lib.page == .daily && !lib.sources.contains(where:{$0.hasDaily})) ||
        (lib.page == .mine && !lib.sources.contains(where:{$0.hasMine}))
    }
    var body:some View {
        let q=localFilter.trimmingCharacters(in:.whitespacesAndNewlines).lowercased()
        let rawTracks=lib.tracks
        let platformMixes=lib.mixes
        let customMixes = (lib.page == .mine && lib.filter == nil) ? lib.customLists.map(\.asMix) : []
        let savedFiltered = lib.page == .mine ? lib.savedMixes.filter{lib.filter == nil || $0.source == lib.filter} : []
        let rawMixes = lib.page == .mine ? unique(customMixes + savedFiltered + platformMixes, \.key) : platformMixes
        let tracks = (!q.isEmpty && canLocalFilter && lib.page != .mine) ? rawTracks.filter{
            $0.title.lowercased().contains(q) || $0.artist.lowercased().contains(q) || ($0.album?.lowercased().contains(q) ?? false)
        } : rawTracks
        let mixes = (!q.isEmpty && lib.page == .mine) ? rawMixes.filter{
            $0.name.lowercased().contains(q) || $0.source.name.lowercased().contains(q)
        } : rawMixes
        LazyVStack(alignment:.leading,spacing:0){
            if lib.page == .mood {MoodRadioPage()}
            else if lib.huaweiHome{HuaweiHub().padding(.bottom,22)}
            else if home{PageHeading().padding(.bottom,22)}
            else if lib.page != .accounts{
                HStack(spacing:16){
                    if case .artist(let a)=lib.page {
                        Cover(url:a.avatar,radius:36).frame(width:72,height:72).clipShape(Circle())
                            .overlay(Circle().stroke(subtleBorder,lineWidth:1))
                            .shadow(color:.black.opacity(0.10),radius:8,y:3)
                        VStack(alignment:.leading,spacing:5){
                            HStack(spacing:8){
                                Text(a.name).font(.system(size:28,weight:.bold)).foregroundStyle(primaryInk).lineLimit(1)
                                SourcePill(s:a.source)
                            }
                            let stats=[a.songCount.map{"\($0) 首歌曲"},a.albumCount.map{"\($0) 张专辑"}].compactMap{$0}.joined(separator:" · ")
                            Text(stats.isEmpty ? "艺人热门歌曲" : stats).font(.system(size:12.5)).foregroundStyle(secondaryInk)
                        }
                    }else{
                        Text(lib.page.title).font(.system(size:26,weight:.bold)).foregroundStyle(primaryInk).lineLimit(2)
                    }
                    if case .list(let currentMix)=lib.page {
                        if currentMix.id.hasPrefix("local:") {
                            Button("删除歌单"){
                                lib.deleteCustomList(String(currentMix.id.dropFirst(6)))
                                lib.go(.mine)
                            }.buttonStyle(ActionStyle())
                        }else{
                            let saved=lib.isMixSaved(currentMix)
                            Button{lib.toggleSaveMix(currentMix)}label:{
                                Label(saved ? "已收藏":"收藏歌单",systemImage:saved ? "bookmark.fill":"bookmark")
                            }.buttonStyle(ActionStyle(strong:saved))
                        }
                    }
                    Spacer()
                    if canLocalFilter && (!rawTracks.isEmpty || !rawMixes.isEmpty){
                        HStack(spacing:7){
                            Image(systemName:"line.3.horizontal.decrease.circle").font(.system(size:12.5)).foregroundStyle(secondaryInk)
                            TextField(lib.page == .mine ? "筛选歌单…":"在列表内搜索歌曲…",text:$localFilter)
                                .textFieldStyle(.plain)
                                .font(.system(size:12.5))
                                .frame(width:168)
                            if !localFilter.isEmpty{
                                Button{localFilter=""}label:{Image(systemName:"xmark.circle.fill").font(.system(size:12)).foregroundStyle(secondaryInk)}.buttonStyle(.plain)
                            }
                        }
                        .padding(.horizontal,11).frame(height:30)
                        .background(cardBG,in:Capsule())
                        .overlay(Capsule().stroke(hairline,lineWidth:1))
                    }
                }.padding(.bottom,16)
            }
            if lib.page == .mood { EmptyView() }
            else if lib.needsPlugin{if !lib.huaweiHome{HuaweiHub()}}
            else if lib.page == .accounts{AccountPage()}
            else{
                if lib.page.op=="search" || lib.page == .likes || lib.page == .recent || lib.page == .daily || lib.page == .mine {
                    filters.padding(.bottom,18)
                }
                if !lib.errors.isEmpty{
                    VStack(spacing:8){
                        ForEach(lib.sources){s in
                            if let err=lib.errors[s]{
                                HStack(spacing:10){
                                    Image(systemName:"exclamationmark.triangle.fill").font(.system(size:13)).foregroundStyle(.orange)
                                    Text(s.name+" · "+err).font(.system(size:12.5)).foregroundStyle(primaryInk.opacity(0.85))
                                    Spacer()
                                    Button("重试"){lib.refresh(force:true)}.buttonStyle(ActionStyle())
                                }
                                .padding(.horizontal,14).padding(.vertical,10)
                                .background(cardBG,in:RoundedRectangle(cornerRadius:10,style:.continuous))
                                .overlay(RoundedRectangle(cornerRadius:10,style:.continuous).stroke(Color.orange.opacity(0.25),lineWidth:1))
                            }
                        }
                    }.padding(.bottom,18)
                }
                if lib.page.op == "search" {
                    HStack(alignment:.top, spacing:26) {
                        VStack(alignment:.leading, spacing:0) {
                            if !lib.matchedArtists.isEmpty {
                                let shownArtists=Array(lib.matchedArtists.prefix(6))
                                ScrollViewReader { aProxy in
                                    VStack(alignment:.leading,spacing:10){
                                        HStack{
                                            Text("相关艺人").font(.system(size:19,weight:.bold)).foregroundStyle(primaryInk)
                                            Spacer()
                                            if shownArtists.count > 2 {
                                                HStack(spacing:4){
                                                    IconButton("chevron.left","向左翻页",size:12){
                                                        artistIdx=max(0,artistIdx-1)
                                                        withAnimation(.easeInOut(duration:0.25)){aProxy.scrollTo(artistIdx,anchor:.leading)}
                                                    }.disabled(artistIdx<=0)
                                                    IconButton("chevron.right","向右翻页",size:12){
                                                        artistIdx=min(shownArtists.count-1,artistIdx+1)
                                                        withAnimation(.easeInOut(duration:0.25)){aProxy.scrollTo(artistIdx,anchor:.leading)}
                                                    }.disabled(artistIdx>=shownArtists.count-1)
                                                }
                                            }
                                        }
                                        ScrollView(.horizontal,showsIndicators:true){
                                            HStack(spacing:12){
                                                ForEach(Array(shownArtists.enumerated()),id:\.offset){idx, a in
                                                    ArtistCard(artist:a).id(idx)
                                                }
                                            }.padding(.bottom,6)
                                        }
                                    }.padding(.bottom,20)
                                }
                            }
                            if !tracks.isEmpty {
                                HStack(spacing:10){
                                    Text("单曲").font(.system(size:19,weight:.bold)).foregroundStyle(primaryInk)
                                    Text("\(tracks.count) 首")
                                        .font(.system(size:12,weight:.medium))
                                        .foregroundStyle(secondaryInk)
                                        .padding(.horizontal,8).padding(.vertical,3)
                                        .background(Color.primary.opacity(0.055),in:Capsule())
                                    Spacer()
                                    if !lib.usableTracks.isEmpty {
                                        Button{lib.playAll()}label:{
                                            Label(lib.usableTracks.count == tracks.count ? "播放全部":"播放已登录平台",systemImage:"play.fill")
                                        }.buttonStyle(ActionStyle(strong:true))
                                    }
                                }.padding(.bottom,10)
                                if lib.filter == .apple && !AppleCatalog.enabled {
                                    Text("香港区公开搜索 · 点击任意歌曲将在内置 Apple 官方网页中查找播放")
                                        .font(.system(size:12.5)).foregroundStyle(secondaryInk).padding(.bottom,10)
                                }
                                Rectangle().fill(hairline).frame(height:1).padding(.bottom,6)
                                let curKey=lib.current?.key
                                let isPlaying=lib.playing
                                let likedSet=lib.likedKeys
                                LazyVStack(spacing:3){
                                    ForEach(tracks,id:\.key){t in
                                        SongRow(t:t,active:t.key==curKey,playing:isPlaying,liked:likedSet.contains(t.key),localPlaylistID:nil,isQueue:false,lib:lib).equatable()
                                    }
                                }
                                if lib.more && lib.loaders.isEmpty {
                                    Button("加载更多"){lib.refresh(append:true)}.buttonStyle(ActionStyle()).frame(maxWidth:.infinity).padding(.top,20)
                                }
                            }
                        }
                        .frame(maxWidth:.infinity, alignment:.leading)

                        if !mixes.isEmpty {
                            VStack(alignment:.leading, spacing:10) {
                                HStack(spacing:8) {
                                    Text("相关歌单").font(.system(size:17,weight:.bold)).foregroundStyle(primaryInk)
                                    Text("\(mixes.count)")
                                        .font(.system(size:11.5,weight:.medium))
                                        .foregroundStyle(secondaryInk)
                                        .padding(.horizontal,7).padding(.vertical,2)
                                        .background(Color.primary.opacity(0.055),in:Capsule())
                                    Spacer()
                                }.padding(.bottom,4)
                                LazyVStack(spacing:4) {
                                    ForEach(mixes, id:\.key) { m in MixCompactRow(mix:m) }
                                }
                            }
                            .frame(width:268, alignment:.topLeading)
                        }
                    }
                } else {
                if !mixes.isEmpty{
                    if home{
                        HStack{
                            Text("推荐歌单").font(.system(size:19,weight:.bold)).foregroundStyle(primaryInk)
                            Spacer()
                            Button{mixStart=(mixStart+5)%mixes.count}label:{
                                Label("换一批",systemImage:"arrow.triangle.2.circlepath")
                                    .font(.system(size:12.5,weight:.medium))
                                    .foregroundStyle(secondaryInk)
                            }.buttonStyle(.plain)
                        }.padding(.bottom,12)
                    }
                    let shown=home ? (0..<min(5,mixes.count)).map{mixes[($0+mixStart)%mixes.count]} : mixes
                    LazyVGrid(columns:[GridItem(.adaptive(minimum:156,maximum:210),spacing:14,alignment:.top)],alignment:.leading,spacing:16){
                        ForEach(shown,id:\.key){m in MixCard(mix:m)}
                    }.padding(.bottom,26)
                }
                if !tracks.isEmpty{
                    HStack(spacing:10){
                        Text(lib.huaweiHome ? "热门歌曲" : (home ? (lib.filter == .apple ? "中国区榜单":"单曲推荐"):"歌曲列表"))
                            .font(.system(size:19,weight:.bold)).foregroundStyle(primaryInk)
                        if !home{
                            Text("\(tracks.count) 首")
                                .font(.system(size:12,weight:.medium))
                                .foregroundStyle(secondaryInk)
                                .padding(.horizontal,8).padding(.vertical,3)
                                .background(Color.primary.opacity(0.055),in:Capsule())
                        }
                        Spacer()
                        if lib.page == .recent{
                            Button("清空记录"){lib.recent=[];lib.save([],"recent")}.buttonStyle(ActionStyle())
                        }
                        if !lib.usableTracks.isEmpty {
                            Button{lib.playAll()}label:{
                                Label(lib.usableTracks.count == tracks.count ? "播放全部":"播放已登录平台",systemImage:"play.fill")
                            }.buttonStyle(ActionStyle(strong:true))
                        }
                    }.padding(.bottom,10)
                    if lib.filter == .bilibili && (home || lib.biliVideoMode) {
                        LazyVGrid(columns:[GridItem(.adaptive(minimum:228,maximum:290),spacing:16,alignment:.top)],alignment:.leading,spacing:18){
                            ForEach(tracks,id:\.key){t in BiliVideoCard(track:t)}
                        }
                    }else{
                        HStack(spacing:13){
                            Text("歌曲 / 歌手").frame(maxWidth:.infinity,alignment:.leading).padding(.leading,57)
                            Text("专辑").frame(maxWidth:.infinity,alignment:.leading)
                            Text("平台").frame(width:106,alignment:.leading)
                            Text("时长").frame(width:44,alignment:.trailing)
                            Spacer().frame(width:100)
                        }
                        .font(.system(size:11.5,weight:.medium))
                        .foregroundStyle(secondaryInk)
                        .padding(.horizontal,12).padding(.bottom,6)
                        Rectangle().fill(hairline).frame(height:1).padding(.bottom,6)
                        let curKey=lib.current?.key
                        let isPlaying=lib.playing
                        let likedSet=lib.likedKeys
                        let localID:String? = {
                            if case .list(let m)=lib.page, m.id.hasPrefix("local:") { return String(m.id.dropFirst(6)) }
                            return nil
                        }()
                        let isQ = lib.page == .queue
                        LazyVStack(spacing:3){
                            ForEach(tracks,id:\.key){t in
                                SongRow(t:t,active:t.key==curKey,playing:isPlaying,liked:likedSet.contains(t.key),localPlaylistID:localID,isQueue:isQ,lib:lib).equatable()
                            }
                        }
                    }
                    if lib.more && lib.loaders.isEmpty {
                        Button("加载更多"){lib.refresh(append:true)}.buttonStyle(ActionStyle()).frame(maxWidth:.infinity).padding(.top,20)
                    }
                }
                }
                if mixes.isEmpty && tracks.isEmpty && lib.matchedArtists.isEmpty {empty}
            }
        }.padding(.horizontal,28).padding(.bottom,36).padding(.top,6)
    }
    var filters:some View{
        HStack(spacing:8){
            TextTab(title:"全部",selected:lib.filter==nil){lib.go(lib.page)}
            ForEach(lib.sources.filter{s in
                if lib.page == .daily {return s.hasDaily}
                if lib.page == .mine {return s.hasMine}
                return true
            }){s in
                TextTab(title:s.short,selected:lib.filter==s){lib.go(lib.page,s)}
            }
        }
    }
    var emptyText:String {
        if lib.sources.isEmpty && (lib.page == .home || lib.page.op == "search" || lib.page == .daily || lib.page == .mine) {
            return "尚未登录或启用任何音乐平台，请先前往「平台账号」添加你常用的音乐平台"
        }
        if !lib.errors.isEmpty{return "未能连接音乐平台"}
        if lib.page == .mine && lib.filter == .huawei && lib.accounts[.huawei] != nil{return "当前华为账号暂无可显示的歌单"}
        switch lib.page {
        case .likes:return "点按歌曲旁的爱心，收藏喜欢的版本"
        case .recent:return "播放过的歌曲会显示在这里"
        case .queue:return "从推荐或搜索结果中添加歌曲"
        case .mine,.daily:return "请先登录支持"+lib.page.title+"的音乐平台"
        case .list:return "该歌单暂无可显示的歌曲"
        default:return "没有找到歌曲，试试其他关键词"
        }
    }
    var empty:some View{
        VStack(spacing:16){
            if lib.loaders.isEmpty {
                ZStack{
                    Circle().fill(accentSoft).frame(width:64,height:64)
                    Image(systemName:locked ? "person.crop.circle.badge.plus":"music.note.list").font(.system(size:28,weight:.medium)).foregroundStyle(accentInk)
                }
                Text(emptyText).font(.system(size:14)).foregroundStyle(secondaryInk).multilineTextAlignment(.center).frame(maxWidth:420)
                if locked || lib.page == .daily || lib.page == .mine{
                    Button("前往平台账号"){lib.go(.accounts)}.buttonStyle(ActionStyle(strong:true))
                }else if !lib.errors.isEmpty {
                    Button("重新连接"){lib.refresh(force:true)}.buttonStyle(ActionStyle(strong:true))
                }
            }else{
                ProgressView().controlSize(.regular)
                Text("正在拉取曲库…").font(.system(size:13.5)).foregroundStyle(secondaryInk)
            }
        }.frame(maxWidth:.infinity).padding(.top,72)
    }
}

private struct PlayerScrubber:View {
    @ObservedObject var playbackClock:PlaybackClock
    let onSeek:(Double)->Void
    @State private var moving=false
    @State private var pos=0.0
    var body:some View {
        HStack(spacing:8){
            Text(clock(moving ? pos:playbackClock.time)).frame(width:34,alignment:.trailing)
            Slider(value:Binding(get:{moving ? pos : min(playbackClock.time,max(1,playbackClock.duration))},set:{pos=$0}),in:0...max(1,playbackClock.duration)){edit in
                moving=edit;if !edit{onSeek(pos)}
            }.controlSize(.mini).disabled(playbackClock.duration<=0)
            Text(clock(playbackClock.duration)).frame(width:34,alignment:.leading)
        }.font(.system(size:10.5).monospacedDigit()).foregroundStyle(secondaryInk)
    }
}

struct PlayerBar:View{
    @EnvironmentObject var lib:Library
    @State private var coverHover=false
    var body:some View{
        HStack(spacing:20){
            HStack(spacing:12){
                if let t=lib.current{
                    Button{
                        if lib.lyrics.isEmpty && !lib.lyricsLoading{lib.loadLyrics(for:t)}
                        withAnimation(.spring(response:0.35,dampingFraction:0.88)){lib.showNowPlaying=true}
                    }label:{
                        HStack(spacing:12){
                            Cover(url:t.cover,radius:10).frame(width:52,height:52)
                                .shadow(color:.black.opacity(0.14),radius:6,y:2)
                                .overlay{
                                    if coverHover{
                                        RoundedRectangle(cornerRadius:10,style:.continuous).fill(.black.opacity(0.45))
                                        Image(systemName:"arrow.up.left.and.arrow.down.right")
                                            .font(.system(size:14,weight:.semibold))
                                            .foregroundStyle(.white)
                                    }
                                }
                            VStack(alignment:.leading,spacing:4){
                                Text(t.title).font(.system(size:14,weight:.semibold)).foregroundStyle(primaryInk).lineLimit(1)
                                HStack(spacing:5){
                                    Circle().fill(t.source.tint).frame(width:6,height:6)
                                    Text(t.artist+" · "+t.source.short).font(.system(size:11.5)).foregroundStyle(secondaryInk).lineLimit(1)
                                }
                            }
                        }.contentShape(Rectangle())
                    }.buttonStyle(.plain).onHover{coverHover=$0}.help("打开沉浸式播放界面")
                    Spacer(minLength:0)
                    let liked=lib.likes.contains{$0.key==t.key}
                    IconButton(liked ? "heart.fill":"heart","喜欢",liked){lib.toggleLike(t)}
                }else{
                    RoundedRectangle(cornerRadius:10,style:.continuous).fill(selectedBG).frame(width:48,height:48)
                        .overlay{Image(systemName:"music.note").font(.system(size:18)).foregroundStyle(secondaryInk)}
                    VStack(alignment:.leading,spacing:3){
                        Text("声屿").font(.system(size:13.5,weight:.semibold)).foregroundStyle(primaryInk)
                        Text("选择一首歌开始聆听").font(.system(size:11.5)).foregroundStyle(secondaryInk)
                    }
                }
            }.frame(minWidth:200,maxWidth:255,alignment:.leading)
            VStack(spacing:5){
                HStack(spacing:16){
                    IconButton("shuffle","随机播放",lib.shuffle,size:14){lib.shuffle.toggle()}
                    IconButton("backward.end.fill","上一首",size:16){lib.skip(-1)}.disabled(lib.queue.isEmpty)
                    Button{lib.toggle()}label:{
                        ZStack{
                            Circle()
                                .fill(LinearGradient(colors:[accentInk,recordLabel],startPoint:.topLeading,endPoint:.bottomTrailing))
                                .frame(width:38,height:38)
                                .shadow(color:accentInk.opacity(0.32),radius:6,y:3)
                            if lib.preparing{ProgressView().controlSize(.small).colorScheme(.dark)}
                            else{Image(systemName:lib.playing ? "pause.fill":"play.fill").font(.system(size:15,weight:.bold)).foregroundStyle(.white).offset(x:lib.playing ? 0:1)}
                        }
                    }.buttonStyle(.plain)
                        .disabled(lib.current == nil && !lib.tracks.contains(where:{$0.source != .apple || AppleCatalog.enabled}))
                        .accessibilityLabel("播放或暂停")
                        .keyboardShortcut(.space,modifiers:[])
                    IconButton("forward.end.fill","下一首",size:16){lib.skip(1)}.disabled(lib.queue.isEmpty)
                    IconButton(lib.repeatOne ? "repeat.1":"repeat","单曲循环",lib.repeatOne,size:14){lib.repeatOne.toggle()}
                }
                PlayerScrubber(playbackClock:lib.playbackClock){ lib.seek($0) }
            }.frame(maxWidth:.infinity)
            HStack(spacing:8){
                Spacer()
                if !lib.mixingBadge.isEmpty{
                    HStack(spacing:4){
                        Image(systemName:"infinity").font(.system(size:10,weight:.bold))
                        Text(lib.mixingBadge).font(.system(size:10.5,weight:.semibold)).lineLimit(1)
                    }
                    .foregroundStyle(.white)
                    .padding(.horizontal,8).padding(.vertical,3)
                    .background(LinearGradient(colors:[accentInk,recordLabel],startPoint:.leading,endPoint:.trailing),in:Capsule())
                    .transition(.scale(scale:0.9).combined(with:.opacity))
                }else if !lib.level.isEmpty{
                    Text(lib.level)
                        .font(.system(size:10.5,weight:.semibold))
                        .foregroundStyle(accentInk)
                        .padding(.horizontal,7).padding(.vertical,3)
                        .background(accentSoft,in:Capsule())
                }
                if !lib.isApple{
                    IconButton("infinity","无缝切歌：\(lib.mixMode.title)（点击切换）",lib.mixMode != .off,size:13.5){
                        switch lib.mixMode {
                        case .smart: lib.mixMode = .standard; lib.notify("无缝切歌：柔和淡化（4秒）")
                        case .standard: lib.mixMode = .off; lib.notify("已关闭无缝切歌")
                        case .off: lib.mixMode = .smart; lib.notify("已开启智能混音（自动分析节奏与能量）")
                        }
                    }
                    IconButton(lib.volume>0 ? "speaker.wave.2":"speaker.slash","静音",size:13.5){lib.volume=lib.volume>0 ? 0:0.75}
                    Slider(value:$lib.volume,in:0...1).controlSize(.mini).frame(width:74)
                }
                IconButton("list.bullet","播放队列",lib.page == .queue,size:15){lib.go(.queue)}
            }.frame(minWidth:210,maxWidth:270).animation(.easeOut(duration:0.2),value:lib.mixingBadge)
        }
        .padding(.horizontal,22).frame(height:84)
        .background(cardBG)
        .fixedSize(horizontal:false,vertical:true)
    }
}

struct Root:View{
    @EnvironmentObject var lib:Library
    var body:some View{
        VStack(spacing:0){
            HStack(spacing:0){
                Side()
                Rectangle().fill(hairline).frame(width:1)
                if lib.page == .appleWeb{
                    ApplePlayerPage(web:lib.appleWeb).background(mainBG)
                }else if case .biliVideo(let t)=lib.page{
                    BiliVideoPage(web:lib.biliWeb,track:t).background(mainBG)
                }else{
                    VStack(spacing:0){
                        Header()
                        ScrollView{
                            Feed()
                        }.id(lib.cacheKey).frame(maxWidth:.infinity,maxHeight:.infinity)
                    }.background(mainBG)
                }
            }.frame(maxWidth:.infinity,maxHeight:.infinity)
            if lib.page != .appleWeb, case .biliVideo = lib.page {
                EmptyView()
            } else if lib.page != .appleWeb {
                Rectangle().fill(hairline).frame(height:1)
                PlayerBar()
            }
        }
        .tint(accentInk)
        .frame(minWidth:960,minHeight:640)
        .overlay{
            if lib.showNowPlaying,let t=lib.current{
                NowPlayingView(track:t)
                    .transition(.move(edge:.bottom).combined(with:.opacity))
                    .zIndex(10)
            }
        }
        .animation(.spring(response:0.35,dampingFraction:0.88),value:lib.showNowPlaying)
        .overlay(alignment:.bottom){
            if !lib.prompt.isEmpty{
                Text(lib.prompt)
                    .font(.system(size:13,weight:.medium))
                    .foregroundStyle(.white)
                    .padding(.horizontal,18).padding(.vertical,11)
                    .background(Color.black.opacity(0.84),in:Capsule())
                    .shadow(color:.black.opacity(0.22),radius:10,y:4)
                    .padding(.bottom,102)
                    .onTapGesture{lib.prompt=""}
            }
        }
        .sheet(isPresented:$lib.showSettings){PreferencesPanel().environmentObject(lib)}
        .sheet(isPresented:$lib.showUpdateSheet){
            if let rel=lib.availableUpdate{UpdateSheet(release:rel)}
        }
        .sheet(item:$lib.signIn,onDismiss:{lib.dismissLogin()}){s in LoginPanel(s:s).environmentObject(lib)}
        .sheet(item:$lib.pendingAddTrack){t in AddToPlaylistSheet(track:t).environmentObject(lib)}
    }
}

struct AddToPlaylistSheet:View {
    @EnvironmentObject var lib:Library
    let track:Track
    @State private var newName=""
    @Environment(\.dismiss) var dismiss
    var body:some View {
        VStack(alignment:.leading,spacing:18){
            HStack{
                Text("添加到歌单").font(.system(size:19,weight:.bold)).foregroundStyle(primaryInk)
                Spacer()
                IconButton("xmark","关闭"){dismiss()}.keyboardShortcut(.cancelAction)
            }
            HStack(spacing:10){
                Cover(url:track.cover,radius:7).frame(width:40,height:40)
                VStack(alignment:.leading,spacing:2){
                    Text(track.title).font(.system(size:13.5,weight:.semibold)).lineLimit(1)
                    Text(track.artist+" · "+track.source.short).font(.system(size:12)).foregroundStyle(secondaryInk).lineLimit(1)
                }
            }
            HStack(spacing:8){
                TextField("新建歌单名称…",text:$newName)
                    .textFieldStyle(.plain)
                    .font(.system(size:13))
                    .padding(.horizontal,12).frame(height:34)
                    .background(cardBG,in:RoundedRectangle(cornerRadius:9,style:.continuous))
                    .overlay(RoundedRectangle(cornerRadius:9,style:.continuous).stroke(hairline,lineWidth:1))
                    .onSubmit{
                        lib.createCustomList(newName,initial:track)
                        dismiss()
                    }
                Button("新建并加入"){
                    lib.createCustomList(newName,initial:track)
                    dismiss()
                }.buttonStyle(ActionStyle(strong:true))
            }
            if !lib.customLists.isEmpty{
                Divider()
                ScrollView{
                    VStack(spacing:6){
                        ForEach(lib.customLists){pl in
                            Button{
                                lib.addTrack(track,toCustomList:pl.id)
                                dismiss()
                            }label:{
                                HStack(spacing:12){
                                    Cover(url:pl.cover,radius:7).frame(width:38,height:38)
                                    VStack(alignment:.leading,spacing:2){
                                        Text(pl.name).font(.system(size:13.5,weight:.medium)).foregroundStyle(primaryInk).lineLimit(1)
                                        Text("\(pl.tracks.count) 首歌曲").font(.system(size:11.5)).foregroundStyle(secondaryInk)
                                    }
                                    Spacer()
                                    if pl.tracks.contains(where:{$0.key==track.key}){
                                        Text("已加入").font(.system(size:11)).foregroundStyle(secondaryInk)
                                    }else{
                                        Image(systemName:"plus.circle.fill").font(.system(size:16)).foregroundStyle(accentInk)
                                    }
                                }
                                .padding(.horizontal,10).padding(.vertical,8)
                                .background(cardBG,in:RoundedRectangle(cornerRadius:10,style:.continuous))
                                .overlay(RoundedRectangle(cornerRadius:10,style:.continuous).stroke(subtleBorder,lineWidth:0.8))
                                .contentShape(Rectangle())
                            }.buttonStyle(.plain)
                        }
                    }
                }.frame(maxHeight:220)
            }
        }
        .padding(24)
        .frame(width:380)
        .background(mainBG)
    }
}
