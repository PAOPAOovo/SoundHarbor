import SwiftUI
import WebKit

/// A separate first-party player. Apple owns the login UI, playback and cookies.
/// No injected scripts, custom agents, credential extraction or audio URL handling.
@MainActor final class AppleWeb:NSObject,ObservableObject,WKNavigationDelegate,WKUIDelegate,NSWindowDelegate {
    static let root=URL(string:"https://music.apple.com/cn/browse")!
    private(set) var player:WKWebView?
    private var popups=[ObjectIdentifier:NSWindow]()
    @Published var loading=false
    @Published var failed=false
    @Published var canGoBack=false
    @Published var host="music.apple.com"
    private var requested=AppleWeb.root
    static func search(_ term:String)->URL {
        var c=URLComponents(string:"https://music.apple.com/cn/search")!
        c.queryItems=[URLQueryItem(name:"term",value:term)]
        return c.url ?? root
    }
    static func target(_ track:Track)->URL{
        // A Hong Kong discovery result may have a different mainland ID.
        if track.region=="中国榜单" && !track.id.isEmpty && track.id.allSatisfy({$0.isNumber && $0.isASCII}){
            return URL(string:"https://music.apple.com/cn/song/"+track.id)!
        }
        return search(track.title+" "+track.artist)
    }
    static func allowed(_ url:URL)->Bool{
        guard url.scheme=="https",let h=url.host?.lowercased(),url.user==nil,url.password==nil,url.port==nil || url.port==443 else{return false}
        return h=="apple.com" || h.hasSuffix(".apple.com") || h=="apple.com.cn" || h.hasSuffix(".apple.com.cn")
    }
    func open(_ url:URL?=nil){
        if player==nil{
            let config=WKWebViewConfiguration()
            config.websiteDataStore = .default()
            #if QA
            if CommandLine.arguments.contains("--smoke"){
                config.websiteDataStore = .nonPersistent()
                config.mediaTypesRequiringUserActionForPlayback = .all
            }
            #endif
            let v=WKWebView(frame:NSRect(x:0,y:0,width:1024,height:760),configuration:config)
            v.uiDelegate=self;v.navigationDelegate=self
            v.allowsBackForwardNavigationGestures=true
            player=v
        }else if url==nil && !failed{return}
        requested=url ?? Self.root
        guard Self.allowed(requested) else{return}
        failed=false;loading=true
        player?.load(URLRequest(url:requested,timeoutInterval:40))
    }
    func reload(){
        failed=false;loading=true
        if player?.url==nil{open(requested)}else{player?.reload()}
    }
    func pause(){player?.pauseAllMediaPlayback(completionHandler:nil)}
    func stop(){
        pause()
        for w in Array(popups.values){w.close()}
        player?.stopLoading()
        player=nil
    }
    func webView(_ v:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
        guard let url=action.request.url else{decisionHandler(.cancel);return}
        if Self.allowed(url) || url.absoluteString=="about:blank" || (action.targetFrame?.isMainFrame==false && url.scheme=="https"){
            decisionHandler(.allow)
        }else{decisionHandler(.cancel)}
    }
    func webView(_ v:WKWebView,createWebViewWith configuration:WKWebViewConfiguration,for action:WKNavigationAction,windowFeatures:WKWindowFeatures)->WKWebView?{
        guard action.targetFrame==nil,let u=action.request.url,Self.allowed(u) || u.absoluteString=="about:blank" else{return nil}
        let popup=WKWebView(frame:.zero,configuration:configuration)
        popup.uiDelegate=self;popup.navigationDelegate=self
        let w=NSWindow(contentRect:NSRect(x:0,y:0,width:680,height:min(730,(NSScreen.main?.visibleFrame.height ?? 840)-64)),styleMask:[.closable,.resizable,.titled],backing:.buffered,defer:false)
        w.isReleasedWhenClosed=false;w.contentView=popup;w.delegate=self
        w.title="Apple Music";w.center()
        popups[ObjectIdentifier(popup)]=w
        w.makeKeyAndOrderFront(nil)
        return popup
    }
    func webViewDidClose(_ v:WKWebView){popups[ObjectIdentifier(v)]?.close()}
    func windowWillClose(_ notification:Notification){
        if let w=notification.object as? NSWindow,let v=w.contentView as? WKWebView{popups.removeValue(forKey:ObjectIdentifier(v))}
    }
    func webView(_ v:WKWebView,didCommit navigation:WKNavigation!){
        if v===player{host=v.url?.host ?? "music.apple.com";canGoBack=v.canGoBack}
        else{v.window?.title=v.url?.host ?? "Apple Music"}
    }
    func webView(_ v:WKWebView,didStartProvisionalNavigation navigation:WKNavigation!){
        if v===player{loading=true;failed=false}
    }
    func webView(_ v:WKWebView,didFinish navigation:WKNavigation!){
        if v===player{loading=false;canGoBack=v.canGoBack;failed=false}
    }
    private func problem(_ v:WKWebView,_ error:Error){
        guard (error as NSError).code != NSURLErrorCancelled else{return}
        if v===player{loading=false;failed=true}
        else{v.window?.close();failed=true}
    }
    func webView(_ v:WKWebView,didFail navigation:WKNavigation!,withError error:Error){problem(v,error)}
    func webView(_ v:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){problem(v,error)}
    func webViewWebContentProcessDidTerminate(_ v:WKWebView){if v===player{failed=true;loading=false}}
}
struct MusicSurface:NSViewRepresentable{
    let view:WKWebView
    func makeNSView(context:Context)->WKWebView{view}
    func updateNSView(_ nsView:WKWebView,context:Context){}
}
struct ApplePlayerPage:View{
    @ObservedObject var web:AppleWeb
    @EnvironmentObject var lib:Library
    var body:some View{
        VStack(spacing:0){
            HStack(spacing:10){
                IconButton("chevron.left","返回声屿"){lib.back()}
                IconButton("arrow.backward","网页后退"){web.player?.goBack()}.disabled(!web.canGoBack)
                IconButton("arrow.clockwise","重新加载"){web.reload()}
                Spacer()
                HStack(spacing:6){
                    Image(systemName:"lock.fill").font(.system(size:10.5)).foregroundStyle(.green)
                    Text(web.host).font(.system(size:12.5,weight:.medium)).foregroundStyle(primaryInk)
                    if web.loading{ProgressView().controlSize(.small)}
                }
                .padding(.horizontal,12).padding(.vertical,5)
                .background(cardBG,in:Capsule())
                .overlay(Capsule().stroke(hairline,lineWidth:1))
                Spacer()
                Button("中国区榜单"){lib.go(.home,.apple)}.buttonStyle(ActionStyle())
                Button("暂停播放"){web.pause()}.buttonStyle(ActionStyle())
            }.padding(.horizontal,20).padding(.top,6).frame(height:58)
            Divider()
            if web.failed{
                VStack(spacing:18){
                    Text("暂时无法加载 Apple Music").font(.headline)
                    Button("重新加载"){web.reload()}.buttonStyle(ActionStyle(strong:true))
                }.frame(maxWidth:.infinity,maxHeight:.infinity)
            }else if let v=web.player{
                MusicSurface(view:v).frame(maxWidth:.infinity,maxHeight:.infinity)
            }else{ProgressView().frame(maxWidth:.infinity,maxHeight:.infinity)}
        }
    }
}
