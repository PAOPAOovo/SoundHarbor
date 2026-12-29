import SwiftUI
import AppKit

@MainActor final class AppLifecycle:NSObject,NSApplicationDelegate {
    func applicationShouldTerminateAfterLastWindowClosed(_ app:NSApplication)->Bool{true}
    func applicationDidFinishLaunching(_ notification:Notification){
        URLCache.shared = URLCache(memoryCapacity: 32 * 1024 * 1024, diskCapacity: 80 * 1024 * 1024)
        if let bid=Bundle.main.bundleIdentifier {
            let me=ProcessInfo.processInfo.processIdentifier
            let others=NSRunningApplication.runningApplications(withBundleIdentifier:bid).filter{$0.processIdentifier != me}
            if let existing=others.first {
                existing.activate(options:[.activateAllWindows])
                NSApp.terminate(nil)
                return
            }
        }
        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps:true)
    }
}
@main struct SoundHarbor:App {
    @NSApplicationDelegateAdaptor(AppLifecycle.self) var delegate
    @StateObject private var lib=Library()
    var body:some Scene {
        Window("声屿",id:"main"){
            Root().environmentObject(lib)
                .task {
                    lib.start()
                    #if QA
                    if lib.catalog.check {await smoke(lib)}
                    #endif
                }
                .onReceive(NotificationCenter.default.publisher(for:NSApplication.willTerminateNotification)){ _ in lib.stop();lib.appleWeb.stop();lib.biliWeb.stop();lib.catalog.stop() }
        }
        .windowStyle(.hiddenTitleBar)
        .windowResizability(.contentMinSize)
        .defaultSize(width:1180,height:760)
        .commands{
            CommandMenu("音乐"){
                Button("发现音乐"){lib.go(.home)}.keyboardShortcut("1")
                Button("每日推荐"){lib.go(.daily)}.keyboardShortcut("2")
                Button("我喜欢的"){lib.go(.likes)}.keyboardShortcut("3")
                Button("华为音乐"){lib.go(.home,.huawei)}.keyboardShortcut("4")
                Button("平台账号"){lib.go(.accounts)}.keyboardShortcut("5")
                Button("设置…"){lib.showSettings=true}.keyboardShortcut(",")
                Divider()
                Button("上一首"){lib.skip(-1)}.keyboardShortcut(.leftArrow,modifiers:.command)
                Button("下一首"){lib.skip(1)}.keyboardShortcut(.rightArrow,modifiers:.command)
                Button("播放队列"){lib.go(.queue)}.keyboardShortcut("l",modifiers:[.command,.shift])
            }
        }
    }
}
