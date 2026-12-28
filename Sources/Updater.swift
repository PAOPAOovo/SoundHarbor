import SwiftUI
import AppKit

struct AppRelease:Equatable {
    let version:String
    let title:String
    let notes:String
    let pageURL:URL
    let dmgURL:URL?
}

enum AppUpdater {
    static let endpoint = URL(string:"https://api.github.com/repos/PAOPAOovo/SoundHarbor/releases/latest")!
    static let fallbackPage = URL(string:"https://github.com/PAOPAOovo/SoundHarbor/releases/latest")!

    static var currentVersion:String {
        Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String ?? "1.0.0"
    }

    static func cleanVersion(_ raw:String) -> String {
        raw.trimmingCharacters(in:.whitespacesAndNewlines)
            .replacingOccurrences(of:"^[vV]", with:"", options:.regularExpression)
    }

    static func isNewer(_ remote:String, than local:String) -> Bool {
        cleanVersion(remote).compare(cleanVersion(local), options:.numeric) == .orderedDescending
    }

    private struct GHRelease:Decodable {
        struct Asset:Decodable {
            let name:String
            let browser_download_url:String
        }
        let tag_name:String
        let name:String?
        let body:String?
        let html_url:String
        let assets:[Asset]?
    }

    static func checkLatest() async throws -> AppRelease? {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.httpShouldSetCookies = false
        let sess = URLSession(configuration:cfg)
        defer { sess.finishTasksAndInvalidate() }

        // 1. Try GitHub API first (provides full release notes & asset list)
        var req = URLRequest(url:endpoint, cachePolicy:.reloadIgnoringLocalCacheData, timeoutInterval:10)
        req.setValue("SoundHarbor-macOS/\(currentVersion)", forHTTPHeaderField:"User-Agent")
        req.setValue("application/vnd.github+json", forHTTPHeaderField:"Accept")

        if let (data, resp) = try? await sess.data(for:req),
           (resp as? HTTPURLResponse)?.statusCode == 200,
           let r = try? JSONDecoder().decode(GHRelease.self, from:data) {
            let remoteVer = cleanVersion(r.tag_name)
            guard isNewer(remoteVer, than:currentVersion) else { return nil }
            let page = URL(string:r.html_url) ?? fallbackPage
            let dmg = r.assets?.first(where:{ $0.name.lowercased().hasSuffix(".dmg") }).flatMap { URL(string:$0.browser_download_url) }
            return AppRelease(
                version:remoteVer,
                title:(r.name?.isEmpty == false ? r.name! : "声屿 SoundHarbor v\(remoteVer)"),
                notes:(r.body ?? "").trimmingCharacters(in:.whitespacesAndNewlines),
                pageURL:page,
                dmgURL:dmg
            )
        }

        // 2. Rate-limit-free fallback: follow https://github.com/.../releases/latest redirect to /releases/tag/vX.Y.Z
        var webReq = URLRequest(url:fallbackPage, cachePolicy:.reloadIgnoringLocalCacheData, timeoutInterval:12)
        webReq.httpMethod = "HEAD"
        webReq.setValue("SoundHarbor-macOS/\(currentVersion)", forHTTPHeaderField:"User-Agent")
        let (_, webResp) = try await sess.data(for:webReq)
        guard let http = webResp as? HTTPURLResponse, (200...399).contains(http.statusCode),
              let finalURL = http.url, finalURL.path.contains("/releases/tag/") else {
            throw Problem("无法连接更新服务器")
        }
        let tag = finalURL.lastPathComponent
        let remoteVer = cleanVersion(tag)
        guard !remoteVer.isEmpty, isNewer(remoteVer, than:currentVersion) else { return nil }
        let dmg = URL(string:"https://github.com/PAOPAOovo/SoundHarbor/releases/download/\(tag)/SoundHarbor-\(remoteVer)-arm64.dmg")
        return AppRelease(
            version:remoteVer,
            title:"声屿 SoundHarbor v\(remoteVer)",
            notes:"已发布最新正式版 v\(remoteVer)，点击下方可直接下载新版 DMG 或前往 GitHub Release 页面查看详细更新日志。",
            pageURL:finalURL,
            dmgURL:dmg
        )
    }
}

struct UpdateSheet:View {
    let release:AppRelease
    @Environment(\.dismiss) var dismiss

    var body:some View {
        VStack(alignment:.leading,spacing:18) {
            HStack(spacing:14) {
                Vinyl(size:44)
                VStack(alignment:.leading,spacing:3) {
                    Text("发现新版本 v\(release.version)").font(.system(size:20,weight:.bold)).foregroundStyle(primaryInk)
                    Text("当前版本 v\(AppUpdater.currentVersion) · 可直接下载最新版安装包").font(.system(size:12.5)).foregroundStyle(secondaryInk)
                }
                Spacer()
                IconButton("xmark","关闭"){dismiss()}.keyboardShortcut(.cancelAction)
            }

            if !release.notes.isEmpty {
                ScrollView {
                    Text(release.notes)
                        .font(.system(size:13))
                        .lineSpacing(5)
                        .foregroundStyle(primaryInk.opacity(0.88))
                        .frame(maxWidth:.infinity,alignment:.leading)
                        .padding(14)
                }
                .frame(maxHeight:240)
                .background(cardBG,in:RoundedRectangle(cornerRadius:12,style:.continuous))
                .overlay(RoundedRectangle(cornerRadius:12,style:.continuous).stroke(hairline,lineWidth:1))
            }

            HStack(spacing:10) {
                Button("查看 Release 页面") {
                    NSWorkspace.shared.open(release.pageURL)
                }.buttonStyle(ActionStyle())
                Spacer()
                Button("稍后提醒") { dismiss() }.buttonStyle(ActionStyle())
                Button {
                    NSWorkspace.shared.open(release.dmgURL ?? release.pageURL)
                    dismiss()
                } label: {
                    Label("下载新版 DMG",systemImage:"arrow.down.circle.fill")
                }.buttonStyle(ActionStyle(strong:true)).keyboardShortcut(.defaultAction)
            }
        }
        .padding(24)
        .frame(width:490)
        .background(mainBG)
    }
}
