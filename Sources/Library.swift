import SwiftUI
import AVFoundation
import MusicKit
import Combine

struct LocalPlaylist:Codable,Identifiable,Hashable {
    var id:String
    var name:String
    var tracks:[Track]
    var cover:String? {tracks.first?.cover}
    var asMix:Mix {Mix(id:"local:\(id)",source:.netease,name:name,cover:cover)}
}
enum Page:Equatable {
    case home, search(String), likes,recent,queue,accounts,mine,daily,mood,list(Mix),artist(Artist),appleWeb,biliVideo(Track)
    var title:String {
        switch self {
        case .home:return "发现音乐"
        case .appleWeb:return "Apple Music 网页播放器"
        case let .biliVideo(t):return t.title
        case let .search(q):return "“\(q)” 的搜索结果"
        case .likes:return "我喜欢的"
        case .recent:return "最近播放"
        case .queue:return "播放队列"
        case .accounts:return "平台账号"
        case .mine:return "我的歌单"
        case .daily:return "每日推荐"
        case .mood:return "心情漫游"
        case let .list(l):return l.name
        case let .artist(a):return a.name
        }
    }
    var op:String? {
        switch self {case .home:return "home";case .search:return "search";case .daily:return "daily";case .mine:return "mine";case .list:return "playlist";case .artist:return "artist";default:return nil}
    }
    var arg:String {switch self{case .search(let q):return q;case .list(let l):return l.id;case .artist(let a):return a.id;default:return ""}}
    static func ==(a:Self,b:Self)->Bool{a.title==b.title && a.op==b.op && a.arg==b.arg && a.owner==b.owner}
    var owner:Service? {
        if case .list(let m)=self{return m.source}
        if case .artist(let a)=self{return a.source}
        return nil
    }
}
func blended<T>(_ groups:[[T]])->[T]{
    var result=[T]()
    for i in 0..<(groups.map(\.count).max() ?? 0){for group in groups where i<group.count {result.append(group[i])}}
    return result
}
func unique<T>(_ values:[T],_ key:KeyPath<T,String>)->[T]{
    var seen=Set<String>()
    return values.filter{seen.insert($0[keyPath:key]).inserted}
}
func clock(_ sec:Double)->String {
    guard sec.isFinite,sec>=0,sec<864000 else{return "–:––"}
    let t=Int(sec)
    return String(format:"%d:%02d",t/60,t%60)
}
@MainActor final class PlaybackClock:ObservableObject {
    @Published var time=0.0
    @Published var duration=0.0
}
@MainActor final class Library:ObservableObject {
    let playbackClock=PlaybackClock()
    let catalog=Catalog()
    let appleWeb=AppleWeb()
    let biliWeb=BiliWeb()
    @Published var biliVideoMode=false {didSet{prefs.set(biliVideoMode,forKey:"bili-video-mode")}}
    @Published var showSettings=false
    @Published var showNowPlaying=false
    @Published var availableUpdate:AppRelease?
    @Published var showUpdateSheet=false
    @Published var checkingUpdate=false
    @Published var lyrics=[LyricLine]()
    @Published var lyricsLoading=false
    @Published var lyricOffset=0.0
    private var lyricOffsets=[String:Double]()
    @Published var moodTracks=[Track]()
    @Published var moodLoading=false
    @Published var moodHeadline=""
    private var moodTask:Task<Void,Never>?
    private var lyricsCache=[String:[LyricLine]]()
    private var lyricsTask:Task<Void,Never>?
    func openApple(_ url:URL?=nil){
        if playing || preparing{toggle()}
        biliWeb.pause()
        appleWeb.open(url)
        if page != .appleWeb{go(.appleWeb)}
    }
    func openBiliVideo(_ t:Track){
        if playing || preparing{toggle()}
        appleWeb.pause()
        go(.biliVideo(t))
        Task{
            let ck=(try? await catalog.request(.bilibili,"cookies").cookies) ?? [:]
            biliWeb.open(t,cookies:ck)
        }
    }
    @Published var huaweiEnabled=false
    @Published var huaweiBusy=false
    @Published var huaweiIssue=""
    @Published var kuwoEnabled=false {didSet{prefs.set(kuwoEnabled,forKey:"kuwo-v1");cached.removeAll();if page != .accounts{refresh(force:true)}}}
    @Published var appleWebEnabled=false {didSet{prefs.set(appleWebEnabled,forKey:"apple-web-v1");cached.removeAll();if !appleWebEnabled && (filter == .apple || page == .appleWeb){go(.home)}else if page != .accounts{refresh(force:true)}}}
    @Published var featuredArtist="陈奕迅"
    let artists=["陈奕迅","孙燕姿","周杰伦","邓紫棋","林俊杰","王菲","陶喆","五月天","毛不易","张学友"]
    func isReady(_ s:Service)->Bool{
        switch s {
        case .huawei:return huaweiEnabled && accounts[.huawei] != nil
        case .kuwo:return kuwoEnabled
        case .apple:return AppleCatalog.authorized || appleWebEnabled
        default:return accounts[s] != nil
        }
    }
    var sources:[Service]{Service.allCases.filter{isReady($0)}}
    var needsPlugin:Bool{filter == .huawei && !huaweiEnabled}
    var huaweiHome:Bool{page == .home && filter == .huawei}
    func enableHuawei(restore:Bool=false) async{
        guard !huaweiBusy else{return}
        huaweiBusy=true;huaweiIssue=""
        defer{huaweiBusy=false}
        do{
            accounts[.huawei]=try await catalog.huawei.start()
            huaweiEnabled=true
            if !catalog.check{prefs.set(true,forKey:"huawei-v1")}
            cached.removeAll()
            if !restore && !huaweiHome{go(.home,.huawei)}
            else if page.op != nil && (filter==nil || filter == .huawei){refresh(force:true)}
        }catch{
            huaweiIssue=error.localizedDescription
            if restore {
                notify("华为音乐启动失败，点左侧华为音乐重试")
                if page.op != nil{refresh(force:true)}
            }
        }
    }
    func disableHuawei(){
        if current?.source == .huawei{stop();current=nil}
        huaweiEnabled=false;accounts[.huawei]=nil;pendingPlay=nil
        if !catalog.check{prefs.set(false,forKey:"huawei-v1")}
        cached.removeAll()
        do{try catalog.huawei.forget();huaweiIssue=""}catch{huaweiIssue=error.localizedDescription;notify(huaweiIssue)}
        go(.accounts)
    }
    func authorizeHuawei(){
        guard huaweiEnabled,!huaweiBusy else{return}
        huaweiBusy=true;huaweiIssue=""
        Task{
            defer{huaweiBusy=false}
            do{
                let profile=try await catalog.huawei.login()
                signedIn(.huawei,profile)
            }catch{
                pendingPlay=nil
                notify(error.localizedDescription)
            }
        }
    }
    func chooseArtist(_ artist:String){
        featuredArtist=artist
        cached.removeAll();refresh(force:true)
    }
    @Published var page:Page = .home
    @Published var previous=[(Page,Service?)]()
    @Published var filter:Service?
    @Published var query=""
    @Published var accounts=[Service:Profile]()
    @Published var signIn:Service?
    @Published var prompt=""
    @Published var results=[Service:Reply]()
    @Published var errors=[Service:String]()
    @Published var loaders=Set<Service>()
    @Published var likes=[Track]() {didSet{likedKeys=Set(likes.map(\.key))}}
    private(set) var likedKeys=Set<String>()
    @Published var savedMixes=[Mix]()
    @Published var customLists=[LocalPlaylist]()
    @Published var pendingAddTrack:Track?
    @Published var recent=[Track]()
    @Published var queue=[Track]()
    @Published var current:Track?
    @Published var playing=false
    @Published var preparing=false
    var time:Double {
        get { playbackClock.time }
        set { if abs(playbackClock.time - newValue) > 0.005 || newValue == 0 { playbackClock.time = newValue } }
    }
    var duration:Double {
        get { playbackClock.duration }
        set { if abs(playbackClock.duration - newValue) > 0.01 || newValue == 0 { playbackClock.duration = newValue } }
    }
    func cacheUsageText()->String {
        var total = Int64(URLCache.shared.currentDiskUsage)
        let tmp = FileManager.default.temporaryDirectory
        if let items = try? FileManager.default.contentsOfDirectory(at:tmp, includingPropertiesForKeys:[.fileSizeKey]) {
            for u in items where u.lastPathComponent.hasPrefix("sh-") || u.lastPathComponent.hasPrefix("SoundHarbor-") {
                if let sz = try? u.resourceValues(forKeys:[.fileSizeKey]).fileSize { total += Int64(sz) }
            }
        }
        return ByteCountFormatter.string(fromByteCount:total, countStyle:.file)
    }
    func clearLocalCache() {
        CoverCache.shared.clear()
        URLCache.shared.removeAllCachedResponses()
        let tmp = FileManager.default.temporaryDirectory
        if let items = try? FileManager.default.contentsOfDirectory(at:tmp, includingPropertiesForKeys:nil) {
            for u in items where u.lastPathComponent.hasPrefix("sh-") || u.lastPathComponent.hasPrefix("SoundHarbor-") {
                try? FileManager.default.removeItem(at:u)
            }
        }
        notify("已清理本地封面与临时缓存")
    }
    func generateMoodMix(preset:MoodPreset, customNote:String, profile:TasteProfile) {
        moodTask?.cancel()
        let ready = sources.filter { $0 != .apple && $0 != .bilibili }
        guard !ready.isEmpty else { moodTracks=[]; moodLoading=false; return }
        moodLoading = true
        let custom = customNote.trimmingCharacters(in:.whitespacesAndNewlines)
        let parsed = custom.isEmpty ? nil : TasteProfile.parseCustomMood(custom)
        let fallbackLabel = parsed?.label ?? preset.title
        let fallbackTags = parsed?.keywords ?? preset.searchTags
        let topArtists = Array(profile.topArtists.shuffled().prefix(3))
        let recentKeys = profile.recentKeys
        let activeAIConfig = aiConfig

        moodTask = Task {
            defer { moodLoading = false }
            var moodLabel = fallbackLabel
            var usedAI = false
            var queryTags = [fallbackTags.randomElement() ?? preset.searchTags[0]]

            // Optional AI enhancement: only called when user explicitly enabled & configured it
            if activeAIConfig.isReady,
               let aiRec = await AIAssistant.recommendMoodQueries(
                   note: custom,
                   topArtists: topArtists,
                   presetTitle: preset.title,
                   config: activeAIConfig
               ) {
                moodLabel = aiRec.label
                queryTags = aiRec.queries
                usedAI = true
            }
            guard !Task.isCancelled else { return }

            var tastePool = [Track]()
            var moodPool = [Track]()

            await withTaskGroup(of:([Track], Bool).self) { group in
                // 1) Mood discovery across up to 2 ready platforms (curated playlist + mood search)
                for (i, svc) in ready.prefix(2).enumerated() {
                    let qTag = queryTags[i % queryTags.count]
                    group.addTask {
                        var found = [Track]()
                        if let res = try? await self.catalog.request(svc, "search", qTag) {
                            if let pl = res.playlists?.prefix(4).randomElement(),
                               let plTracks = try? await self.catalog.request(svc, "playlist", pl.id).tracks,
                               !plTracks.isEmpty {
                                found.append(contentsOf: plTracks.shuffled().prefix(16))
                            }
                            if let sTracks = res.tracks, !sTracks.isEmpty {
                                found.append(contentsOf: sTracks.shuffled().prefix(10))
                            }
                        }
                        return (found, false)
                    }
                }
                // If AI returned extra targeted song/style queries, run them too
                if usedAI && queryTags.count > 2 {
                    for extraIdx in 2..<min(4, queryTags.count) {
                        let svc = ready[extraIdx % ready.count]
                        let qTag = queryTags[extraIdx]
                        group.addTask {
                            var found = [Track]()
                            if let res = try? await self.catalog.request(svc, "search", qTag),
                               let sTracks = res.tracks, !sTracks.isEmpty {
                                found.append(contentsOf: sTracks.shuffled().prefix(10))
                            }
                            return (found, false)
                        }
                    }
                }

                // 2) Taste-personalized discovery using user's top artists + mood modifier
                if !topArtists.isEmpty {
                    for (idx, artist) in topArtists.prefix(2).enumerated() {
                        let svc = ready[idx % ready.count]
                        let q = custom.isEmpty ? "\(artist) \(preset.artistModifier)" : artist
                        group.addTask {
                            var found = [Track]()
                            if let res = try? await self.catalog.request(svc, "search", q),
                               let sTracks = res.tracks, !sTracks.isEmpty {
                                found.append(contentsOf: sTracks.shuffled().prefix(12))
                            } else if let res = try? await self.catalog.request(svc, "search", artist),
                                      let sTracks = res.tracks {
                                found.append(contentsOf: sTracks.shuffled().prefix(12))
                            }
                            return (found, true)
                        }
                    }
                }

                for await (list, isTaste) in group {
                    if isTaste { tastePool.append(contentsOf: list) }
                    else { moodPool.append(contentsOf: list) }
                }
            }

            guard !Task.isCancelled else { return }

            // Deduplicate by normalized (title + primary artist), prioritize fresh tracks over recently played
            var seen = Set<String>()
            @MainActor func dedup(_ list:[Track]) -> [Track] {
                var fresh = [Track]()
                var heard = [Track]()
                for t in list {
                    let normT = Self.stripMeta(t.title).lowercased().filter { $0.isLetter || $0.isNumber }
                    let normA = (t.artist.components(separatedBy:CharacterSet(charactersIn:"/&、,，")).first ?? t.artist).lowercased().filter { $0.isLetter || $0.isNumber }
                    let sig = "\(normT)|\(normA)"
                    guard !normT.isEmpty, seen.insert(sig).inserted else { continue }
                    if recentKeys.contains(t.key) { heard.append(t) } else { fresh.append(t) }
                }
                return fresh.shuffled() + heard.shuffled()
            }

            let tasteClean = dedup(tastePool)
            let moodClean = dedup(moodPool)
            // Interleave ~60% taste-matched + ~40% mood discovery
            var merged = [Track]()
            var ti = 0, mi = 0
            while merged.count < 28 && (ti < tasteClean.count || mi < moodClean.count) {
                if ti < tasteClean.count { merged.append(tasteClean[ti]); ti += 1 }
                if merged.count < 28 && ti < tasteClean.count && !moodClean.isEmpty {
                    // 2 taste : 1-2 mood ratio when taste exists
                    if merged.count % 3 == 1 { merged.append(tasteClean[ti]); ti += 1 }
                }
                if merged.count < 28 && mi < moodClean.count { merged.append(moodClean[mi]); mi += 1 }
            }

            moodTracks = merged
            let suffix = usedAI ? " · AI 挑选" : ""
            moodHeadline = (topArtists.isEmpty
                ? "「\(moodLabel)」跨平台精选"
                : "「\(moodLabel)」× 你的常听品味") + suffix
        }
    }
    @Published var quality="exhigh"
    @Published var mixMode:MixMode = .smart {didSet{prefs.set(mixMode.rawValue,forKey:"mixMode");if mixMode == .off{cancelPrefetch();cancelCrossfade()}}}
    @Published var syncHistory=true {didSet{prefs.set(syncHistory,forKey:"syncHistory")}}
    @Published var menuBarLyrics=true {didSet{prefs.set(menuBarLyrics,forKey:"menuBarLyrics");menuBar.setEnabled(menuBarLyrics)}}
    @Published var lyricFont:LyricFontStyle = .system {didSet{prefs.set(lyricFont.rawValue,forKey:"lyricFont-v2")}}
    @Published var aiEnabled=false {didSet{prefs.set(aiEnabled,forKey:"ai-enabled-v1")}}
    @Published var aiBaseURL="https://api.deepseek.com/v1" {didSet{prefs.set(aiBaseURL,forKey:"ai-base-url-v1")}}
    @Published var aiAPIKey="" {didSet{prefs.set(aiAPIKey,forKey:"ai-api-key-v1")}}
    @Published var aiModel="deepseek-chat" {didSet{prefs.set(aiModel,forKey:"ai-model-v1")}}
    var aiConfig:AIConfig { AIConfig(enabled:aiEnabled, baseURL:aiBaseURL, apiKey:aiAPIKey, model:aiModel) }
    let menuBar=MenuBarLyrics()
    @Published var mixingBadge=""
    @Published var volume=0.78 {didSet{if !crossfadeActive{player.volume=Float(volume)};prefs.set(volume,forKey:"volume")}}
    @Published var repeatOne=false
    @Published var shuffle=false
    @Published var level=""
    private var generation=0,playID=0
    private var toastID=0
    private var player=AVPlayer()
    private var outgoingPlayer:AVPlayer?
    private var standbyPlayer:AVPlayer?
    private var mixTimer:Timer?
    private var crossfadeActive=false
    private var currentURL:URL?
    private var reportedPlay=""
    private var prefetchTask:Task<Void,Never>?
    private var prefetchKey:String?
    private struct Prefetched {
        let originalKey:String
        let track:Track
        let url:URL
        let level:String
        let player:AVPlayer
        let plan:MixPlan
    }
    private var prefetched:Prefetched?
    private var endToken:NSObjectProtocol?
    private var tick:AnyCancellable?
    private var started=false
    private var cached=[String:([Service:Reply],Date)]()
    private var offsets=[Service:Int]()
    private let prefs:UserDefaults
    private var pendingPlay:(Track,[Track])?
    private var apple:ApplicationMusicPlayer {ApplicationMusicPlayer.shared}
    var order:[Service] {if let s=page.owner ?? filter{return [s]};return sources}
    var tracks:[Track] {
        let list:[Track]
        switch page {
        case .likes:list=likes
        case .recent:list=recent
        case .queue:list=queue
        case .mood:return moodTracks
        case .list(let m) where m.id.hasPrefix("local:"):
            let lid=String(m.id.dropFirst(6))
            return customLists.first(where:{$0.id==lid})?.tracks ?? []
        default:return unique(blended(order.map{results[$0]?.tracks ?? []}),\.key)
        }
        return list.filter{filter==nil || $0.source==filter}
    }
    var mixes:[Mix] {unique(blended(order.map{results[$0]?.playlists ?? []}),\.key)}
    var matchedArtists:[Artist] {unique(blended(order.map{results[$0]?.artists ?? []}),\.key)}
    var more:Bool {order.contains{results[$0]?.more==true}}
    var isApple:Bool {current?.source == .apple}
    var connected:[Service]{sources}
    var cacheKey:String {page.title+"~"+(page.owner?.rawValue ?? "")+"~"+(filter?.rawValue ?? "*")}
    var usableTracks:[Track]{tracks.filter{isReady($0.source) && ($0.source != .apple || AppleCatalog.authorized)}}
    init(){
        prefs=catalog.check ? UserDefaults(suiteName:"org.soundharbor.smoke")! : .standard
        if !catalog.check {
            likes=restore("likes");savedMixes=restoreMixes("savedMixes");customLists=restoreCustomLists("customLists");recent=restore("recent")
            quality=prefs.string(forKey:"quality") ?? "exhigh"
            if let raw=prefs.string(forKey:"mixMode"),let m=MixMode(rawValue:raw){mixMode=m}
            if prefs.object(forKey:"syncHistory") != nil {syncHistory=prefs.bool(forKey:"syncHistory")}
            if prefs.object(forKey:"menuBarLyrics") != nil {menuBarLyrics=prefs.bool(forKey:"menuBarLyrics")}
            if let raw=prefs.string(forKey:"lyricFont-v2"),let lf=LyricFontStyle(rawValue:raw){lyricFont=lf}
            if prefs.object(forKey:"ai-enabled-v1") != nil {aiEnabled=prefs.bool(forKey:"ai-enabled-v1")}
            if let v=prefs.string(forKey:"ai-base-url-v1"),!v.isEmpty{aiBaseURL=v}
            if let v=prefs.string(forKey:"ai-api-key-v1"){aiAPIKey=v}
            if let v=prefs.string(forKey:"ai-model-v1"),!v.isEmpty{aiModel=v}
            if let dict=prefs.dictionary(forKey:"lyric-offsets-v1") as? [String:Double]{lyricOffsets=dict}
            kuwoEnabled=prefs.bool(forKey:"kuwo-v1")
            appleWebEnabled=prefs.bool(forKey:"apple-web-v1")
            biliVideoMode=prefs.bool(forKey:"bili-video-mode")
            volume=(prefs.object(forKey:"volume") as? Double) ?? 0.78
        }
        player.volume=Float(volume)
        catalog.huawei.qa=catalog.check
        catalog.huawei.disconnected={ [weak self] in
            guard let self else{return}
            self.accounts[.huawei]=nil;self.huaweiEnabled=false
            if self.current?.source == .huawei{self.stop();self.current=nil}
            self.cached.removeAll()
            self.notify("华为音乐插件已退出，请重新启用")
        }
        catalog.notice={ [weak self] in self?.notify($0)}
        menuBar.attach(self)
        tick=Timer.publish(every:0.2,on:.main,in:.common).autoconnect().sink{[weak self] _ in self?.update();self?.menuBar.refresh()}
    }
    func start(){
        featuredArtist=artists[(Calendar.current.ordinality(of:.day,in:.year,for:Date()) ?? 0)%artists.count]
        // A previous explicit opt-out wins. A fresh install works immediately.
        let launchSource = catalog.check || (prefs.object(forKey:"huawei-v1") as? Bool ?? true)
        if launchSource{Task{await enableHuawei(restore:true)}}
        if AppleCatalog.authorized{accounts[.apple]=Profile(nickname:"系统账号")}
        for s in Service.active where s.qr {
            Task{
                do{
                    let r=try await catalog.request(s,"profile")
                    if let p=r.profile{
                        accounts[s]=p
                        cached.removeAll()
                        if page.op != nil{refresh(force:true)}
                    }
                    if r.expired==true{notify(s.name+" 登录已过期，请再次扫码")}
                }catch{notify(error.localizedDescription)}
            }
        }
        if !launchSource {refresh()}
        if !catalog.check {
            Task{
                try? await Task.sleep(for:.seconds(2))
                await checkForUpdates(manual:false)
            }
        }
    }
    func checkForUpdates(manual:Bool=false) async {
        guard !checkingUpdate else{return}
        checkingUpdate=true
        defer{checkingUpdate=false}
        do{
            if let rel=try await AppUpdater.checkLatest(){
                availableUpdate=rel
                if manual{showUpdateSheet=true}
            }else{
                availableUpdate=nil
                if manual{notify("当前已是最新版本 v\(AppUpdater.currentVersion)")}
            }
        }catch{
            if manual{notify(error.localizedDescription)}
        }
    }
    private func restore(_ key:String)->[Track]{
        guard let d=prefs.data(forKey:key) else{return []}
        return (try? JSONDecoder().decode([Track].self,from:d)) ?? []
    }
    private func restoreMixes(_ key:String)->[Mix]{
        guard let d=prefs.data(forKey:key) else{return []}
        return (try? JSONDecoder().decode([Mix].self,from:d)) ?? []
    }
    private func restoreCustomLists(_ key:String)->[LocalPlaylist]{
        guard let d=prefs.data(forKey:key) else{return []}
        return (try? JSONDecoder().decode([LocalPlaylist].self,from:d)) ?? []
    }
    func saveCustomLists(){if !catalog.check{prefs.set(try? JSONEncoder().encode(customLists),forKey:"customLists")}}
    @discardableResult
    func createCustomList(_ name:String,initial:Track?=nil)->LocalPlaylist{
        let trimmed=name.trimmingCharacters(in:.whitespacesAndNewlines)
        let title=trimmed.isEmpty ? "新建歌单 \(customLists.count+1)" : trimmed
        let pl=LocalPlaylist(id:UUID().uuidString,name:title,tracks:initial.map{[$0]} ?? [])
        customLists.insert(pl,at:0)
        saveCustomLists()
        notify(initial != nil ? "已创建「\(title)」并加入歌曲" : "已创建歌单「\(title)」")
        return pl
    }
    func addTrack(_ t:Track,toCustomList id:String){
        guard let idx=customLists.firstIndex(where:{$0.id==id}) else{return}
        if customLists[idx].tracks.contains(where:{$0.key==t.key}){
            notify("该歌曲已在「\(customLists[idx].name)」中")
            return
        }
        customLists[idx].tracks.insert(t,at:0)
        saveCustomLists()
        notify("已加入歌单「\(customLists[idx].name)」")
    }
    func removeTrack(_ t:Track,fromCustomList id:String){
        guard let idx=customLists.firstIndex(where:{$0.id==id}) else{return}
        customLists[idx].tracks.removeAll{$0.key==t.key}
        saveCustomLists()
    }
    func deleteCustomList(_ id:String){
        customLists.removeAll{$0.id==id}
        saveCustomLists()
        notify("已删除本机歌单")
    }
    func save(_ items:[Track],_ key:String){if !catalog.check{prefs.set(try? JSONEncoder().encode(items),forKey:key)}}
    func saveMixes(_ items:[Mix],_ key:String){if !catalog.check{prefs.set(try? JSONEncoder().encode(items),forKey:key)}}
    func isMixSaved(_ m:Mix)->Bool{savedMixes.contains{$0.key==m.key}}
    func toggleSaveMix(_ m:Mix){
        if isMixSaved(m){savedMixes.removeAll{$0.key==m.key};notify("已取消收藏歌单")}
        else{savedMixes.insert(m,at:0);notify("已收藏到「我的歌单」")}
        saveMixes(savedMixes,"savedMixes")
    }
    func toggleLike(_ t:Track) {
        if likes.contains(where:{$0.key==t.key}){likes.removeAll{$0.key==t.key}}
        else{likes.insert(t,at:0)}
        save(likes,"likes")
    }
    func notify(_ message:String){
        prompt=message;toastID+=1
        let id=toastID
        Task{try? await Task.sleep(for:.seconds(5));if id==toastID{prompt=""}}
    }
    func go(_ p:Page,_ s:Service?=nil,remember:Bool=true){
        guard p != page || s != filter else{refresh(force:true);return}
        if remember{previous=Array((previous+[(page,filter)]).suffix(24))}
        if p == .appleWeb{
            if playing || preparing{toggle()}
            appleWeb.open()
        }
        page=p;filter=s
        if case .search(let q)=p{query=q}else{query=""}
        refresh()
    }
    func back(){if let (p,s)=previous.popLast(){go(p,s,remember:false)}}
    func search(){
        let q=query.trimmingCharacters(in:.whitespacesAndNewlines)
        guard !q.isEmpty else{go(.home);return}
        go(.search(q),page == .home || page.op=="search" ? filter : nil)
    }
    func refresh(force:Bool=false,append:Bool=false){
        generation+=1
        let g=generation,key=cacheKey
        if !append {loaders=[];errors=[:];results=[:];offsets=[:]}
        guard let op=page.op,!needsPlugin else{return}
        if case .list(let m)=page,m.id.hasPrefix("local:"){return}
        if !force,!append,let (data,date)=cached[key],Date().timeIntervalSince(date)<300{
            results=data;return
        }
        let argument=page.arg
        var targets=order
        if op=="mine"{targets=targets.filter{$0.hasMine && isReady($0)}}
        if op=="daily"{targets=targets.filter{$0.hasDaily && isReady($0)}}
        if append {targets=targets.filter{results[$0]?.more==true}}
        loaders=Set(targets)
        for s in targets {
            let arg=s == .huawei && op=="home" ? featuredArtist : argument
            let cursor=append ? (results[s]?.cursor ?? "") : ""
            let offset=append ? (offsets[s] ?? 0)+((op=="playlist" || op=="artist") ? 50:30) : 0
            Task{
                do{
                    var r:Reply
                    do {
                        r=try await catalog.request(s,op,arg,offset:offset,cursor:cursor)
                    }catch {
                        guard op=="home" || op=="search" else{throw error}
                        try await Task.sleep(for:.milliseconds(900))
                        guard g==generation else{return}
                        r=try await catalog.request(s,op,arg,offset:offset,cursor:cursor)
                    }
                    guard g==generation else{return}
                    if append {
                        let old=results[s]?.tracks ?? []
                        r.tracks=unique(old+(r.tracks ?? []),\.key)
                        if r.playlists == nil { r.playlists = results[s]?.playlists }
                        if r.artists == nil { r.artists = results[s]?.artists }
                        if old.count==r.tracks?.count {r.more=false}
                    }
                    results[s]=r;offsets[s]=offset;errors[s]=nil
                }catch{if g==generation{errors[s]=error.localizedDescription}}
                if g==generation {
                    loaders.remove(s)
                    if loaders.isEmpty && errors.isEmpty && !append && op=="home" {cached[key]=(results,Date())}
                }
            }
        }
    }
    func login(_ s:Service){
        if s == .huawei{
            if !huaweiEnabled{pendingPlay=nil;go(.home,.huawei);return}
            authorizeHuawei();return
        }
        if s.qr {signIn=s;return}
        if s == .apple {
            if !AppleCatalog.enabled{openApple();return}
            Task{do{try await AppleCatalog.login();accounts[s]=Profile(nickname:"系统账号");cached.removeAll();refresh(force:true)}
                 catch{notify(error.localizedDescription)}}
        }
    }
    func signedIn(_ s:Service,_ p:Profile) {
        accounts[s]=p;signIn=nil;cached.removeAll()
        notify(s.name+" · 登录成功")
        refresh(force:true)
        if let (t,list)=pendingPlay,t.source==s {pendingPlay=nil;play(t,list)}
    }
    func dismissLogin(){pendingPlay=nil;signIn=nil}
    func disconnect(_ s:Service){
        if s == .huawei{
            guard !huaweiBusy else{return}
            huaweiBusy=true
            if current?.source == .huawei{stop();current=nil}
        }
        Task{
            defer{if s == .huawei{huaweiBusy=false}}
            do{
                _=try await catalog.request(s,"logout")
                if current?.source==s{stop();current=nil}
                accounts[s]=nil;if filter==s{filter=nil};cached.removeAll();refresh(force:true)
            }catch{notify(error.localizedDescription)}
        }
    }
    func add(_ t:Track) {
        guard t.source != .apple || AppleCatalog.authorized else{notify("此曲目暂时仅供查找");return}
        if !queue.contains(where:{$0.key==t.key}){queue.append(t);notify("已加入播放队列")}else{notify("已在播放队列中")}
    }
    func playAll(){
        guard let t=usableTracks.first ?? tracks.first(where:{$0.source != .apple || AppleCatalog.enabled}) else{return}
        play(t,tracks)
    }
    func play(_ t:Track,_ list:[Track]){
        if t.source == .bilibili && biliVideoMode {
            openBiliVideo(t);return
        }
        playAudioOnly(t,list)
    }
    func playAudioOnly(_ t:Track,_ list:[Track]){
        if t.source == .apple && !AppleCatalog.enabled{
            openApple(AppleWeb.target(t));return
        }
        guard isReady(t.source) else{
            if t.source == .huawei && huaweiBusy {return}
            if t.source == .kuwo {kuwoEnabled=true;playAudioOnly(t,list);return}
            if t.source != .apple {pendingPlay=(t,list);login(t.source)}else{login(t.source)}
            return
        }
        appleWeb.pause()
        biliWeb.pause()
        let shouldQuickFade = mixMode != .off && playing && !isApple && current != nil
        stop(quickFade:shouldQuickFade)
        let id=playID
        current=t;queue=unique(list.filter{isReady($0.source) && ($0.source != .apple || AppleCatalog.authorized)},\.key)
        if !queue.contains(where:{$0.key==t.key}){queue.insert(t,at:0)}
        preparing=true;time=0;duration=t.duration ?? 0;level=""
        Task{
            do{
                if t.source == .apple{
                    let song=try await AppleCatalog.prepare(t.id)
                    guard playID==id else{return}
                    apple.queue=[song]
                    try await apple.play()
                    guard playID==id else{return}
                    level="MusicKit"
                }else{
                    var playTarget=t
                    if t.source == .bilibili, !t.id.contains(":"), (t.duration ?? 0) >= 600 {
                        if let parts=try? await catalog.request(.bilibili,"playlist","bvid:\(t.id)").tracks,
                           parts.count > 1 {
                            guard playID==id else{return}
                            playTarget=parts[0]
                            queue=parts
                            current=playTarget
                            duration=playTarget.duration ?? 0
                            notify("已展开 B 站合集共 \(parts.count) 首分 P，可在队列切换任意曲目")
                        }
                    }
                    let resolved=try await resolvePlayable(playTarget,quality:quality)
                    guard playID==id else{return}
                    if resolved.switched {
                        let replaced=resolved.track
                        if let idx=queue.firstIndex(where:{$0.key==t.key}){queue[idx]=replaced}
                        current=replaced
                        if let d=replaced.duration,d>0{duration=d}
                        notify("\(t.source.short)无法播放，已自动切换至 \(replaced.source.short)")
                    }
                    level=resolved.level
                    beginAudio(resolved.url,id,source:resolved.track.source)
                }
                playing=true;preparing=false
            }catch{
                guard playID==id else{return}
                preparing=false;playing=false;notify(error.localizedDescription)
                if error.localizedDescription.contains("登录"){accounts[t.source]=nil}
            }
        }
    }
    private struct ResolvedStream {
        let track:Track
        let url:URL
        let level:String
        let switched:Bool
    }
    private static func normText(_ s:String)->String {
        let simp=s.applyingTransform(StringTransform("Hant-Hans"),reverse:false) ?? s
        let folded=simp.folding(options:[.caseInsensitive,.diacriticInsensitive,.widthInsensitive],locale:.current)
        return String(folded.unicodeScalars.filter{CharacterSet.alphanumerics.contains($0)})
    }
    private static func stripMeta(_ title:String)->String {
        var s=title
        for (l,r) in [("(",")"),("（","）"),("[","]"),("【","】")] {
            while let a=s.range(of:l),let b=s.range(of:r,range:a.upperBound..<s.endIndex){
                s.removeSubrange(a.lowerBound..<b.upperBound)
            }
        }
        return s.trimmingCharacters(in:.whitespacesAndNewlines)
    }
    private static func matchScore(origin:Track,candidate:Track)->Int {
        let oTitle=normText(origin.title), cTitle=normText(candidate.title)
        let oBase=normText(stripMeta(origin.title)), cBase=normText(stripMeta(candidate.title))
        guard !oBase.isEmpty,!cBase.isEmpty else{return 0}
        var score=0
        if oTitle==cTitle {score+=60}
        else if oBase==cBase {score+=52}
        else if cBase.contains(oBase) || oBase.contains(cBase) {score+=24}
        else {return 0}

        // Strict original-artist verification: never let a random cover artist replace the original singer.
        let oArt=normText(origin.artist), cArt=normText(candidate.artist)
        let oParts=origin.artist.components(separatedBy:CharacterSet(charactersIn:"/&、,，")).map(normText).filter{!$0.isEmpty}
        let cParts=candidate.artist.components(separatedBy:CharacterSet(charactersIn:"/&、,，")).map(normText).filter{!$0.isEmpty}
        if !oArt.isEmpty && !oArt.contains("未知") {
            if cArt.isEmpty {return 0}
            if oArt==cArt {
                score+=55
            } else if !oParts.isEmpty && oParts.allSatisfy({op in cParts.contains(where:{$0==op})}) {
                score+=50
            } else if let primary=oParts.first, cParts.contains(where:{$0==primary}) {
                score+=42
            } else if let primary=oParts.first, primary.count>=2, cArt.contains(primary) {
                score+=32
            } else {
                // Wrong artist (likely a cover) -> hard reject!
                return 0
            }
        }

        // Strongly penalize covers, live versions, remixes, instrumentals, or fan edits unless the origin requested them.
        let lowOrig=(origin.title+" "+origin.artist+" "+(origin.album ?? "")).lowercased()
        let lowCand=(candidate.title+" "+candidate.artist+" "+(candidate.album ?? "")).lowercased()
        let coverTags=["翻唱","cover","remix","dj","伴奏","纯音乐","片段","铃声","女声版","男声版","烟嗓","戏腔","吉他版","钢琴版","唢呐","变速","加速","降调","0.8x","1.2x","版)"]
        for tag in coverTags {
            if lowCand.contains(tag) && !lowOrig.contains(tag) {return 0}
        }
        let liveTags=["live","现场","演唱会","音乐节","舞台"]
        for tag in liveTags {
            if lowCand.contains(tag) && !lowOrig.contains(tag) {score-=32}
        }
        if let od=origin.duration,let cd=candidate.duration,od>30,cd>30 {
            let diff=abs(od-cd)
            if diff<=6 {score+=15}
            else if diff<=15 {score+=6}
            else if diff>45 {score-=25}
        }
        return score
    }
    private func resolvePlayable(_ t:Track,quality:String)async throws->ResolvedStream {
        do{
            let r=try await catalog.request(t.source,"play",t.id,quality:quality,track:t)
            guard let u=r.url.flatMap(URL.init),u.scheme=="https" else{throw Problem("平台未返回播放地址")}
            let lvl=["lossless":"无损","standard":"标准","exhigh":"极高","higher":"较高"][r.level ?? ""] ?? ""
            return ResolvedStream(track:t,url:u,level:lvl,switched:false)
        }catch let primaryError{
            let others:[Service]=[.huawei,.qq,.netease,.kugou,.kuwo,.bilibili].filter{s in
                s != t.source && isReady(s)
            }
            guard !others.isEmpty else{throw primaryError}
            let baseTitle=Self.stripMeta(t.title)
            let primaryArtist=t.artist.components(separatedBy:CharacterSet(charactersIn:"/&、,，")).first?.trimmingCharacters(in:.whitespaces) ?? t.artist
            let keyword=(baseTitle.isEmpty ? t.title : baseTitle)+(primaryArtist.isEmpty ? "" : " "+primaryArtist)
            var scored=[(score:Int,prio:Int,track:Track)]()
            let priority:[Service:Int]=[.huawei:6,.qq:5,.netease:4,.kugou:3,.kuwo:2,.bilibili:1]
            await withTaskGroup(of:(Service,[Track]).self){group in
                for s in others {
                    group.addTask{
                        let list=(try? await self.catalog.request(s,"search",keyword).tracks) ?? []
                        return (s,list)
                    }
                }
                for await (s,list) in group {
                    var picked=[(Int,Track)]()
                    for cand in list.prefix(15) {
                        let sc=Self.matchScore(origin:t,candidate:cand)
                        if sc>=65 {picked.append((sc,cand))}
                    }
                    picked.sort{$0.0>$1.0}
                    for item in picked.prefix(2) {
                        scored.append((item.0, priority[s] ?? 0, item.1))
                    }
                }
            }
            // Global best-original-first ranking: highest matchScore wins across ALL platforms (studio original beats live/alt).
            scored.sort{ a, b in
                if a.score != b.score {return a.score > b.score}
                return a.prio > b.prio
            }
            for item in scored {
                let cand=item.track
                if let r=try? await catalog.request(cand.source,"play",cand.id,quality:quality,track:cand),
                   let u=r.url.flatMap(URL.init),u.scheme=="https" {
                    let lvl=["lossless":"无损","standard":"标准","exhigh":"极高","higher":"较高"][r.level ?? ""] ?? ""
                    var merged=cand
                    if merged.cover == nil {merged.cover=t.cover}
                    if merged.duration == nil {merged.duration=t.duration}
                    return ResolvedStream(track:merged,url:u,level:lvl,switched:true)
                }
            }
            throw primaryError
        }
    }
    func adjustLyricOffset(_ delta:Double) {
        let next = max(-30.0, min(30.0, ((lyricOffset + delta) * 10).rounded() / 10))
        lyricOffset = next
        if let k = current?.key {
            if abs(next) < 0.05 { lyricOffsets.removeValue(forKey:k) }
            else { lyricOffsets[k] = next }
            prefs.set(lyricOffsets, forKey:"lyric-offsets-v1")
        }
    }
    func resetLyricOffset() {
        lyricOffset = 0
        if let k = current?.key {
            lyricOffsets.removeValue(forKey:k)
            prefs.set(lyricOffsets, forKey:"lyric-offsets-v1")
        }
    }
    private static func parseBiliMeta(_ raw:String) -> (title:String, artist:String?) {
        var s = raw.trimmingCharacters(in:.whitespacesAndNewlines)
        var detectedArtist:String?

        // Strip bracketed metadata 【...】 [...] (...) （...）
        s = s.replacingOccurrences(of:#"[\[\(（【][^\]\)）】]*[\]\)）】]"#, with:" ", options:.regularExpression)

        // Repeatedly strip leading track/part prefixes: "P3 ", "003. ", "03、", "第3首 "
        let prefixPattern = #"^\s*(?:第\s*\d+\s*[首集期话][\s._、:-]*|[Pp]\d+[\s._、:-]*|\d{1,3}[\s._、:-]+)"#
        for _ in 0..<4 {
            let next = s.replacingOccurrences(of:prefixPattern, with:"", options:.regularExpression)
            if next == s { break }
            s = next
        }

        // Strip common video noise words
        for noise in ["无损音质","高音质","动态歌词","歌词版","纯享版","完整版","官方MV","官方","Hi-Res","FLAC","4K","1080P","60帧","MV","mv","Live","live","现场版","合集","精选","100首","50首","纯享","歌词"] {
            s = s.replacingOccurrences(of:noise, with:" ")
        }

        // If 《歌名》 is present, prefer inside guillemets as title and remainder as artist hint
        if let r1 = s.range(of:"《"), let r2 = s.range(of:"》", range:r1.upperBound..<s.endIndex) {
            let inner = String(s[r1.upperBound..<r2.lowerBound]).trimmingCharacters(in:.whitespacesAndNewlines)
            var outside = s
            outside.removeSubrange(r1.lowerBound..<r2.upperBound)
            outside = outside.replacingOccurrences(of:#"[\s/_|·•—–-]+"#, with:" ", options:.regularExpression)
                .trimmingCharacters(in:.whitespacesAndNewlines)
            if !inner.isEmpty {
                return (inner, outside.isEmpty ? nil : outside)
            }
        }

        // Split on common "歌名 - 歌手" or "歌手 - 歌名" separators
        let parts = s.replacingOccurrences(of:#"[–—|]+"#, with:"-", options:.regularExpression)
            .components(separatedBy:"-")
            .map { $0.trimmingCharacters(in:.whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
        if parts.count >= 2 {
            // Usually parts[0] is title, parts[1] is artist (e.g. "稻香-周杰伦")
            let p0 = parts[0].replacingOccurrences(of:#"\s+"#, with:" ", options:.regularExpression)
            let p1 = parts[1].replacingOccurrences(of:#"\s+"#, with:" ", options:.regularExpression)
            detectedArtist = p1
            return (p0, detectedArtist)
        }

        s = s.replacingOccurrences(of:#"[\s/_|·•—–-]+"#, with:" ", options:.regularExpression)
            .trimmingCharacters(in:.whitespacesAndNewlines)
        return (s.isEmpty ? raw : s, detectedArtist)
    }
    private static func cleanBiliTitle(_ raw:String) -> String {
        parseBiliMeta(raw).title
    }
    private static func scoreBiliLyricCandidate(origin:Track, parsedTitle:String, parsedArtist:String?, candidate:Track) -> Int {
        let tNorm = { (v:String) in v.lowercased().filter { $0.isLetter || $0.isNumber } }
        let ct = tNorm(parsedTitle)
        let ca = parsedArtist.map(tNorm) ?? ""
        let candT = tNorm(stripMeta(candidate.title))
        let candArtistRaw = (candidate.artist.components(separatedBy:CharacterSet(charactersIn:"/&、,，")).first ?? candidate.artist)
            .trimmingCharacters(in:.whitespacesAndNewlines)
        let candA = tNorm(candArtistRaw)
        guard !ct.isEmpty, !candT.isEmpty else { return 0 }

        // Support both "歌名-歌手" and reversed "歌手-歌名"
        var score = 0
        if ct == candT {
            score += 100
        } else if !ca.isEmpty && ca == candT {
            score += 95
        } else if candT.count >= 2 && ct.count >= 2 {
            let shorter = min(ct.count, candT.count)
            let longer = max(ct.count, candT.count)
            if (ct.contains(candT) || candT.contains(ct)) && Double(shorter) / Double(longer) >= 0.6 {
                score += 55
            } else {
                return 0
            }
        } else {
            return 0
        }

        // Artist match against parsed artist, reversed title slot, or album/title context
        let context = tNorm((origin.title) + " " + (origin.album ?? ""))
        if !candA.isEmpty {
            if (!ca.isEmpty && (ca == candA || ca.contains(candA) || candA.contains(ca))) ||
               (ct == candA) {
                score += 45
            } else if candA.count >= 2 && context.contains(candA) {
                score += 25
            } else if !ca.isEmpty {
                // Artist explicitly specified in B站 title and does NOT match candidate
                score -= 50
            }
        }

        // Duration similarity check
        if let d1 = origin.duration, let d2 = candidate.duration, d1 > 20, d2 > 20 {
            let diff = abs(d1 - d2)
            if diff <= 5 { score += 30 }
            else if diff <= 15 { score += 15 }
            else if diff > 35 { score -= 40 }
        }

        // Prefer studio versions over covers/DJ/remix
        let lowerCand = candidate.title.lowercased()
        let lowerOrig = origin.title.lowercased()
        for bad in ["dj","remix","翻唱","伴奏","纯音乐","live","铃声","cover","卡拉ok"] {
            if lowerCand.contains(bad) && !lowerOrig.contains(bad) { score -= 45 }
        }
        return score
    }
    func manualMatchLyrics(keyword:String) {
        let kw = keyword.trimmingCharacters(in:.whitespacesAndNewlines)
        guard !kw.isEmpty, let t = current else { return }
        let key = t.key
        lyricsTask?.cancel()
        lyricsLoading = true
        lyricsTask = Task {
            defer { if self.current?.key == key { self.lyricsLoading = false } }
            for alt in [Service.netease, .qq] {
                if let hits = try? await catalog.request(alt, "search", kw).tracks, !hits.isEmpty {
                    for cand in hits.prefix(5) {
                        if let found = try? await catalog.request(alt, "lyrics", cand.id, track:cand).lyrics, !found.isEmpty {
                            guard !Task.isCancelled else { return }
                            lyricsCache[key] = found
                            if self.current?.key == key {
                                self.lyrics = found
                                self.notify("已匹配歌词：\(cand.title) - \(cand.artist)")
                            }
                            return
                        }
                    }
                }
            }
            if self.current?.key == key { self.notify("未找到“\(kw)”的同步歌词，试试只输入歌名") }
        }
    }
    func loadLyrics(for t:Track){
        lyricsTask?.cancel()
        lyricOffset = lyricOffsets[t.key] ?? 0.0
        if let cached=lyricsCache[t.key]{lyrics=cached;lyricsLoading=false;return}
        lyrics=[];lyricsLoading=true
        guard t.source != .apple else{lyricsLoading=false;return}
        let key=t.key
        lyricsTask=Task{
            defer{if self.current?.key==key{self.lyricsLoading=false}}
            do{
                var lines=(try? await catalog.request(t.source,"lyrics",t.id,track:t).lyrics) ?? []
                try Task.checkCancellation()
                // Smart Bilibili title-based lyric matching (parses P3 / 003. / 歌名-歌手 accurately, ignores UP主 name)
                if t.source == .bilibili && lines.isEmpty {
                    let parsed = Self.parseBiliMeta(t.title)
                    let albumClean = Self.cleanBiliTitle(t.album ?? "")
                    var queries = [String]()
                    if let artist = parsed.artist, !artist.isEmpty {
                        queries.append("\(parsed.title) \(artist)")
                    } else if !albumClean.isEmpty && albumClean != parsed.title && parsed.title.count <= 6 {
                        queries.append("\(parsed.title) \(String(albumClean.prefix(8)))")
                    }
                    queries.append(parsed.title)

                    var bestGlobal:[(score:Int, service:Service, track:Track)] = []
                    for q in queries {
                        for alt in [Service.netease, .qq] {
                            if let hits = try? await catalog.request(alt, "search", q).tracks, !hits.isEmpty {
                                let ranked = hits.prefix(15)
                                    .map { (score:Self.scoreBiliLyricCandidate(origin:t, parsedTitle:parsed.title, parsedArtist:parsed.artist, candidate:$0), service:alt, track:$0) }
                                    .filter { $0.score >= 70 }
                                bestGlobal.append(contentsOf:ranked)
                            }
                        }
                        if bestGlobal.contains(where:{ $0.score >= 130 }) { break }
                    }
                    // Optional AI fallback: only triggered when enabled AND rule-based parser didn't find a confident match
                    if aiConfig.isReady && !bestGlobal.contains(where:{ $0.score >= 120 }),
                       let aiParsed = await AIAssistant.parseBiliTrack(title:t.title, album:t.album, config:aiConfig) {
                        let aiQ = [aiParsed.title, aiParsed.artist ?? ""].filter{ !$0.isEmpty }.joined(separator:" ")
                        for alt in [Service.netease, .qq] {
                            if let hits = try? await catalog.request(alt, "search", aiQ).tracks, !hits.isEmpty {
                                let ranked = hits.prefix(15)
                                    .map { (score:Self.scoreBiliLyricCandidate(origin:t, parsedTitle:aiParsed.title, parsedArtist:aiParsed.artist, candidate:$0), service:alt, track:$0) }
                                    .filter { $0.score >= 65 }
                                bestGlobal.append(contentsOf:ranked)
                            }
                        }
                    }
                    bestGlobal.sort { lhs, rhs in
                        if lhs.score != rhs.score { return lhs.score > rhs.score }
                        return lhs.service == .netease && rhs.service != .netease
                    }
                    for item in bestGlobal.prefix(4) {
                        if let altLines = try? await catalog.request(item.service, "lyrics", item.track.id, track:item.track).lyrics,
                           !altLines.isEmpty {
                            lines = altLines
                            break
                        }
                    }
                }
                // If primary platform returned no lyrics, gracefully fetch synced lyrics from NetEase or QQ.
                // Also, if primary platform only returned line-level LRC without per-word KTV timestamps,
                // try enriching with NetEase official YRC when an exact studio match (same song + duration within 2.5s) exists.
                let hasWords = lines.contains { !($0.words ?? []).isEmpty }
                if t.source != .bilibili && (lines.isEmpty || (!hasWords && t.source != .netease)) {
                    let baseTitle=Self.stripMeta(t.title)
                    let firstArtist=t.artist.components(separatedBy:CharacterSet(charactersIn:"/&、,，")).first?.trimmingCharacters(in:.whitespaces) ?? t.artist
                    let kw=(baseTitle.isEmpty ? t.title : baseTitle)+" "+firstArtist
                    let targets:[Service] = lines.isEmpty ? [.netease, .qq] : [.netease]
                    for alt in targets where alt != t.source {
                        if let hits=try? await catalog.request(alt,"search",kw).tracks {
                            let minScore = lines.isEmpty ? 40 : 80
                            if let best=hits.prefix(10).map({(Self.matchScore(origin:t,candidate:$0),$0)}).filter({$0.0>=minScore}).max(by:{$0.0<$1.0})?.1 {
                                let durOK:Bool = {
                                    guard !lines.isEmpty, let d1=t.duration, let d2=best.duration, d1>30, d2>30 else { return true }
                                    return abs(d1 - d2) <= 2.5
                                }()
                                if durOK,
                                   let altLines=try? await catalog.request(alt,"lyrics",best.id,track:best).lyrics,
                                   !altLines.isEmpty {
                                    if lines.isEmpty || altLines.contains(where:{ !($0.words ?? []).isEmpty }) {
                                        lines=altLines
                                        break
                                    }
                                }
                            }
                        }
                    }
                }
                try Task.checkCancellation()
                if !lines.isEmpty{lyricsCache[key]=lines}
                if self.current?.key==key{self.lyrics=lines}
            }catch{
                if self.current?.key==key{self.lyrics=[]}
            }
        }
    }
    private func assetOptions(for source:Service)->[String:Any]{
        var opts:[String:Any]=[AVURLAssetPreferPreciseDurationAndTimingKey:true]
        if source == .bilibili {
            opts["AVURLAssetHTTPHeaderFieldsKey"]=[
                "Referer":"https://www.bilibili.com/",
                "User-Agent":"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"
            ]
        }
        return opts
    }
    func beginAudio(_ u:URL,_ id:Int,source:Service = .netease){
        currentURL=u
        if let t=current{loadLyrics(for:t)}
        let asset=AVURLAsset(url:u,options:assetOptions(for:source))
        let item=AVPlayerItem(asset:asset)
        player.replaceCurrentItem(with:item)
        player.volume=Float(volume)
        endToken=NotificationCenter.default.addObserver(forName:.AVPlayerItemDidPlayToEndTime,object:item,queue:.main){[weak self] _ in
            Task{@MainActor in if let self,self.playID==id{self.finished()}}
        }
        player.play()
    }
    #if QA
    func checkAudio(_ u:URL) {
        stop()
        current=Track(id:"silent",source:.netease,title:"静音测试",artist:"QA")
        beginAudio(u,playID)
        playing=true
    }
    #endif
    private func cancelPrefetch(){
        prefetchTask?.cancel();prefetchTask=nil;prefetchKey=nil
        standbyPlayer?.pause();standbyPlayer?.replaceCurrentItem(with:nil);standbyPlayer=nil
        prefetched=nil
    }
    private func cancelCrossfade(){
        mixTimer?.invalidate();mixTimer=nil
        outgoingPlayer?.pause();outgoingPlayer?.replaceCurrentItem(with:nil);outgoingPlayer=nil
        crossfadeActive=false;mixingBadge=""
        player.volume=Float(volume)
    }
    private func fadeOutQuickly(_ old:AVPlayer){
        cancelCrossfade()
        outgoingPlayer=old
        let startVol=old.volume
        let start=Date(), dur=0.32
        mixTimer=Timer.scheduledTimer(withTimeInterval:1.0/30.0,repeats:true){[weak self] t in
            Task{@MainActor in
                guard let self else{t.invalidate();return}
                let p=min(1.0,Date().timeIntervalSince(start)/dur)
                self.outgoingPlayer?.volume=startVol*Float(1.0-p)
                if p>=1.0{
                    t.invalidate();self.mixTimer=nil
                    self.outgoingPlayer?.pause();self.outgoingPlayer?.replaceCurrentItem(with:nil);self.outgoingPlayer=nil
                }
            }
        }
    }
    func stop(quickFade:Bool=false){
        playID+=1;preparing=false;playing=false;started=false
        cancelPrefetch()
        if isApple && AppleCatalog.authorized {apple.stop()}
        if let token=endToken{NotificationCenter.default.removeObserver(token);endToken=nil}
        currentURL=nil
        if quickFade{
            let old=player
            player=AVPlayer()
            player.volume=Float(volume)
            fadeOutQuickly(old)
        }else{
            cancelCrossfade()
            player.pause();player.replaceCurrentItem(with:nil)
        }
    }
    func toggle(){
        if !playing{appleWeb.pause()}
        guard let t=current else{playAll();return}
        if preparing{stop();return}
        if isApple {
            if playing{apple.pause();playing=false}
            else if started {Task{do{try await apple.play();playing=true}catch{notify(error.localizedDescription)}}}
            else{play(t,queue)}
        } else if let item=player.currentItem,item.status != .failed {
            if playing{cancelCrossfade();player.pause()}else{player.play()};playing.toggle()
        }else{play(t,queue)}
    }
    func seek(_ t:Double){
        if isApple && AppleCatalog.authorized{apple.playbackTime=t}
        else{
            cancelCrossfade()
            player.seek(to:CMTime(seconds:t,preferredTimescale:600),toleranceBefore:.zero,toleranceAfter:.zero)
        }
        time=t
    }
    private func nextQueueTrack()->Track?{
        guard !queue.isEmpty else{return nil}
        let i=queue.firstIndex{$0.key==current?.key} ?? -1
        var j=(i+1)%queue.count
        if shuffle,queue.count>1 {j=(i+Int.random(in:1..<queue.count))%queue.count}
        let candidate=queue[j]
        guard candidate.key != current?.key, candidate.source != .apple, isReady(candidate.source) else{return nil}
        return candidate
    }
    private func maybePrefetch(for t:Track,id:Int){
        guard prefetchKey != t.key, prefetched == nil, !crossfadeActive else{return}
        guard let next=nextQueueTrack() else{return}
        prefetchKey=t.key
        let mode=mixMode, outURL=currentURL, outDur=duration, q=quality
        prefetchTask=Task{
            do{
                let resolved=try await resolvePlayable(next,quality:q)
                try Task.checkCancellation()
                guard playID==id else{return}
                let nextURL=resolved.url
                let nextLevel=resolved.level
                let nextTrack=resolved.track
                let nextAsset=AVURLAsset(url:nextURL,options:assetOptions(for:nextTrack.source))
                let standby=AVPlayer(playerItem:AVPlayerItem(asset:nextAsset))
                standby.automaticallyWaitsToMinimizeStalling=false
                standby.volume=0
                self.standbyPlayer=standby

                let plan:MixPlan
                if mode == .smart && nextTrack.source != .bilibili && t.source != .bilibili {
                    async let introCue = AudioAnalyzer.analyzeIntro(nextURL)
                    async let outroSec:Double? = outURL != nil ? AudioAnalyzer.analyzeOutro(outURL!) : nil
                    let (cue, outFade) = await (introCue, outroSec)
                    try Task.checkCancellation()
                    plan = AudioAnalyzer.buildPlan(mode:.smart, outgoingOutro:outFade, outgoingDuration:outDur, incoming:cue)
                }else{
                    plan = AudioAnalyzer.buildPlan(mode:.standard, outgoingOutro:nil, outgoingDuration:outDur, incoming:TrackCue())
                }
                guard playID==id else{standby.pause();standby.replaceCurrentItem(with:nil);return}
                if plan.cueIn > 0.1 {
                    await standby.seek(to:CMTime(seconds:plan.cueIn,preferredTimescale:600))
                }
                guard playID==id else{standby.pause();standby.replaceCurrentItem(with:nil);return}
                self.prefetched=Prefetched(originalKey:next.key,track:nextTrack,url:nextURL,level:nextLevel,player:standby,plan:plan)
            }catch{}
        }
    }
    private func performCrossfade(_ next:Prefetched){
        cancelCrossfade()
        playID+=1
        let id=playID
        if let token=endToken{NotificationCenter.default.removeObserver(token);endToken=nil}

        let oldPlayer=player
        outgoingPlayer=oldPlayer
        player=next.player
        standbyPlayer=nil
        prefetched=nil
        prefetchKey=nil
        prefetchTask=nil

        if next.track.key != next.originalKey, let idx=queue.firstIndex(where:{$0.key==next.originalKey}){
            queue[idx]=next.track
        }
        current=next.track
        loadLyrics(for:next.track)
        currentURL=next.url
        level=next.level
        duration=next.track.duration ?? 0
        time=next.plan.cueIn
        started=true
        playing=true
        preparing=false
        crossfadeActive=true
        mixingBadge=next.plan.summary

        recent.removeAll{$0.key==next.track.key}
        recent.insert(next.track,at:0)
        if recent.count>150{recent=Array(recent.prefix(150))}
        save(recent,"recent")

        if let item=player.currentItem {
            endToken=NotificationCenter.default.addObserver(forName:.AVPlayerItemDidPlayToEndTime,object:item,queue:.main){[weak self] _ in
                Task{@MainActor in if let self,self.playID==id{self.finished()}}
            }
        }

        player.volume=0
        player.play()
        let fadeDur=max(0.8,next.plan.duration)
        let start=Date()
        mixTimer=Timer.scheduledTimer(withTimeInterval:1.0/30.0,repeats:true){[weak self] timer in
            Task{@MainActor in
                guard let self, self.playID==id else{timer.invalidate();return}
                let p=min(1.0,Date().timeIntervalSince(start)/fadeDur)
                let s=p*p*(3.0-2.0*p)
                let outGain=cos(s * .pi / 2.0)
                let inGain=sin(s * .pi / 2.0)
                self.outgoingPlayer?.volume=Float(outGain * self.volume)
                self.player.volume=Float(inGain * self.volume)
                if p>=1.0{
                    timer.invalidate();self.mixTimer=nil
                    self.outgoingPlayer?.pause();self.outgoingPlayer?.replaceCurrentItem(with:nil);self.outgoingPlayer=nil
                    self.player.volume=Float(self.volume)
                    self.crossfadeActive=false
                    self.mixingBadge=""
                }
            }
        }
    }
    func skip(_ step:Int){
        guard !queue.isEmpty else{return}
        let i=queue.firstIndex{$0.key==current?.key} ?? (step>0 ? -1:0)
        var j=(i+step+queue.count)%queue.count
        if shuffle,queue.count>1,step>0 {j=(i+Int.random(in:1..<queue.count))%queue.count}
        play(queue[j],queue)
    }
    private func finished(){if repeatOne,let t=current{play(t,queue)}else{skip(1)}}
    private func update(){
        guard playing,let t=current else{return}
        if !isApple && player.currentItem?.status == .failed{stop();notify("播放失败，请重试、切换音质或检查平台权益");return}
        let pos=isApple ? apple.playbackTime : player.currentTime().seconds
        if !isApple,let item=player.currentItem{
            var best=0.0
            let d=item.duration.seconds
            if d.isFinite,d>0{best=max(best,d)}
            if let range=item.seekableTimeRanges.last?.timeRangeValue{
                let end=CMTimeRangeGetEnd(range).seconds
                if end.isFinite,end>0{best=max(best,end)}
            }
            if best>0{duration=max(best,pos.isFinite ? pos:0)}
            else if pos.isFinite,pos>duration{duration=pos}
        }
        if pos.isFinite{time=min(pos,duration>0 ? duration:pos)}
        if !started && pos>0 {
            started=true
            recent=Array(([t]+recent.filter{$0.key != t.key}).prefix(150))
            save(recent,"recent")
        }
        if syncHistory && !catalog.check && (t.source == .netease || t.source == .huawei) && accounts[t.source] != nil {
            let token="\(playID)-\(t.key)"
            let threshold = duration > 20 ? min(30.0, duration * 0.5) : 15.0
            if reportedPlay != token && pos >= threshold {
                reportedPlay=token
                let secs=max(15, Int(duration > 0 ? duration : pos))
                Task{ _ = try? await catalog.request(t.source,"scrobble",t.id,offset:secs,track:t) }
            }
        }
        if !isApple && mixMode != .off && !repeatOne && duration > 20 && pos.isFinite {
            let remaining = duration - pos
            if remaining <= 20 && remaining > 3 && prefetched == nil {
                maybePrefetch(for:t, id:playID)
            }
            if let next=prefetched, remaining <= next.plan.triggerRemaining, !crossfadeActive {
                performCrossfade(next)
                return
            }
        }
        if isApple && started && apple.state.playbackStatus == .stopped{finished()}
    }
}
