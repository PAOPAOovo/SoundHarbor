import SwiftUI

enum MoodPreset:String,CaseIterable,Identifiable {
    case happy, emo, hype, focus, drive, nostalgia
    var id:String {rawValue}
    var title:String {
        switch self {
        case .happy: "元气开心"
        case .emo: "深夜 emo"
        case .hype: "高燃提神"
        case .focus: "专注放空"
        case .drive: "兜风放松"
        case .nostalgia: "雨天怀旧"
        }
    }
    var subtitle:String {
        switch self {
        case .happy: "明朗轻快 · 甜味律动"
        case .emo: "温柔治愈 · 情绪共鸣"
        case .hype: "热血节拍 · 满血复活"
        case .focus: "静心轻音 · 沉浸效率"
        case .drive: "微风公路 · 舒服摇摆"
        case .nostalgia: "时光老歌 · 经典回味"
        }
    }
    var symbol:String {
        switch self {
        case .happy: "sun.max.fill"
        case .emo: "moon.stars.fill"
        case .hype: "flame.fill"
        case .focus: "cup.and.saucer.fill"
        case .drive: "car.fill"
        case .nostalgia: "cloud.rain.fill"
        }
    }
    var tint:Color {
        switch self {
        case .happy: Color(red:0.95,green:0.55,blue:0.18)
        case .emo: Color(red:0.36,green:0.42,blue:0.86)
        case .hype: Color(red:0.88,green:0.24,blue:0.26)
        case .focus: Color(red:0.14,green:0.62,blue:0.58)
        case .drive: Color(red:0.18,green:0.56,blue:0.92)
        case .nostalgia: Color(red:0.56,green:0.44,blue:0.78)
        }
    }
    var searchTags:[String] {
        switch self {
        case .happy: ["轻快 开心 流行", "甜美 治愈 华语", "City Pop 快乐"]
        case .emo: ["深夜 治愈 抒情", "温柔 伤感 民谣", "安静 夜晚 失眠"]
        case .hype: ["高燃 运动 摇滚", "励志 热血 华语", "节奏 说唱 提神"]
        case .focus: ["学习 专注 纯音乐", "Lo-Fi 轻音乐 钢琴", "咖啡馆 爵士 放松"]
        case .drive: ["开车 兜风 律动", "微醺 R&B 华语", "公路 放松 金曲"]
        case .nostalgia: ["怀旧 经典老歌 华语", "千禧年 经典 情歌", "粤语 经典 老歌"]
        }
    }
    var artistModifier:String {
        switch self {
        case .happy: "轻快"
        case .emo: "抒情"
        case .hype: "燃"
        case .focus: "纯音乐"
        case .drive: "节奏"
        case .nostalgia: "经典"
        }
    }
}

struct TasteProfile {
    let topArtists:[String]
    let recentKeys:Set<String>
    let summary:String

    static func build(likes:[Track], recent:[Track], customLists:[LocalPlaylist]) -> TasteProfile {
        var weights = [String:Double]()
        func add(_ tracks:[Track], weight:Double) {
            for t in tracks {
                let raw = t.artist.components(separatedBy:CharacterSet(charactersIn:"/&、,，")).first?.trimmingCharacters(in:.whitespacesAndNewlines) ?? ""
                guard raw.count >= 2, raw != "UP主", raw != "群星", raw != "Various Artists" else { continue }
                weights[raw, default:0] += weight
            }
        }
        add(likes, weight:3.0)
        for pl in customLists { add(pl.tracks, weight:2.0) }
        add(Array(recent.prefix(40)), weight:1.2)

        let top = weights.sorted { $0.value > $1.value }.prefix(5).map(\.key)
        let recentSet = Set(recent.prefix(25).map(\.key))
        let summary:String
        if top.isEmpty {
            summary = "按全平台高口碑曲库精选 · 收藏或听歌越多越懂你的风格"
        } else {
            summary = "已结合你的听歌品味：" + top.prefix(4).joined(separator:" · ")
        }
        return TasteProfile(topArtists:top, recentKeys:recentSet, summary:summary)
    }

    static func parseCustomMood(_ note:String) -> (label:String, keywords:[String]) {
        let s = note.trimmingCharacters(in:.whitespacesAndNewlines)
        guard !s.isEmpty else { return ("随心漫游", ["华语 精选 好听"]) }
        var kws = [String]()
        let rules:[(triggers:[String], tag:String)] = [
            (["累","加班","疲惫","下班","放松","休息"], "放松 温柔 治愈"),
            (["开心","快乐","高兴","元气","好心情","晴天"], "轻快 开心 流行"),
            (["难过","emo","伤心","失恋","分手","孤单","寂寞","哭","深夜","失眠"], "深夜 抒情 治愈"),
            (["运动","跑步","健身","燃","热血","打鸡血","提神","困"], "高燃 运动 节奏"),
            (["学习","工作","专注","写代码","看书","静心","安静"], "专注 纯音乐 轻音乐"),
            (["下雨","雨天","阴天","怀旧","老歌","回忆","童年"], "雨天 怀旧 经典老歌"),
            (["开车","兜风","旅行","海边","散步"], "兜风 律动 R&B"),
            (["粤语","港乐","香港"], "粤语 经典 港乐"),
            (["欧美","英文","英语"], "欧美 流行 精选"),
            (["民谣","吉他"], "民谣 吉他 温柔"),
            (["摇滚","乐队"], "摇滚 乐队 现场"),
            (["钢琴","纯音乐","轻音乐"], "钢琴 纯音乐 治愈")
        ]
        for r in rules where r.triggers.contains(where:{ s.contains($0) }) {
            kws.append(r.tag)
        }
        if kws.isEmpty { kws.append(s) }
        return (String(s.prefix(16)), kws)
    }
}

struct MoodRadioPage:View {
    @EnvironmentObject var lib:Library
    @State private var selectedMood:MoodPreset = .happy
    @State private var customNote = ""
    @State private var activeLabel = ""

    private var profile:TasteProfile {
        TasteProfile.build(likes:lib.likes, recent:lib.recent, customLists:lib.customLists)
    }

    var body:some View {
        VStack(alignment:.leading,spacing:20) {
            // Header
            HStack(alignment:.bottom,spacing:14) {
                VStack(alignment:.leading,spacing:5) {
                    Text("为你定制 · 跨平台智能选歌")
                        .font(.system(size:12,weight:.semibold))
                        .foregroundStyle(accentInk)
                    Text("今日心情漫游")
                        .font(.system(size:28,weight:.bold))
                        .foregroundStyle(primaryInk)
                    HStack(spacing:6) {
                        Image(systemName:"sparkles").font(.system(size:11.5)).foregroundStyle(accentInk)
                        Text(profile.summary).font(.system(size:12.5)).foregroundStyle(secondaryInk).lineLimit(1)
                    }
                }
                Spacer()
                if !lib.moodTracks.isEmpty {
                    Button {
                        let name = "心情漫游 · " + (activeLabel.isEmpty ? selectedMood.title : activeLabel)
                        let pl = lib.createCustomList(name)
                        for t in lib.moodTracks { lib.addTrack(t, toCustomList:pl.id) }
                    } label: {
                        Label("存为歌单",systemImage:"folder.badge.plus")
                    }.buttonStyle(ActionStyle())

                    Button {
                        lib.play(lib.moodTracks[0], lib.moodTracks)
                    } label: {
                        Label("一键无缝连播",systemImage:"play.fill")
                    }.buttonStyle(ActionStyle(strong:true))
                }
            }

            // 6 Mood Cards Grid
            LazyVGrid(columns:[GridItem(.adaptive(minimum:155,maximum:210),spacing:12)],spacing:12) {
                ForEach(MoodPreset.allCases) { m in
                    let isSel = selectedMood == m && customNote.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty
                    Button {
                        customNote = ""
                        selectedMood = m
                        activeLabel = m.title
                        lib.generateMoodMix(preset:m, customNote:"", profile:profile)
                    } label: {
                        HStack(spacing:11) {
                            ZStack {
                                RoundedRectangle(cornerRadius:10,style:.continuous)
                                    .fill(isSel ? Color.white.opacity(0.22) : m.tint.opacity(0.14))
                                    .frame(width:36,height:36)
                                Image(systemName:m.symbol)
                                    .font(.system(size:16,weight:.semibold))
                                    .foregroundStyle(isSel ? .white : m.tint)
                            }
                            VStack(alignment:.leading,spacing:2) {
                                Text(m.title)
                                    .font(.system(size:13.5,weight:.semibold))
                                    .foregroundStyle(isSel ? .white : primaryInk)
                                    .lineLimit(1)
                                Text(m.subtitle)
                                    .font(.system(size:11))
                                    .foregroundStyle(isSel ? .white.opacity(0.82) : secondaryInk)
                                    .lineLimit(1)
                            }
                            Spacer(minLength:0)
                        }
                        .padding(.horizontal,12).padding(.vertical,11)
                        .background(
                            isSel
                                ? AnyShapeStyle(LinearGradient(colors:[m.tint, m.tint.opacity(0.82)],startPoint:.topLeading,endPoint:.bottomTrailing))
                                : AnyShapeStyle(cardBG),
                            in:RoundedRectangle(cornerRadius:13,style:.continuous)
                        )
                        .overlay(
                            RoundedRectangle(cornerRadius:13,style:.continuous)
                                .stroke(isSel ? Color.clear : subtleBorder,lineWidth:1)
                        )
                        .shadow(color:isSel ? m.tint.opacity(0.28) : .black.opacity(0.03),radius:isSel ? 8 : 4,y:isSel ? 4 : 1)
                        .contentShape(Rectangle())
                    }.buttonStyle(.plain)
                }
            }

            // Free-text Mood Prompt Bar
            HStack(spacing:10) {
                Image(systemName:"text.bubble").font(.system(size:13.5)).foregroundStyle(secondaryInk)
                TextField("也可以直接写一句今天的心情或场景，例如：刚加班完有点累，想听温柔的老歌…",text:$customNote)
                    .textFieldStyle(.plain)
                    .font(.system(size:13))
                    .onSubmit {
                        let clean = customNote.trimmingCharacters(in:.whitespacesAndNewlines)
                        guard !clean.isEmpty else { return }
                        activeLabel = TasteProfile.parseCustomMood(clean).label
                        lib.generateMoodMix(preset:selectedMood, customNote:clean, profile:profile)
                    }
                if !customNote.isEmpty {
                    Button { customNote = "" } label: {
                        Image(systemName:"xmark.circle.fill").font(.system(size:13)).foregroundStyle(secondaryInk)
                    }.buttonStyle(.plain)
                }
                Button {
                    let clean = customNote.trimmingCharacters(in:.whitespacesAndNewlines)
                    activeLabel = clean.isEmpty ? selectedMood.title : TasteProfile.parseCustomMood(clean).label
                    lib.generateMoodMix(preset:selectedMood, customNote:clean, profile:profile)
                } label: {
                    Label(lib.moodTracks.isEmpty ? "生成歌单" : "换一批",systemImage:"arrow.triangle.2.circlepath")
                }.buttonStyle(ActionStyle(strong:false)).disabled(lib.moodLoading)
            }
            .padding(.horizontal,14).padding(.vertical,9)
            .background(cardBG,in:RoundedRectangle(cornerRadius:12,style:.continuous))
            .overlay(RoundedRectangle(cornerRadius:12,style:.continuous).stroke(hairline,lineWidth:1))

            // Track Results
            if lib.moodLoading {
                VStack(spacing:12) {
                    ProgressView().controlSize(.regular)
                    Text("正在结合你的听歌口味与今日心情跨平台挑歌…")
                        .font(.system(size:13.5)).foregroundStyle(secondaryInk)
                }
                .frame(maxWidth:.infinity)
                .padding(.vertical,60)
            } else if lib.moodTracks.isEmpty {
                VStack(spacing:14) {
                    ZStack {
                        Circle().fill(accentSoft).frame(width:58,height:58)
                        Image(systemName:"sparkles").font(.system(size:24,weight:.medium)).foregroundStyle(accentInk)
                    }
                    Text(lib.sources.isEmpty ? "请先在「平台账号」登录至少一个音乐平台" : "点选上方任意心情卡片，1 秒为你生成今日专属歌单")
                        .font(.system(size:13.5)).foregroundStyle(secondaryInk)
                    if lib.sources.isEmpty {
                        Button("前往平台账号") { lib.go(.accounts) }.buttonStyle(ActionStyle(strong:true))
                    }
                }
                .frame(maxWidth:.infinity)
                .padding(.vertical,52)
            } else {
                VStack(alignment:.leading,spacing:8) {
                    HStack(spacing:10) {
                        Text(lib.moodHeadline.isEmpty ? "为你精选的今日歌单" : lib.moodHeadline)
                            .font(.system(size:18,weight:.bold)).foregroundStyle(primaryInk)
                        Text("\(lib.moodTracks.count) 首")
                            .font(.system(size:12,weight:.medium)).foregroundStyle(secondaryInk)
                            .padding(.horizontal,8).padding(.vertical,3)
                            .background(Color.primary.opacity(0.055),in:Capsule())
                        Spacer()
                    }
                    Rectangle().fill(hairline).frame(height:1).padding(.bottom,4)
                    let curKey = lib.current?.key
                    let isPlaying = lib.playing
                    let likedSet = lib.likedKeys
                    LazyVStack(spacing:3) {
                        ForEach(lib.moodTracks, id:\.key) { t in
                            SongRow(t:t, active:t.key==curKey, playing:isPlaying, liked:likedSet.contains(t.key), localPlaylistID:nil, isQueue:false, lib:lib).equatable()
                        }
                    }
                }
            }
        }
        .onAppear {
            if lib.moodTracks.isEmpty && !lib.moodLoading && !lib.sources.isEmpty {
                activeLabel = selectedMood.title
                lib.generateMoodMix(preset:selectedMood, customNote:"", profile:profile)
            }
        }
    }
}
