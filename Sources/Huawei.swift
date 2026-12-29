import SwiftUI
import WebKit

@MainActor final class AuthorizationWindow:NSObject,WKNavigationDelegate,NSWindowDelegate{
    static let permitted:Set<String>=["oauth-login.platform.hicloud.com","oauth-login.cloud.huawei.com","oauth-login1.cloud.huawei.com","id1.cloud.huawei.com","account.huawei.com","consumer.huawei.com"]
    private var domains=Set<String>()
    private var window:NSWindow?
    private var web:WKWebView?
    private var done:CheckedContinuation<Fields,Error>?
    private var rule=Fields()
    #if QA
    var observedPage=false
    var cancelOnLoad=false
    #endif
    func accepts(_ url:URL)->Bool {
        url.scheme=="https" && url.user==nil && url.password==nil && (url.port==nil || url.port==443) && domains.contains(url.host?.lowercased() ?? "")
    }
    func present(_ p:Fields)async throws->Fields{
        guard done==nil,p["requireSessionExport"] as? Bool != true,let list=p["allowedDomains"] as? [String],
              let callback=p["callback"] as? Fields,let scheme=callback["scheme"] as? String,!scheme.isEmpty,
              !["http","https","javascript","file","data"].contains(scheme.lowercased()),
              let host=callback["host"] as? String,!host.isEmpty,
              let url=URL(string:p["url"] as? String ?? "") else{throw Problem("华为登录请求格式无效")}
        domains=Self.permitted.intersection(list)
        guard accepts(url) else{throw Problem("登录域名不在允许范围内")}
        rule=callback
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically=false
        let web=WKWebView(frame:.zero,configuration:config)
        web.navigationDelegate=self
        let panel=NSWindow(contentRect:NSRect(x:0,y:0,width:820,height:min(710,(NSScreen.main?.visibleFrame.height ?? 780)-70)),styleMask:[.titled,.closable,.resizable],backing:.buffered,defer:false)
        panel.title="华为账号登录 · "+(url.host ?? "")
        panel.contentView=web
        panel.isReleasedWhenClosed=false
        panel.delegate=self
        window=panel;self.web=web
        panel.center();panel.makeKeyAndOrderFront(nil)
        return try await withCheckedThrowingContinuation{c in
            done=c
            web.load(URLRequest(url:url,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:35))
        }
    }
    func finish(_ url:URL?=nil,failed:Bool=false){
        guard let c=done else{return}
        done=nil
        web?.navigationDelegate=nil;web?.stopLoading();web=nil
        window?.delegate=nil;window?.orderOut(nil);window=nil
        if failed{c.resume(throwing:Problem("登录页加载失败，请检查网络后重试"))}
        else{c.resume(returning:["canceled":url==nil,"cookies":[],"sessionSnapshot":Fields(),"callbackUrl":url?.absoluteString ?? ""])}
    }
    func windowWillClose(_ notification:Notification){finish()}
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
        guard let url=action.request.url else{decisionHandler(.cancel);return}
        if let scheme=rule["scheme"] as? String,let host=rule["host"] as? String,
           url.scheme?.lowercased()==scheme.lowercased(),url.host?.lowercased()==host.lowercased(),
           url.path.hasPrefix(rule["path"] as? String ?? ""),url.user==nil,url.password==nil,url.port==nil{
            decisionHandler(.cancel);finish(url);return
        }
        if accepts(url){
            if action.targetFrame?.isMainFrame==true{window?.title="华为账号登录 · "+(url.host ?? "")}
            decisionHandler(.allow)
        }else{
            decisionHandler(.cancel)
            if action.targetFrame?.isMainFrame==true {finish(failed:true)}
        }
    }
    func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
        #if QA
        if cancelOnLoad{observedPage=true;finish()}
        #endif
    }
    func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){
        if (error as NSError).code != NSURLErrorCancelled {finish(failed:true)}
    }
    func webView(_ webView:WKWebView,didFail navigation:WKNavigation!,withError error:Error){finish(failed:true)}
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){finish(failed:true)}
}

@MainActor final class HuaweiSource {
    let auth=AuthorizationWindow()
    private var session:SourceVault?
    private var channel:PluginRPC?
    private var attempt:String?
    private var loginError:Error?
    private var ready=false
    private var opened=false
    private(set) var signedIn=false
    var qa=false
    var disconnected:(()->Void)?
    func start()async throws->Profile?{
        stop()
        let rpc=PluginRPC(),vault=SourceVault(qa)
        try vault.load()
        session=vault;channel=rpc
        rpc.handle={ [weak self,weak rpc] method,p in
            guard let self,let rpc,self.channel===rpc else{throw Problem("音源已停用")}
            if method.hasPrefix("host.session."){return try vault.serve(method,p)}
            if method=="host.log"{return [:]}
            guard let attempt=self.attempt,p["attemptId"] as? String==attempt else{throw Problem("没有活动的授权请求")}
            if method=="host.webview.close"{self.auth.finish();return [:]}
            if method=="host.webview.open",!self.opened{
                self.opened=true
                do{return try await self.auth.present(p)}
                catch{self.loginError=error;throw error}
            }
            throw Problem("未支持的插件调用")
        }
        rpc.onExit={ [weak self,weak rpc] in
            guard let self,let rpc,self.channel===rpc else{return}
            self.stop();self.disconnected?()
        }
        do{
            try rpc.begin(SourcePackage.location())
            try await rpc.handshake()
            let result=try await rpc.call("source.auth.status")
            guard channel===rpc else{throw CancellationError()}
            ready=true
            signedIn=result["state"] as? String=="signedIn"
            return signedIn ? Profile(nickname:"华为音乐账号") : nil
        }catch{if channel===rpc{stop()};throw error}
    }
    func stop(){
        ready=false;signedIn=false;attempt=nil
        session?.cancel();session=nil
        auth.finish()
        let old=channel;channel=nil;old?.stop()
    }
    func forget()throws{
        let vault=session ?? SourceVault(qa)
        stop()
        try vault.clear()
    }
    private func connection() throws ->PluginRPC{
        guard ready,let channel,channel.running else{throw Problem("请先启动内置华为音乐组件")}
        return channel
    }
    func login()async throws->Profile{
        let rpc=try connection()
        guard let session,attempt==nil else{throw Problem("登录正在进行中")}
        let id=UUID().uuidString
        opened=false;loginError=nil;attempt=id
        defer{if attempt==id{attempt=nil;session.cancel();auth.finish()}}
        do{
            let r=try await rpc.call("source.auth.login",["kind":"webview","attemptId":id,"writeToken":session.start()],timeout:360)
            guard channel===rpc,attempt==id,opened,r["succeeded"] as? Bool==true,
                  r["persisted"] as? Bool==true,let status=r["status"] as? Fields,
                  status["state"] as? String=="signedIn" else{throw Problem("未完成华为音乐登录")}
            do{try session.commit()}catch{
                _ = try? await rpc.call("source.auth.logout",[:],timeout:3)
                do{_ = try await start()}catch{disconnected?()}
                throw error
            }
            signedIn=true
            return Profile(nickname:"华为音乐账号")
        }catch{throw loginError ?? error}
    }
    static func resource(_ raw:Any?)->String? {
        guard var c=URLComponents(string:raw as? String ?? ""),
              let host=c.host?.lowercased(),c.user==nil,c.password==nil,
              c.port==nil || c.port==443,c.scheme=="https" || c.scheme=="http",
              ["dbankcdn.cn","tingmall.com","kuke.com"].contains(where:{host==$0 || host.hasSuffix("."+$0)}) else{return nil}
        c.scheme="https"
        return c.url?.absoluteString
    }
    static func readTrack(_ v:Fields)->Track?{
        guard let id=v["id"] as? String,!id.isEmpty,let name=v["title"] as? String,!name.isEmpty else{return nil}
        let names=(v["artists"] as? [Fields] ?? []).compactMap{$0["name"] as? String}.joined(separator:" / ")
        return Track(id:id,source:.huawei,title:name,artist:names.isEmpty ? "未知歌手":names,album:(v["album"] as? Fields)?["title"] as? String,cover:resource(v["coverUrl"]),duration:v["durationSeconds"] as? Double)
    }
    static func playable(_ body:Fields)throws->Reply{
        guard body["access"] as? String != "preview" else{throw Problem("华为音乐仅返回试听片段，请检查会员或曲目权益")}
        guard let url=resource(body["url"]) else{throw Problem("华为音乐未提供可用的安全播放地址")}
        return Reply(url:url,level:body["quality"] as? String)
    }
    func request(_ op:String,_ arg:String,offset:Int=0,cursor:String="",quality:String="exhigh",track:Track?=nil)async throws->Reply{
        let rpc=try connection()
        if op=="logout" {
            _ = try? await rpc.call("source.auth.logout",timeout:4)
            signedIn=false
            // The upstream process retains its old revision counter after logout.
            // A new process and a cleared vault both start at revision zero.
            try session?.clear()
            do{ _ = try await start() }catch{disconnected?()}
            return Reply()
        }
        if op=="mine" {
            guard signedIn else{throw Problem("请登录华为音乐")}
            let r=try await rpc.call("source.catalog.playlists",["limit":50])
            let mixes=(r["items"] as? [Fields] ?? []).compactMap{v->Mix? in
                guard let id=v["id"] as? String,let name=v["name"] as? String else{return nil}
                let kind=v["kind"] as? String ?? "owned"
                return Mix(id:kind+"|"+id,source:.huawei,name:name,cover:Self.resource(v["coverUrl"]))
            }
            return Reply(playlists:mixes)
        }
        if op=="scrobble"{
            guard signedIn,let track,track.source == .huawei else{return Reply()}
            let secs=max(15,min(3600,offset>0 ? offset : Int(track.duration ?? 60)))
            var item:Fields=["source":"huawei","id":track.id,"title":track.title]
            if !track.artist.isEmpty{item["artists"]=[["name":track.artist]]}
            if let d=track.duration{item["durationSeconds"]=d}
            _ = try? await rpc.call("source.manage.reportHistory",["track":item,"listenedSeconds":secs],timeout:10)
            return Reply()
        }
        if op=="lyrics"{
            guard signedIn else{return Reply(lyrics:[])}
            let r=try await rpc.call("source.lyrics.get",["ref":["source":"huawei","id":arg]])
            let rows=r["lines"] as? [Fields] ?? []
            let parsed=rows.compactMap{v->LyricLine? in
                guard let txt=v["text"] as? String,!txt.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty else{return nil}
                let t=(v["time"] as? Double) ?? Double(v["time"] as? Int ?? 0)
                return LyricLine(time:t,text:txt,translation:v["translation"] as? String)
            }
            return Reply(lyrics:parsed)
        }
        if op=="play"{
            guard signedIn,let track,track.source == .huawei,track.id==arg else{throw Problem("请登录华为音乐后播放")}
            var ref:Fields=["source":"huawei","id":arg,"title":track.title]
            if let duration=track.duration{ref["durationSeconds"]=duration}
            let body=try await rpc.call("source.library.resolve",["track":ref,"quality":quality=="lossless" ? "lossless":"standard"])
            guard signedIn,channel===rpc else{throw Problem("已退出华为音乐")}
            return try Self.playable(body)
        }
        let result:Fields
        if op=="playlist"{
            guard signedIn else{throw Problem("请登录华为音乐")}
            let parts=arg.split(separator:"|",maxSplits:1).map(String.init)
            guard parts.count==2 else{throw Problem("歌单信息不完整")}
            let primary=parts[0]
            let attempts:[(String,Int)] = [
                (primary, 50),
                (primary, 20),
                (primary, 10),
                (primary=="owned" ? "collected" : "owned", 20)
            ]
            var loaded:Fields?
            var lastError:Error?
            for (idx,(kind,limit)) in attempts.enumerated() {
                do{
                    let res=try await rpc.call("source.catalog.playlistDetail",["ref":["kind":"playlist","source":"huawei","id":parts[1],"playlistKind":kind],"limit":limit,"cursor":cursor])
                    let items=res["tracks"] as? [Fields] ?? []
                    if idx < 3 || !items.isEmpty {
                        loaded=res
                        break
                    }
                }catch{
                    if idx < 3 { lastError=error }
                }
            }
            guard let loaded else{throw lastError ?? Problem("无法加载该华为音乐歌单")}
            result=loaded
        }else if op=="artist"{
            if arg.hasPrefix("name:") {
                let name=String(arg.dropFirst(5))
                result=try await rpc.call("source.catalog.search",["query":name,"cursor":cursor,"limit":30])
            } else {
                do {
                    let detail=try await rpc.call("source.catalog.artistDetail",["ref":["kind":"artist","source":"huawei","id":arg]])
                    let items=detail["tracks"] as? [Fields] ?? []
                    if !items.isEmpty {
                        return Reply(tracks:items.compactMap(Self.readTrack),more:false)
                    }
                    result=detail
                } catch {
                    throw Problem("无法加载该华为音乐艺人歌曲")
                }
            }
        }else if op=="search" || op=="home"{
            guard !arg.isEmpty,arg.count<=180 else{throw Problem("请输入较短的歌名或歌手名")}
            result=try await rpc.call("source.catalog.search",["query":arg,"cursor":cursor,"limit":op=="home" ? 10 : 30])
        }else{throw Problem("华为音乐不支持此操作")}
        let next=result["nextCursor"] as? String ?? ""
        let more=op != "home" && result["hasMore"] as? Bool==true && !next.isEmpty && next != cursor
        let rows=result[(op=="playlist" || (op=="artist" && !arg.hasPrefix("name:"))) ? "tracks":"items"] as? [Fields] ?? []
        let parsedTracks=rows.compactMap(Self.readTrack)
        var parsedArtists:[Artist]?=nil
        if op=="search" && cursor.isEmpty {
            var counts=[String:(id:String,name:String,avatar:String?,count:Int)]()
            for row in rows {
                let cover=Self.resource(row["coverUrl"])
                for a in (row["artists"] as? [Fields] ?? []) {
                    guard let name=(a["name"] as? String)?.trimmingCharacters(in:.whitespacesAndNewlines),
                          !name.isEmpty, name != "未知艺人", name != "未知歌手" else{continue}
                    let aid=(a["id"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
                    let key=name.lowercased()
                    if var existing=counts[key] {
                        existing.count += 1
                        if existing.id.isEmpty && !aid.isEmpty { existing.id = aid }
                        if existing.avatar == nil && cover != nil { existing.avatar = cover }
                        counts[key]=existing
                    } else {
                        counts[key]=(aid, name, cover, 1)
                    }
                }
            }
            let top=counts.values.sorted{ lhs, rhs in
                let lm=lhs.name.localizedCaseInsensitiveContains(arg) || arg.localizedCaseInsensitiveContains(lhs.name)
                let rm=rhs.name.localizedCaseInsensitiveContains(arg) || arg.localizedCaseInsensitiveContains(rhs.name)
                if lm != rm { return lm }
                return lhs.count > rhs.count
            }.prefix(3)
            let list=top.map{ item in
                Artist(id: item.id.isEmpty ? "name:"+item.name : item.id, source: .huawei, name: item.name, avatar: item.avatar)
            }
            if !list.isEmpty { parsedArtists=list }
        }
        return Reply(tracks:parsedTracks,artists:parsedArtists,more:more,cursor:next)
    }
}
