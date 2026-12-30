import SwiftUI

struct LoginPanel:View {
    @EnvironmentObject var lib:Library
    let s:Service
    @State private var qr:NSImage?
    @State private var text="正在获取二维码…"
    @State private var failed=false
    @State private var attempt=0
    var body:some View {
        VStack(spacing:18){
            HStack(spacing:10){
                Badge(s:s,size:30)
                Text(s.name).font(.system(size:17,weight:.bold))
                Spacer()
                IconButton("xmark","关闭"){lib.dismissLogin()}.keyboardShortcut(.cancelAction)
            }
            ZStack{
                RoundedRectangle(cornerRadius:18,style:.continuous).fill(.white)
                    .shadow(color:.black.opacity(0.08),radius:10,y:4)
                if let qr {Image(nsImage:qr).interpolation(.none).resizable().scaledToFit().padding(16)}
                else if failed{Image(systemName:"qrcode").font(.system(size:68)).foregroundStyle(.gray)}
                else{ProgressView()}
            }.frame(width:220,height:220).overlay(RoundedRectangle(cornerRadius:18,style:.continuous).stroke(hairline))
            Text(text).font(.system(size:13.5)).foregroundStyle(secondaryInk).multilineTextAlignment(.center).frame(minHeight:26)
            if failed {Button("刷新二维码"){attempt+=1}.buttonStyle(ActionStyle(strong:true))}
        }.padding(26).frame(width:330).background(mainBG).task(id:attempt){await connect()}
    }
    func connect()async{
        failed=false;qr=nil;text="正在获取二维码…"
        do{
            let response=try await lib.catalog.request(s,"qr")
            try Task.checkCancellation()
            guard let code=response.qr else{throw Problem("二维码无法显示，请刷新")}
            qr=code
            switch s {
            case .qq: text="请用手机 QQ 扫码"
            case .kugou: text="请用酷狗音乐 App 扫码"
            case .bilibili: text="请用哔哩哔哩 App 扫码"
            default: text="请用网易云音乐 App 扫码"
            }
            for _ in 0..<72 {
                try await Task.sleep(for:.seconds(2))
                let result=try await lib.catalog.request(s,"poll")
                if let p=result.profile,result.status=="success"{
                    if !Task.isCancelled{lib.signedIn(s,p)}else{lib.accounts[s]=p}
                    return
                }
                try Task.checkCancellation()
                if result.status=="expired"{break}
                if result.status=="scanned"{text="已扫码，请在手机上确认"}
            }
            throw Problem("二维码已失效")
        }catch{if !Task.isCancelled{failed=true;qr=nil;text=error.localizedDescription}}
    }
}

struct AccountPage:View {
    @EnvironmentObject var lib:Library
    @State private var more=false
    var body:some View{
        VStack(alignment:.leading,spacing:0){
            HStack(alignment:.center) {
                VStack(alignment:.leading,spacing:4){
                    Text("平台账号").font(.system(size:28,weight:.bold)).foregroundStyle(primaryInk)
                    Text("仅已登录或启用的平台会出现在主页、侧栏与搜索中，按需管理你的曲库").font(.system(size:13)).foregroundStyle(secondaryInk)
                }
                Spacer()
                IconButton("info.circle","账号说明"){more.toggle()}
                    .popover(isPresented:$more,arrowEdge:.bottom){
                        VStack(alignment:.leading,spacing:9){
                            Text("关于账号").font(.headline)
                            Text("每个平台独立登录。华为、网易云和 QQ 的会话保存在本机钥匙串。请核对授权信息后再确认。")
                            Text("华为音乐使用第三方听澜插件，登录标识并非听澜自行注册，存在账号受限风险。")
                            Link("听澜的说明",destination:SourcePackage.disclaimer)
                            Text("Apple 的登录和播放由官方网页处理。请在网页内退出 Apple 账号。")
                        }.lineSpacing(4).padding(18).frame(width:320)
                    }
            }.padding(.bottom,24)
            VStack(spacing:12){
                ForEach(Service.allCases){s in
                    HStack(spacing:16){
                        Badge(s:s,size:44)
                        VStack(alignment:.leading,spacing:4){
                            HStack(spacing:8){
                                Text(s.name).font(.system(size:15.5,weight:.semibold)).foregroundStyle(primaryInk)
                                if lib.accounts[s] != nil{
                                    HStack(spacing:4){
                                        Circle().fill(Color.green).frame(width:6,height:6)
                                        Text("已登录").font(.system(size:11,weight:.semibold)).foregroundStyle(.green)
                                    }
                                    .padding(.horizontal,7).padding(.vertical,2)
                                    .background(Color.green.opacity(0.12),in:Capsule())
                                }else if (s == .kuwo && lib.kuwoEnabled) || (s == .apple && lib.appleWebEnabled && !AppleCatalog.enabled){
                                    HStack(spacing:4){
                                        Circle().fill(Color.green).frame(width:6,height:6)
                                        Text("已启用").font(.system(size:11,weight:.semibold)).foregroundStyle(.green)
                                    }
                                    .padding(.horizontal,7).padding(.vertical,2)
                                    .background(Color.green.opacity(0.12),in:Capsule())
                                }else if s == .apple && !AppleCatalog.enabled{
                                    Text("免付费网页版").font(.system(size:11,weight:.medium)).foregroundStyle(secondaryInk)
                                        .padding(.horizontal,7).padding(.vertical,2)
                                        .background(Color.primary.opacity(0.06),in:Capsule())
                                }
                            }
                            if let profile=lib.accounts[s]{
                                Text(profile.nickname).font(.system(size:13)).lineLimit(1).foregroundStyle(secondaryInk)
                            }else if s == .apple && !AppleCatalog.enabled{
                                Text("启用后可在应用内通过 Apple 官方网页登录播放").font(.system(size:12.5)).foregroundStyle(secondaryInk)
                            }else if s == .kuwo{
                                Text("启用后支持酷我热歌榜、搜索、歌单与无损播放").font(.system(size:12.5)).foregroundStyle(secondaryInk)
                            }else if s == .bilibili{
                                Text("扫码登录后支持 B 站音乐区热榜、搜索与我的收藏夹").font(.system(size:12.5)).foregroundStyle(secondaryInk)
                            }else if s == .huawei{
                                Text("内置华为音乐组件 · 支持超大歌单与完整播放").font(.system(size:12.5)).foregroundStyle(secondaryInk)
                            }else{
                                Text("扫码登录后可同步歌单与每日推荐").font(.system(size:12.5)).foregroundStyle(secondaryInk)
                            }
                        }
                        Spacer()
                        action(s)
                    }
                    .padding(.horizontal,18).padding(.vertical,16)
                    .background(cardBG,in:RoundedRectangle(cornerRadius:14,style:.continuous))
                    .overlay(RoundedRectangle(cornerRadius:14,style:.continuous).stroke(subtleBorder,lineWidth:1))
                    .shadow(color:.black.opacity(0.035),radius:6,y:2)
                }
            }
        }.padding(.top,26).frame(maxWidth:680).frame(maxWidth:.infinity)
    }
    @ViewBuilder func action(_ s:Service)->some View{
        if s == .huawei && lib.huaweiBusy{ProgressView().controlSize(.small)}
        else if s == .huawei && !lib.huaweiEnabled{
            Button("重新启用"){Task{await lib.enableHuawei()}}.buttonStyle(ActionStyle())
        }else if s == .kuwo {
            Button(lib.kuwoEnabled ? "停用":"启用"){lib.kuwoEnabled.toggle()}.buttonStyle(ActionStyle(strong:!lib.kuwoEnabled))
        }else if lib.accounts[s] != nil{
            if s == .apple {Text("已授权").foregroundStyle(.secondary)}
            else{Button("退出登录"){lib.disconnect(s)}.buttonStyle(ActionStyle())}
        }else if s == .apple && !AppleCatalog.enabled{
            HStack(spacing:8){
                if lib.appleWebEnabled{
                    Button("打开播放器"){lib.openApple()}.buttonStyle(ActionStyle(strong:true))
                    Button("停用"){lib.appleWebEnabled=false}.buttonStyle(ActionStyle())
                }else{
                    Button("启用"){lib.appleWebEnabled=true}.buttonStyle(ActionStyle(strong:true))
                }
            }
        }else{
            Button{lib.login(s)}label:{Text(s.qr ? "扫码登录":"登录").frame(minWidth:76)}.buttonStyle(ActionStyle(strong:true))
        }
    }
}

struct PreferencesPanel:View{
    @EnvironmentObject var lib:Library
    @State private var checking=false
    @State private var cacheSize=""
    @State private var aiTesting=false
    @State private var aiTestResult=""
    @State private var aiTestOK=false
    @State private var version="内置华为音源 "+SourcePackage.version+"（32 MB 大歌单支持）"
    @Environment(\.dismiss) var dismiss
    var body:some View{
        VStack(alignment:.leading,spacing:20){
            HStack{
                Text("设置").font(.system(size:20,weight:.bold))
                Spacer()
                IconButton("xmark","关闭"){dismiss()}.keyboardShortcut(.cancelAction)
            }
            HStack{
                VStack(alignment:.leading,spacing:2){
                    Text("首选音质").font(.system(size:14,weight:.medium))
                    Text("实际音质取决于各平台账号权益").font(.system(size:11.5)).foregroundStyle(secondaryInk)
                }
                Spacer()
                Picker("首选音质",selection:$lib.quality){Text("高品质").tag("exhigh");Text("无损优先").tag("lossless")}.labelsHidden().pickerStyle(.segmented).frame(width:192)
                    .onChange(of:lib.quality){_,v in UserDefaults.standard.set(v,forKey:"quality")}
            }
            HStack{
                VStack(alignment:.leading,spacing:2){
                    Text("无缝切歌").font(.system(size:14,weight:.medium))
                    Text(lib.mixMode.detail).font(.system(size:11.5)).foregroundStyle(secondaryInk).lineLimit(2)
                }
                Spacer()
                Picker("无缝切歌",selection:$lib.mixMode){
                    ForEach(MixMode.allCases){m in Text(m.title).tag(m)}
                }.labelsHidden().pickerStyle(.segmented).frame(width:214)
            }
            HStack{
                VStack(alignment:.leading,spacing:2){
                    Text("同步听歌记录").font(.system(size:14,weight:.medium))
                    Text("播放满 30 秒后上报至网易云 / 华为音乐，优化每日推荐与年度报告").font(.system(size:11.5)).foregroundStyle(secondaryInk).lineLimit(2)
                }
                Spacer()
                Toggle("",isOn:$lib.syncHistory).labelsHidden().toggleStyle(.switch)
            }
            HStack{
                VStack(alignment:.leading,spacing:2){
                    Text("状态栏歌词").font(.system(size:14,weight:.medium))
                    Text("在 macOS 顶部菜单栏实时显示当前歌词与播控菜单").font(.system(size:11.5)).foregroundStyle(secondaryInk).lineLimit(2)
                }
                Spacer()
                Toggle("",isOn:$lib.menuBarLyrics).labelsHidden().toggleStyle(.switch)
            }
            HStack{
                VStack(alignment:.leading,spacing:2){
                    Text("歌词字体").font(.system(size:14,weight:.medium))
                    Text("播放页歌词采用原生高分渲染，支持楷体、宋体与系统默认").font(.system(size:11.5)).foregroundStyle(secondaryInk).lineLimit(2)
                }
                Spacer()
                Picker("歌词字体",selection:$lib.lyricFont){
                    ForEach(LyricFontStyle.allCases){f in Text(f.title).tag(f)}
                }.labelsHidden().pickerStyle(.segmented).frame(width:192)
            }
            HStack{
                VStack(alignment:.leading,spacing:2){
                    Text("本地缓存").font(.system(size:14,weight:.medium))
                    Text("在线流式播放不存歌曲文件，仅缓存少量封面图（上限 80 MB · 当前 \(cacheSize.isEmpty ? "计算中…" : cacheSize)）").font(.system(size:11.5)).foregroundStyle(secondaryInk).lineLimit(2)
                }
                Spacer()
                Button("清理缓存"){
                    lib.clearLocalCache()
                    cacheSize=lib.cacheUsageText()
                }.buttonStyle(ActionStyle())
            }
            .onAppear{ cacheSize=lib.cacheUsageText() }
            Divider()
            VStack(alignment:.leading,spacing:10){
                HStack{
                    VStack(alignment:.leading,spacing:2){
                        Text("AI 增强（可选）").font(.system(size:14,weight:.medium))
                        Text("自定义 OpenAI 兼容接口或本地 Ollama；关闭时保持原生规则解析，零负担").font(.system(size:11.5)).foregroundStyle(secondaryInk).lineLimit(2)
                    }
                    Spacer()
                    Toggle("",isOn:$lib.aiEnabled).labelsHidden().toggleStyle(.switch)
                }
                if lib.aiEnabled {
                    VStack(alignment:.leading,spacing:8){
                        HStack(spacing:6){
                            Text("快捷预设：").font(.system(size:11.5)).foregroundStyle(secondaryInk)
                            Button("DeepSeek"){
                                lib.aiBaseURL="https://api.deepseek.com/v1"; lib.aiModel="deepseek-chat"; aiTestResult=""
                            }.buttonStyle(.bordered).controlSize(.small)
                            Button("本地 Ollama"){
                                lib.aiBaseURL="http://127.0.0.1:11434/v1"; lib.aiModel="qwen2.5:3b"; lib.aiAPIKey=""; aiTestResult=""
                            }.buttonStyle(.bordered).controlSize(.small)
                            Button("OpenAI"){
                                lib.aiBaseURL="https://api.openai.com/v1"; lib.aiModel="gpt-4o-mini"; aiTestResult=""
                            }.buttonStyle(.bordered).controlSize(.small)
                        }
                        HStack(spacing:8){
                            Text("接口地址").font(.system(size:12)).foregroundStyle(secondaryInk).frame(width:56,alignment:.leading)
                            TextField("https://api.deepseek.com/v1",text:$lib.aiBaseURL).textFieldStyle(.roundedBorder).font(.system(size:12))
                        }
                        HStack(spacing:8){
                            Text("模型名称").font(.system(size:12)).foregroundStyle(secondaryInk).frame(width:56,alignment:.leading)
                            TextField("deepseek-chat",text:$lib.aiModel).textFieldStyle(.roundedBorder).font(.system(size:12))
                        }
                        HStack(spacing:8){
                            Text("API Key").font(.system(size:12)).foregroundStyle(secondaryInk).frame(width:56,alignment:.leading)
                            SecureField("本地 Ollama 可留空",text:$lib.aiAPIKey).textFieldStyle(.roundedBorder).font(.system(size:12))
                        }
                        HStack(spacing:10){
                            Button(aiTesting ? "测试中…":"测试连接"){
                                aiTesting=true; aiTestResult=""
                                let cfg=lib.aiConfig
                                Task{
                                    let res=await AIAssistant.testConnection(config:cfg)
                                    aiTestOK=res.ok; aiTestResult=res.message; aiTesting=false
                                }
                            }.buttonStyle(ActionStyle()).disabled(aiTesting)
                            if !aiTestResult.isEmpty {
                                Text(aiTestResult).font(.system(size:11.5)).foregroundStyle(aiTestOK ? Color.green : Color.orange).lineLimit(1)
                            }
                            Spacer()
                        }
                    }
                    .padding(12)
                    .background(cardBG,in:RoundedRectangle(cornerRadius:11,style:.continuous))
                    .overlay(RoundedRectangle(cornerRadius:11,style:.continuous).stroke(subtleBorder,lineWidth:1))
                }
            }
            Divider()
            HStack{
                VStack(alignment:.leading,spacing:3){Text("华为音乐").font(.system(size:14,weight:.semibold));Text(version).font(.caption).foregroundStyle(secondaryInk)}
                Spacer()
                Button(lib.huaweiEnabled ? "停用并退出":"启用"){
                    if lib.huaweiEnabled{lib.disableHuawei()}else{Task{await lib.enableHuawei()}}
                    dismiss()
                }.buttonStyle(ActionStyle()).disabled(lib.huaweiBusy)
            }
            HStack(spacing:16){Link("声屿发布页",destination:SourcePackage.releases);Link("授权与风险说明",destination:SourcePackage.disclaimer)}.font(.system(size:12.5))
            Divider()
            HStack{
                Vinyl(size:24)
                Text("声屿 v"+AppUpdater.currentVersion).font(.system(size:13,weight:.medium))
                Spacer()
                Button(lib.checkingUpdate ? "正在检查…":"检查更新"){
                    Task{
                        await lib.checkForUpdates(manual:true)
                        if lib.availableUpdate != nil { dismiss() }
                    }
                }.buttonStyle(ActionStyle()).disabled(lib.checkingUpdate)
                Button("完成"){dismiss()}.buttonStyle(ActionStyle(strong:true)).keyboardShortcut(.defaultAction)
            }
        }.padding(26).frame(width:500).background(mainBG)
    }
}

struct HuaweiHub:View {
    @EnvironmentObject var lib:Library
    @State private var index=0
    var account:Bool{lib.accounts[.huawei] != nil}
    var featured:Track?{
        let list=lib.tracks
        return list.isEmpty ? nil : list[index%list.count]
    }
    var body:some View{
        VStack(alignment:.leading,spacing:18){
            HStack(spacing:12){
                Text("华为音乐").font(.system(size:28,weight:.bold)).foregroundStyle(primaryInk)
                Spacer()
                if lib.huaweiBusy{ProgressView().controlSize(.small)}
                else if lib.huaweiEnabled{
                    if !account{Link("第三方授权风险",destination:SourcePackage.disclaimer).font(.system(size:12.5)).foregroundStyle(secondaryInk)}
                    Button(account ? "我的歌单":"登录华为账号"){
                        if account{lib.go(.mine,.huawei)}else{lib.login(.huawei)}
                    }.buttonStyle(ActionStyle(strong:true))
                }else{Button("启用"){Task{await lib.enableHuawei()}}.buttonStyle(ActionStyle(strong:true))}
            }
            if !lib.huaweiEnabled {
                if !lib.huaweiBusy{Text(lib.huaweiIssue.isEmpty ? "华为音乐已停用":lib.huaweiIssue).foregroundStyle(secondaryInk)}
            }else{
                ScrollView(.horizontal,showsIndicators:false){
                    HStack(spacing:8){
                        ForEach(lib.artists,id:\.self){artist in
                            TextTab(title:artist,selected:artist==lib.featuredArtist){index=0;lib.chooseArtist(artist)}
                        }
                    }
                }
                if let track=featured {
                    HStack(spacing:28){
                        ZStack(alignment:.leading){
                            Vinyl(size:132).offset(x:56)
                            Cover(url:track.cover,radius:12).frame(width:138,height:138)
                                .shadow(color:.black.opacity(0.22),radius:12,y:5)
                        }.frame(width:192,alignment:.leading)
                        VStack(alignment:.leading,spacing:8){
                            Text("精选单曲").font(.system(size:11.5,weight:.semibold)).foregroundStyle(accentInk)
                            Text(track.title).font(.system(size:24,weight:.bold)).foregroundStyle(primaryInk).lineLimit(1)
                            Text([track.artist,track.album ?? ""].filter{!$0.isEmpty}.joined(separator:"  ·  "))
                                .font(.system(size:13.5)).foregroundStyle(secondaryInk).lineLimit(1)
                            HStack(spacing:10){
                                Button{lib.play(track,lib.tracks)}label:{Label("立即播放",systemImage:"play.fill")}.buttonStyle(ActionStyle(strong:true))
                                IconButton(lib.likes.contains(where:{$0.key==track.key}) ? "heart.fill":"heart","喜欢这首歌",lib.likes.contains(where:{$0.key==track.key})){lib.toggleLike(track)}
                            }.padding(.top,8)
                        }
                        Spacer(minLength:0)
                        HStack(spacing:6){
                            IconButton("chevron.left","上一首精选"){index=(index+lib.tracks.count-1)%max(1,lib.tracks.count)}
                            IconButton("chevron.right","下一首精选"){index=(index+1)%max(1,lib.tracks.count)}
                        }
                    }
                    .padding(20)
                    .background(
                        LinearGradient(colors:[cardBG,accentSoft.opacity(0.45)],startPoint:.topLeading,endPoint:.bottomTrailing),
                        in:RoundedRectangle(cornerRadius:18,style:.continuous)
                    )
                    .overlay(RoundedRectangle(cornerRadius:18,style:.continuous).stroke(subtleBorder,lineWidth:1))
                    .shadow(color:.black.opacity(0.04),radius:10,y:3)
                }
            }
        }
    }
}
