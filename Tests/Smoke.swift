import SwiftUI
import AppKit
import AVFoundation
@MainActor func smoke(_ lib:Library) async {
    func wait()async{
        for _ in 0..<140{
            if lib.loaders.isEmpty{break}
            try? await Task.sleep(for:.milliseconds(200))
        }
        try? await Task.sleep(for:.milliseconds(1100))
    }
    func screenshot(_ file:String){
        guard let view=NSApplication.shared.windows.first(where:{$0.title=="声屿"})?.contentView,
            let rep=view.bitmapImageRepForCachingDisplay(in:view.bounds) else{print("no view");return}
        view.cacheDisplay(in:view.bounds,to:rep)
        if let data=rep.representation(using:.png,properties:[:]){try? data.write(to:URL(fileURLWithPath:"build/"+file+".png"))}
    }
    func report(){
        for s in lib.sources {print(s.name,lib.results[s]?.tracks?.count ?? 0,lib.results[s]?.playlists?.count ?? 0,lib.errors[s] ?? "ok")}
    }
    do{try validateHuaweiHost()}catch{print("FAIL offline checks");NSApp.terminate(nil);return}
    for _ in 0..<150{
        if lib.huaweiEnabled || !lib.huaweiIssue.isEmpty{break}
        try? await Task.sleep(for:.milliseconds(100))
    }
    print("Auto-start from signed bundle",lib.huaweiEnabled)
    await wait()
    try? await Task.sleep(for:.seconds(3))
    screenshot("home")
    lib.go(.home,.huawei)
    guard lib.huaweiEnabled else{print("FAIL plugin:",lib.huaweiIssue);NSApp.terminate(nil);return}
    await wait()
    try? await Task.sleep(for:.seconds(4))
    print("Huawei hub",lib.tracks.count,"guest",lib.accounts[.huawei]==nil)
    screenshot("huawei")
    lib.query="陈奕迅";lib.search()
    await wait()
    print("Huawei page one",lib.tracks.count,"more",lib.more)
    if lib.more{lib.refresh(append:true);await wait();print("Huawei after pagination",lib.tracks.count)}
    if let t=lib.tracks.first{
        let playback=try? await lib.catalog.request(.huawei,"play",t.id,track:t)
        print("Guest blocked",playback==nil)
    }
    lib.go(.search("陈奕迅"))
    await wait();report()
    try? await Task.sleep(for:.seconds(2))
    screenshot("all")
    let appleResult=lib.results[.apple]?.tracks?.first
    func testApple(_ name:String)async{
        for _ in 0..<200{
            try? await Task.sleep(for:.milliseconds(150))
            if !lib.appleWeb.loading{break}
        }
        try? await Task.sleep(for:.seconds(5))
        print(name,"loaded",!lib.appleWeb.failed && !lib.appleWeb.loading,"official host",lib.appleWeb.host=="music.apple.com")
        if let view=lib.appleWeb.player{
            let image=try? await view.takeSnapshot(configuration:nil)
            if let bitmap=image?.tiffRepresentation.flatMap({NSBitmapImageRep(data:$0)}),
               let data=bitmap.representation(using:.png,properties:[:]){try? data.write(to:URL(fileURLWithPath:"build/"+name+"-web.png"))}
        }
        screenshot(name)
    }
    lib.openApple()
    await testApple("official")
    lib.back()
    if let track=appleResult{
        lib.play(track,[track])
        await testApple("lookup")
        print("No native queue entries",lib.queue.isEmpty)
        lib.back()
    }
    lib.appleWeb.stop()
    let web=lib.catalog.huawei.auth
    web.cancelOnLoad=true
    let cancel=Task{try? await Task.sleep(for:.seconds(19));if !Task.isCancelled{web.finish()}}
    do{_ = try await lib.catalog.huawei.login();print("Unexpected login")}
    catch{print("Loaded login navigation:",web.observedPage,"still guest:",!lib.catalog.huawei.signedIn,error.localizedDescription)}
    cancel.cancel()
    do{
        _=try await lib.catalog.request(.huawei,"logout")
        let test=try await lib.catalog.request(.huawei,"search","孙燕姿")
        print("Guest search after logout",test.tracks?.count ?? 0)
    }catch{print("FAIL relaunch",error.localizedDescription)}
    if let t=lib.tracks.first{
        lib.toggleLike(t);lib.go(.likes)
        print("Liked",lib.tracks.first?.key==t.key)
        lib.toggleLike(t);lib.back()
    }
    lib.go(.accounts)
    await wait();screenshot("accounts")
    if let win=NSApp.windows.first(where:{$0.title=="声屿"}){
        win.appearance=NSAppearance(named:.darkAqua)
        try? await Task.sleep(for:.seconds(1))
        screenshot("dark")
        win.appearance=nil
    }
    for s in [Service.netease,.qq] {
        do{
            let q=try await lib.catalog.request(s,"qr")
            print(s.name,"QR image",q.qr != nil)
            let state=try await lib.catalog.request(s,"poll")
            print(s.name,"QR pending",state.status=="waiting")
        }catch{print(s.name,error.localizedDescription)}
    }
    do {
        let url=URL(fileURLWithPath:"build/silence.caf")
        let format=AVAudioFormat(standardFormatWithSampleRate:44100,channels:1)!
        let buffer=AVAudioPCMBuffer(pcmFormat:format,frameCapacity:44100*6)!
        buffer.frameLength=buffer.frameCapacity
        buffer.floatChannelData![0].initialize(repeating:0,count:Int(buffer.frameLength))
        try AVAudioFile(forWriting:url,settings:format.settings).write(from:buffer)
        lib.checkAudio(url)
        try await Task.sleep(for:.seconds(2))
        let progressed=lib.time>0 && lib.duration>5
        lib.toggle()
        let paused = !lib.playing
        lib.seek(3)
        lib.toggle()
        try await Task.sleep(for:.seconds(1))
        print("Silent AVPlayer: progress",progressed,"paused",paused,"resumed after seek",lib.playing && lib.time>3)
        lib.stop()
    }catch{print("Audio test:",error.localizedDescription)}
    do{print("Release check",try await SourcePackage.check().description)}
    catch{print("FAIL release check",error.localizedDescription)}
    lib.disableHuawei()
    print("Disabled plugin",!lib.sources.contains(.huawei))
    await lib.enableHuawei()
    print("Reopened embedded plugin",lib.huaweiEnabled)
    lib.catalog.stop()
    NSApp.terminate(nil)
}
