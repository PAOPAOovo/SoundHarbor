import SwiftUI
import WebKit

@MainActor final class BiliWeb:NSObject,ObservableObject,WKNavigationDelegate,WKUIDelegate {
    private(set) var player:WKWebView?
    @Published var loading=false
    @Published var failed=false
    @Published var canGoBack=false
    @Published var currentTrack:Track?

    static func videoURL(for bvid:String)->URL {
        let clean = bvid.components(separatedBy:":").first ?? bvid
        return URL(string:"https://www.bilibili.com/video/\(clean)")!
    }

    func open(_ track:Track,cookies:[String:String]=[:]){
        currentTrack=track
        if player == nil {
            let config=WKWebViewConfiguration()
            config.websiteDataStore = .default()
            config.mediaTypesRequiringUserActionForPlayback = []
            config.allowsAirPlayForMediaPlayback = true
            let v=WKWebView(frame:NSRect(x:0,y:0,width:1024,height:720),configuration:config)
            v.customUserAgent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15"
            v.uiDelegate=self;v.navigationDelegate=self
            v.allowsBackForwardNavigationGestures=true
            player=v
        }
        failed=false;loading=true
        let target=Self.videoURL(for:track.id)
        guard let v=player else{return}
        if cookies.isEmpty {
            v.load(URLRequest(url:target,timeoutInterval:35))
            return
        }
        let store=v.configuration.websiteDataStore.httpCookieStore
        Task {
            for (k,val) in cookies where !val.isEmpty {
                if let c=HTTPCookie(properties:[
                    .domain:".bilibili.com",
                    .path:"/",
                    .name:k,
                    .value:val,
                    .secure:"TRUE"
                ]) {
                    await store.setCookie(c)
                }
            }
            v.load(URLRequest(url:target,timeoutInterval:35))
        }
    }

    func reload(){
        failed=false;loading=true
        if player?.url == nil, let t=currentTrack { open(t) }
        else { player?.reload() }
    }

    func pause(){ player?.pauseAllMediaPlayback(completionHandler:nil) }

    func stop(){
        pause()
        player?.stopLoading()
        player=nil
        currentTrack=nil
    }

    func webView(_ v:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
        guard let url=action.request.url else{decisionHandler(.cancel);return}
        if url.scheme=="https" || url.scheme=="http" || url.absoluteString=="about:blank" {
            decisionHandler(.allow)
        }else{
            decisionHandler(.cancel)
        }
    }

    func webView(_ v:WKWebView,createWebViewWith configuration:WKWebViewConfiguration,for action:WKNavigationAction,windowFeatures:WKWindowFeatures)->WKWebView?{
        if let u=action.request.url, u.scheme=="https" {
            v.load(URLRequest(url:u))
        }
        return nil
    }

    func webView(_ v:WKWebView,didStartProvisionalNavigation navigation:WKNavigation!){
        loading=true;failed=false
    }
    func webView(_ v:WKWebView,didFinish navigation:WKNavigation!){
        loading=false;failed=false;canGoBack=v.canGoBack
    }
    func webView(_ v:WKWebView,didFail navigation:WKNavigation!,withError error:Error){
        if (error as NSError).code != NSURLErrorCancelled { loading=false;failed=true }
    }
    func webView(_ v:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){
        if (error as NSError).code != NSURLErrorCancelled { loading=false;failed=true }
    }
}

struct BiliVideoPage:View {
    @ObservedObject var web:BiliWeb
    let track:Track
    @EnvironmentObject var lib:Library

    var body:some View {
        VStack(spacing:0){
            HStack(spacing:10){
                IconButton("chevron.left","返回声屿"){
                    web.pause()
                    lib.back()
                }
                IconButton("arrow.backward","网页后退"){web.player?.goBack()}.disabled(!web.canGoBack)
                IconButton("arrow.clockwise","重新加载"){web.reload()}
                Spacer()
                HStack(spacing:6){
                    Image(systemName:"play.tv.fill").font(.system(size:11)).foregroundStyle(Service.bilibili.tint)
                    Text(track.title).font(.system(size:12.5,weight:.medium)).foregroundStyle(primaryInk).lineLimit(1)
                    if web.loading{ProgressView().controlSize(.small)}
                }
                .padding(.horizontal,12).padding(.vertical,5)
                .background(cardBG,in:Capsule())
                .overlay(Capsule().stroke(hairline,lineWidth:1))
                .frame(maxWidth:420)
                Spacer()
                Button{
                    web.pause()
                    lib.biliVideoMode=false
                    lib.back()
                    lib.playAudioOnly(track, lib.tracks.isEmpty ? [track] : lib.tracks)
                }label:{
                    Label("切为纯音频听歌",systemImage:"headphones")
                }.buttonStyle(ActionStyle(strong:true))
            }.padding(.horizontal,20).padding(.top,6).frame(height:58)
            Divider()
            if web.failed {
                VStack(spacing:16){
                    Text("暂时无法加载哔哩哔哩视频").font(.headline)
                    Button("重新加载"){web.reload()}.buttonStyle(ActionStyle(strong:true))
                }.frame(maxWidth:.infinity,maxHeight:.infinity)
            }else if let v=web.player {
                MusicSurface(view:v).frame(maxWidth:.infinity,maxHeight:.infinity)
            }else{
                ProgressView().frame(maxWidth:.infinity,maxHeight:.infinity)
            }
        }
    }
}

struct BiliVideoCard:View {
    let track:Track
    @EnvironmentObject var lib:Library
    @State private var hover=false

    var body:some View {
        VStack(alignment:.leading,spacing:9){
            Button{
                if lib.biliVideoMode { lib.openBiliVideo(track) }
                else { lib.playAudioOnly(track, lib.tracks) }
            }label:{
                ZStack(alignment:.bottomTrailing){
                    Color.clear.aspectRatio(16/9,contentMode:.fit).overlay{
                        AsyncImage(url:track.cover.flatMap{URL(string:$0.replacingOccurrences(of:"http://",with:"https://"))}){phase in
                            if let img=phase.image {img.resizable().scaledToFill()}
                            else{
                                ZStack{
                                    selectedBG
                                    Image(systemName:"play.tv").font(.title2).foregroundStyle(.tertiary)
                                }
                            }
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius:11,style:.continuous))
                    .overlay(RoundedRectangle(cornerRadius:11,style:.continuous).stroke(subtleBorder,lineWidth:0.8))
                    .shadow(color:.black.opacity(hover ? 0.16:0.08),radius:hover ? 10:5,y:hover ? 5:2)

                    if hover {
                        RoundedRectangle(cornerRadius:11,style:.continuous).fill(.black.opacity(0.28))
                        ZStack{
                            Circle().fill(Service.bilibili.tint).frame(width:40,height:40)
                                .shadow(color:.black.opacity(0.35),radius:8,y:3)
                            Image(systemName:"play.fill").font(.system(size:15,weight:.bold)).foregroundStyle(.white).offset(x:1)
                        }.frame(maxWidth:.infinity,maxHeight:.infinity)
                    }

                    if let d=track.duration, d>0 {
                        Text(clock(d))
                            .font(.system(size:10.5,weight:.semibold).monospacedDigit())
                            .foregroundStyle(.white)
                            .padding(.horizontal,6).padding(.vertical,2.5)
                            .background(Color.black.opacity(0.72),in:RoundedRectangle(cornerRadius:5,style:.continuous))
                            .padding(7)
                    }
                }
            }.buttonStyle(.plain)

            VStack(alignment:.leading,spacing:4){
                Text(track.title)
                    .font(.system(size:13.5,weight:.semibold))
                    .foregroundStyle(primaryInk)
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                    .frame(minHeight:34,alignment:.topLeading)
                HStack(spacing:6){
                    Image(systemName:"person.circle").font(.system(size:11)).foregroundStyle(secondaryInk)
                    Text(track.artist).font(.system(size:11.5)).foregroundStyle(secondaryInk).lineLimit(1)
                    Spacer()
                    Button{
                        if lib.biliVideoMode { lib.playAudioOnly(track, lib.tracks) }
                        else { lib.openBiliVideo(track) }
                    }label:{
                        HStack(spacing:3){
                            Image(systemName:lib.biliVideoMode ? "headphones":"play.tv").font(.system(size:10))
                            Text(lib.biliVideoMode ? "听歌":"MV").font(.system(size:10.5,weight:.medium))
                        }
                        .foregroundStyle(accentInk)
                        .padding(.horizontal,7).padding(.vertical,2.5)
                        .background(accentSoft,in:Capsule())
                    }.buttonStyle(.plain).help(lib.biliVideoMode ? "仅播放音频（MP3 听歌模式）":"打开视频 MV 播放")
                }
            }
        }
        .padding(8)
        .background(hover ? cardBG : Color.clear, in:RoundedRectangle(cornerRadius:14,style:.continuous))
        .overlay(RoundedRectangle(cornerRadius:14,style:.continuous).stroke(hover ? subtleBorder:Color.clear,lineWidth:0.8))
        .onHover{hover=$0}
        .animation(.easeOut(duration:0.15),value:hover)
        .contextMenu{
            Button("观看视频 / MV"){lib.openBiliVideo(track)}
            Button("仅播放音频（听歌模式）"){lib.playAudioOnly(track, lib.tracks)}
            Button("添加到歌单…"){lib.pendingAddTrack=track}
            Button("加入播放队列"){lib.add(track)}
        }
    }
}
