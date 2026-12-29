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
            notes:"已发布最新正式版 v\(remoteVer)，支持应用内一键自动下载、校验并重启更新。",
            pageURL:finalURL,
            dmgURL:dmg
        )
    }
}

@MainActor final class SelfInstaller:NSObject, ObservableObject, URLSessionDownloadDelegate {
    @Published var busy = false
    @Published var progress:Double = 0
    @Published var status = ""
    @Published var errorText = ""

    private var session:URLSession?
    private var downloadTask:URLSessionDownloadTask?
    private var continuation:CheckedContinuation<URL, Error>?
    private var dlStartTime:Date = Date()

    func cancel() {
        downloadTask?.cancel()
        downloadTask = nil
        session?.invalidateAndCancel()
        session = nil
        busy = false
        status = ""
    }

    func install(release:AppRelease) async {
        guard !busy else { return }
        guard let dmgURL = release.dmgURL else {
            NSWorkspace.shared.open(release.pageURL)
            return
        }
        let targetApp = Bundle.main.bundleURL
        let parentDir = targetApp.deletingLastPathComponent()
        guard targetApp.pathExtension == "app", FileManager.default.isWritableFile(atPath:parentDir.path) else {
            errorText = "当前安装目录无写入权限，请使用手动下载 DMG 安装"
            return
        }

        busy = true; progress = 0; errorText = ""; status = "正在连接下载服务器…"
        let tmpDMG = FileManager.default.temporaryDirectory.appendingPathComponent("SoundHarbor-\(release.version)-update.dmg")
        let mountDir = FileManager.default.temporaryDirectory.appendingPathComponent("sh-mnt-\(UUID().uuidString)")
        try? FileManager.default.removeItem(at:tmpDMG)

        do {
            // 1. Download DMG with multi-mirror fallback (CN mirrors + GitHub direct)
            let downloaded = try await downloadWithMirrors(dmgURL)
            try FileManager.default.moveItem(at:downloaded, to:tmpDMG)

            // 2. Quietly & instantly mount DMG (-noverify -noautoopen -readonly prevents hang)
            status = "正在校验安装包…"
            try FileManager.default.createDirectory(at:mountDir, withIntermediateDirectories:true)
            let mounted = await runShell("/usr/bin/hdiutil", ["attach", tmpDMG.path, "-nobrowse", "-noverify", "-noautoopen", "-readonly", "-quiet", "-mountpoint", mountDir.path])
            guard mounted else { throw Problem("无法挂载下载的安装包，请重试或手动下载") }

            let newApp = mountDir.appendingPathComponent("声屿.app")
            guard FileManager.default.fileExists(atPath:newApp.path) else {
                _ = await runShell("/usr/bin/hdiutil", ["detach", mountDir.path, "-force"])
                throw Problem("安装包内未找到声屿应用")
            }

            // 3. Verify Mach-O signature integrity before touching the current app
            let valid = await runShell("/usr/bin/codesign", ["--verify", "--deep", "--strict", newApp.path])
            guard valid else {
                _ = await runShell("/usr/bin/hdiutil", ["detach", mountDir.path, "-force"])
                throw Problem("新版本签名完整性校验未通过")
            }

            // 4. Launch detached self-update swap script and quit current app
            status = "正在安装并重启声屿…"
            let pid = ProcessInfo.processInfo.processIdentifier
            let scriptPath = FileManager.default.temporaryDirectory.appendingPathComponent("sh-apply-\(UUID().uuidString).sh")
            let qTarget = Self.shQuote(targetApp.path)
            let qNew = Self.shQuote(newApp.path)
            let qMount = Self.shQuote(mountDir.path)
            let qDMG = Self.shQuote(tmpDMG.path)
            let qScript = Self.shQuote(scriptPath.path)
            let qStage = Self.shQuote(targetApp.path + ".updating")
            let qBackup = Self.shQuote(targetApp.path + ".backup")

            let script = """
            #!/bin/sh
            for i in $(seq 1 25); do
              kill -0 \(pid) 2>/dev/null || break
              sleep 0.2
            done
            kill -0 \(pid) 2>/dev/null && kill -9 \(pid) 2>/dev/null || true
            sleep 0.3
            rm -rf \(qStage) \(qBackup)
            if cp -R \(qNew) \(qStage); then
              mv \(qTarget) \(qBackup) && mv \(qStage) \(qTarget) && rm -rf \(qBackup) || mv \(qBackup) \(qTarget)
            fi
            /usr/bin/hdiutil detach \(qMount) -force >/dev/null 2>&1 || true
            rm -rf \(qMount) \(qDMG) \(qScript)
            open \(qTarget)
            """
            try script.write(to:scriptPath, atomically:true, encoding:.utf8)
            try FileManager.default.setAttributes([.posixPermissions:0o755], ofItemAtPath:scriptPath.path)

            let launcher = Process()
            launcher.executableURL = URL(fileURLWithPath:"/bin/sh")
            launcher.arguments = ["-c", "nohup \(qScript) >/dev/null 2>&1 &"]
            try launcher.run()

            try? await Task.sleep(for:.milliseconds(200))
            // Use exit(0) directly so an open SwiftUI modal sheet never blocks NSApp.terminate(nil)
            exit(0)
        } catch {
            try? FileManager.default.removeItem(at:tmpDMG)
            busy = false
            status = ""
            if (error as NSError).code != NSURLErrorCancelled {
                errorText = error.localizedDescription
            }
        }
    }

    private func downloadWithMirrors(_ dmgURL:URL) async throws -> URL {
        let raw = dmgURL.absoluteString
        let candidates:[URL] = [
            URL(string:"https://gh-proxy.com/" + raw),
            URL(string:"https://ghfast.top/" + raw),
            dmgURL
        ].compactMap { $0 }
        var lastError:Error = Problem("下载失败，请稍后重试")
        for (idx, url) in candidates.enumerated() {
            status = idx < candidates.count - 1 ? "正在通过加速节点下载…" : "正在从 GitHub 直连下载…"
            progress = 0
            dlStartTime = Date()
            do {
                return try await downloadFile(from:url)
            } catch {
                if (error as NSError).code == NSURLErrorCancelled { throw error }
                lastError = error
            }
        }
        throw lastError
    }

    private func downloadFile(from url:URL) async throws -> URL {
        try await withCheckedThrowingContinuation { cont in
            self.continuation = cont
            let cfg = URLSessionConfiguration.ephemeral
            cfg.timeoutIntervalForRequest = 15
            cfg.timeoutIntervalForResource = 600
            let sess = URLSession(configuration:cfg, delegate:self, delegateQueue:.main)
            self.session = sess
            var req = URLRequest(url:url)
            req.setValue("SoundHarbor-macOS/\(AppUpdater.currentVersion)", forHTTPHeaderField:"User-Agent")
            let task = sess.downloadTask(with:req)
            self.downloadTask = task
            task.resume()
        }
    }

    nonisolated func urlSession(_ session:URLSession, downloadTask:URLSessionDownloadTask, didWriteData bytesWritten:Int64, totalBytesWritten:Int64, totalBytesExpectedToWrite:Int64) {
        Task { @MainActor in
            let elapsed = max(0.2, Date().timeIntervalSince(self.dlStartTime))
            let mbps = (Double(totalBytesWritten) / 1_048_576.0) / elapsed
            if totalBytesExpectedToWrite > 0 {
                let p = Double(totalBytesWritten) / Double(totalBytesExpectedToWrite)
                self.progress = min(1.0, max(0.0, p))
                let doneMB = Double(totalBytesWritten) / 1_048_576.0
                let totalMB = Double(totalBytesExpectedToWrite) / 1_048_576.0
                self.status = String(format:"正在下载新版… %.1f / %.1f MB (%.1f MB/s)", doneMB, totalMB, mbps)
            } else {
                let doneMB = Double(totalBytesWritten) / 1_048_576.0
                self.status = String(format:"正在下载新版… %.1f MB (%.1f MB/s)", doneMB, mbps)
            }
        }
    }

    nonisolated func urlSession(_ session:URLSession, downloadTask:URLSessionDownloadTask, didFinishDownloadingTo location:URL) {
        let statusCode = (downloadTask.response as? HTTPURLResponse)?.statusCode ?? 200
        let fileSize = (try? FileManager.default.attributesOfItem(atPath:location.path)[.size] as? Int64) ?? 0
        guard (200...299).contains(statusCode), fileSize > 1_000_000 else {
            Task { @MainActor in
                self.continuation?.resume(throwing:Problem("下载节点返回异常，正在切换节点"))
                self.continuation = nil
                self.session?.finishTasksAndInvalidate()
                self.session = nil
            }
            return
        }
        let safeCopy = FileManager.default.temporaryDirectory.appendingPathComponent("sh-dl-\(UUID().uuidString).dmg")
        do {
            try FileManager.default.moveItem(at:location, to:safeCopy)
            Task { @MainActor in
                self.continuation?.resume(returning:safeCopy)
                self.continuation = nil
                self.session?.finishTasksAndInvalidate()
                self.session = nil
            }
        } catch {
            Task { @MainActor in
                self.continuation?.resume(throwing:error)
                self.continuation = nil
                self.session?.finishTasksAndInvalidate()
                self.session = nil
            }
        }
    }

    nonisolated func urlSession(_ session:URLSession, task:URLSessionTask, didCompleteWithError error:Error?) {
        guard let error else { return }
        Task { @MainActor in
            self.continuation?.resume(throwing:error)
            self.continuation = nil
            self.session?.finishTasksAndInvalidate()
            self.session = nil
        }
    }

    private func runShell(_ exe:String, _ args:[String]) async -> Bool {
        await Task.detached(priority:.userInitiated) {
            let p = Process()
            p.executableURL = URL(fileURLWithPath:exe)
            p.arguments = args
            p.standardInput = FileHandle.nullDevice
            p.standardOutput = FileHandle.nullDevice
            p.standardError = FileHandle.nullDevice
            do {
                try p.run()
                p.waitUntilExit()
                return p.terminationStatus == 0
            } catch { return false }
        }.value
    }

    private static func shQuote(_ s:String) -> String {
        "'" + s.replacingOccurrences(of:"'", with:"'\\''") + "'"
    }
}

struct UpdateSheet:View {
    let release:AppRelease
    @StateObject private var installer = SelfInstaller()
    @Environment(\.dismiss) var dismiss

    var body:some View {
        VStack(alignment:.leading,spacing:18) {
            HStack(spacing:14) {
                Vinyl(size:44)
                VStack(alignment:.leading,spacing:3) {
                    Text("发现新版本 v\(release.version)").font(.system(size:20,weight:.bold)).foregroundStyle(primaryInk)
                    Text("当前版本 v\(AppUpdater.currentVersion) · 支持应用内自动下载并重启安装").font(.system(size:12.5)).foregroundStyle(secondaryInk)
                }
                Spacer()
                IconButton("xmark","关闭"){
                    installer.cancel()
                    dismiss()
                }.keyboardShortcut(.cancelAction)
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
                .frame(maxHeight:220)
                .background(cardBG,in:RoundedRectangle(cornerRadius:12,style:.continuous))
                .overlay(RoundedRectangle(cornerRadius:12,style:.continuous).stroke(hairline,lineWidth:1))
            }

            if installer.busy {
                VStack(alignment:.leading,spacing:8) {
                    ProgressView(value:installer.progress > 0 ? installer.progress : nil)
                        .progressViewStyle(.linear)
                        .tint(accentInk)
                    Text(installer.status).font(.system(size:12.5,weight:.medium)).foregroundStyle(secondaryInk)
                }
                .padding(12)
                .background(cardBG,in:RoundedRectangle(cornerRadius:10,style:.continuous))
                .overlay(RoundedRectangle(cornerRadius:10,style:.continuous).stroke(hairline,lineWidth:1))
            }else if !installer.errorText.isEmpty {
                HStack(spacing:8) {
                    Image(systemName:"exclamationmark.triangle.fill").foregroundStyle(.orange)
                    Text(installer.errorText).font(.system(size:12.5)).foregroundStyle(primaryInk)
                }
                .padding(11)
                .background(cardBG,in:RoundedRectangle(cornerRadius:10,style:.continuous))
                .overlay(RoundedRectangle(cornerRadius:10,style:.continuous).stroke(Color.orange.opacity(0.3),lineWidth:1))
            }

            HStack(spacing:10) {
                Button("手动下载") {
                    NSWorkspace.shared.open(release.dmgURL ?? release.pageURL)
                }.buttonStyle(ActionStyle()).disabled(installer.busy)
                Spacer()
                if installer.busy {
                    Button("取消") { installer.cancel() }.buttonStyle(ActionStyle())
                }else{
                    Button("稍后提醒") { dismiss() }.buttonStyle(ActionStyle())
                    Button {
                        Task { await installer.install(release:release) }
                    } label: {
                        Label("立即更新并重启",systemImage:"arrow.triangle.2.circlepath.circle.fill")
                    }.buttonStyle(ActionStyle(strong:true)).keyboardShortcut(.defaultAction)
                }
            }
        }
        .padding(24)
        .frame(width:500)
        .background(mainBG)
    }
}
