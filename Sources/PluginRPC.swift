import Foundation
import CryptoKit
import Security

typealias Fields = [String:Any]

// The helper is part of the signed app. Never run a cached or downloaded file.
enum SourcePackage {
    static let version="1.1.0-sh"
    static let releases=URL(string:"https://github.com/PAOPAOovo/SoundHarbor/releases")!
    static let disclaimer=URL(string:"https://github.com/talongao/tinglan/blob/v0.0.3-build.64/docs/DISCLAIMER.md")!
    static let zipHash="62a3e12fda7a8a991ef0de3c0904af8c98c6eb56efd392d5b45cb5718d810d09"
    static let binHash="71b80eb640c102019d3a905bd4a845fbdd85f4b5a70af3a186f20a64d98be90b"
    static func digest(_ data:Data)->String{SHA256.hash(data:data).map{String(format:"%02x",$0)}.joined()}
    static func location()throws->URL{
        guard let dir=Bundle.main.executableURL?.deletingLastPathComponent() else{throw Problem("无法定位声屿安装目录")}
        return dir.appendingPathComponent("huawei-source")
    }
    static func validate(_ file:URL)throws{
        guard let info=try? file.resourceValues(forKeys:[.isRegularFileKey,.isSymbolicLinkKey,.fileSizeKey]),
              info.isRegularFile==true,info.isSymbolicLink != true,info.fileSize==6756864,
              FileManager.default.isExecutableFile(atPath:file.path),
              let bytes=try? Data(contentsOf:file),digest(bytes)==binHash
        else{throw Problem("内置华为音乐组件缺失或校验失败，请重新安装完整的声屿应用")}
    }
    struct Asset:Decodable {let name:String;let digest:String?}
    struct Release:Decodable {let assets:[Asset]}
    enum Status:Equatable {
        case latest, revised, newer(String), unknown
        var description:String{
            switch self{
            case .latest:return "已是最新稳定版"
            case .revised:return "上游已重新打包此版本，当前仍使用内置版"
            case .newer(let v):return "发现 "+v+" 版，当前仍使用内置版"
            case .unknown:return "未能确认最新版本"
            }
        }
    }
    static func compare(_ release:Release)->Status {
        let prefix="huawei-",suffix="-darwin-arm64.zip"
        let versions=release.assets.compactMap { asset -> (String,Asset)? in
            guard asset.name.hasPrefix(prefix),asset.name.hasSuffix(suffix) else{return nil}
            let number=String(asset.name.dropFirst(prefix.count).dropLast(suffix.count))
            let parts=number.split(separator:".",omittingEmptySubsequences:false)
            guard parts.count==3,parts.allSatisfy({!$0.isEmpty && $0.count<=6 && $0.allSatisfy({$0.isASCII && $0.isNumber})}) else{return nil}
            return (number,asset)
        }
        guard let (v,asset)=versions.max(by:{$0.0.compare($1.0,options:.numeric) == .orderedAscending}) else{return .unknown}
        if v.compare(version,options:.numeric) == .orderedDescending{return .newer(v)}
        guard v==version,let hash=asset.digest,hash.hasPrefix("sha256:"),hash.count==71 else{return .unknown}
        return hash=="sha256:"+zipHash ? .latest:.revised
    }
    // Explicit, read-only metadata check. Never fetch a plugin during login.
    static func check() async throws->Status{
        let config=URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies=false
        let session=URLSession(configuration:config)
        defer{session.finishTasksAndInvalidate()}
        var request=URLRequest(url:URL(string:"https://api.github.com/repos/talongao/tinglan/releases/latest")!,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:15)
        request.setValue("SoundHarbor-macOS",forHTTPHeaderField:"User-Agent")
        let (data,response)=try await session.data(for:request)
        guard (response as? HTTPURLResponse)?.statusCode==200 else{throw Problem("版本服务暂时不可用")}
        return compare(try JSONDecoder().decode(Release.self,from:data))
    }
}

struct PluginFrames {
    private var buffer=Data()
    static let marker=Data("\r\n\r\n".utf8)
    static let max=32*1024*1024
    static func frame(_ value:Fields)throws->Data{
        let data=try JSONSerialization.data(withJSONObject:value)
        guard data.count<=max else{throw Problem("插件请求超出限制")}
        return Data("Content-Length: \(data.count)\r\n\r\n".utf8)+data
    }
    mutating func read(_ input:Data)throws->[Fields]{
        buffer.append(input)
        var values=[Fields]()
        while let separator=buffer.range(of:Self.marker) {
            let header=String(decoding:buffer[..<separator.lowerBound],as:UTF8.self)
            let parts=header.lowercased().split(separator:":")
            guard header.utf8.count<=512,parts.count==2,parts[0]=="content-length",let size=Int(parts[1].trimmingCharacters(in:.whitespaces)),size>0,size<=Self.max else{throw Problem("插件数据头异常")}
            let start=separator.upperBound
            guard size<=buffer.endIndex-start else{return values}
            let end=start+size
            guard let msg=try JSONSerialization.jsonObject(with:buffer[start..<end]) as? Fields,msg["jsonrpc"] as? String=="2.0" else{throw Problem("插件消息异常")}
            values.append(msg)
            buffer.removeSubrange(..<end)
        }
        guard buffer.count<=512 else{throw Problem("插件帧过长")}
        return values
    }
}

@MainActor final class PluginRPC {
    private let process=Process(),input=Pipe(),output=Pipe()
    private var frames=PluginFrames()
    private var index=0
    private var pending=[String:CheckedContinuation<Fields,Error>]()
    private var closed=false
    var handle:((String,Fields) async throws->Fields)?
    var onExit:(()->Void)?
    var running:Bool{!closed && process.isRunning}
    func begin(_ path:URL) throws{
        try SourcePackage.validate(path)
        process.executableURL=path
        process.currentDirectoryURL=path.deletingLastPathComponent()
        process.environment=["PATH":"/usr/bin:/bin","LANG":"zh_CN.UTF-8"]
        process.standardInput=input;process.standardOutput=output;process.standardError=FileHandle.nullDevice
        try process.run()
        let reader=output.fileHandleForReading
        Task.detached{[weak self] in
            while true {
                let d=reader.availableData
                if d.isEmpty {await self?.stop();return}
                await self?.receive(d)
            }
        }
    }
    func stop(){
        guard !closed else{return}
        if process.isRunning{try? send(["method":"shutdown","params":Fields()])}
        closed=true
        try? input.fileHandleForWriting.close()
        if process.isRunning {process.terminate()}
        for key in Array(pending.keys){pending.removeValue(forKey:key)?.resume(throwing:Problem("华为音乐插件已断开"))}
        onExit?()
    }
    private func send(_ value:Fields)throws{
        guard running else{throw Problem("华为音乐插件未运行")}
        var msg=value;msg["jsonrpc"]="2.0"
        try input.fileHandleForWriting.write(contentsOf:PluginFrames.frame(msg))
    }
    func handshake()async throws {
        let services=["session","webview","log"]
        let result=try await call("initialize",["assignedId":"huawei","hostVersion":"1.0",
            "protocolVersion":["min":1,"max":1],"hostServices":services,
            "limits":["sessionValueBytes":1048576,"sessionTotalBytes":8388608,"sessionKeys":64]],timeout:10)
        guard result["protocolVersion"] as? Int==1,let desc=result["descriptor"] as? Fields,
              desc["id"] as? String=="huawei",let cap=desc["capabilities"] as? Fields,
              cap["search"] as? Bool==true,cap["resolve"] as? Bool==true,
              let needs=result["requiredHostServices"] as? [String],Set(needs).isSubset(of:Set(services))
        else{throw Problem("不兼容的听澜音源协议")}
        try send(["method":"initialized","params":["generation":1]])
    }
    func call(_ method:String,_ params:Fields=[:],timeout:Int=22)async throws->Fields{
        index+=1
        let id="h:\(index)"
        return try await withCheckedThrowingContinuation{c in
            pending[id]=c
            do{try send(["id":id,"method":method,"params":params])}
            catch{pending.removeValue(forKey:id)?.resume(throwing:error);return}
            Task{[weak self] in
                try? await Task.sleep(for:.seconds(timeout))
                guard let self,let call=self.pending.removeValue(forKey:id) else{return}
                try? self.send(["method":"$/cancelRequest","params":["id":id]])
                call.resume(throwing:Problem("华为音乐响应超时，请稍后重试"))
            }
        }
    }
    func receive(_ d:Data){
        do{
            for msg in try frames.read(d){
                guard let id=msg["id"] as? String else{continue}
                if let method=msg["method"] as? String{
                    let params=msg["params"] as? Fields ?? [:]
                    Task{[weak self] in
                        guard let self,let handle=self.handle else{return}
                        do{
                            let result=try await handle(method,params)
                            try self.send(["id":id,"result":result])
                        }catch{
                            try? self.send(["id":id,"error":["code":-32009,"message":"Host declined request"] as Fields])
                        }
                    }
                }else if let call=pending.removeValue(forKey:id) {
                    if let result=msg["result"] as? Fields{call.resume(returning:result)}
                    else if let list=msg["result"] as? [Fields]{call.resume(returning:["lines":list])}
                    else{
                        let code=(msg["error"] as? Fields)?["code"] as? Int ?? 0
                        let errors=[-32001:"请重新登录华为音乐",-32002:"华为音乐未找到该内容",-32003:"操作频繁，请稍后再试",-32004:"华为音乐暂不支持此操作",-32005:"华为音乐网络异常",-32006:"账号没有此曲目的播放权限",-32007:"华为音乐服务暂时不可用",-32009:"已取消华为音乐操作"]
                        call.resume(throwing:Problem(errors[code] ?? "华为音乐未能完成操作，请检查账号或稍后重试"))
                    }
                }
            }
        }catch{stop()}
    }
}

// The source owns the opaque session. The host only grants writes for one
// active login and commits after the source has confirmed successful sign-in.
@MainActor final class SourceVault {
    struct Slot:Codable{let value:String;let revision:Int}
    private let query:[String:Any]=[kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:"org.soundharbor.mac.huawei",kSecAttrAccount as String:"tinglan-v1"]
    private var items=[String:Slot]()
    private var staging:[String:Slot]?
    private var token=""
    let ephemeral:Bool
    init(_ ephemeral:Bool){self.ephemeral=ephemeral}
    func load()throws{
        if ephemeral{return}
        var q=query;q[kSecReturnData as String]=true
        var result:CFTypeRef?
        let status=SecItemCopyMatching(q as CFDictionary,&result)
        if status==errSecItemNotFound{items=[:];return}
        guard status==errSecSuccess,let d=result as? Data else{throw Problem("无法读取华为音乐的独立钥匙串")}
        items=try JSONDecoder().decode([String:Slot].self,from:d)
    }
    func start()->String{staging=items;token=UUID().uuidString;return token}
    func cancel(){staging=nil;token=""}
    func commit()throws{
        defer{cancel()}
        guard let entries=staging,!entries.isEmpty else{throw Problem("插件未保存会话")}
        if !ephemeral {
            let data=try JSONEncoder().encode(entries)
            var status=SecItemUpdate(query as CFDictionary,[kSecValueData as String:data] as CFDictionary)
            if status==errSecItemNotFound{
                var q=query;q[kSecValueData as String]=data
                q[kSecAttrAccessible as String]=kSecAttrAccessibleWhenUnlockedThisDeviceOnly
                status=SecItemAdd(q as CFDictionary,nil)
            }
            guard status==errSecSuccess else{throw Problem("无法保存华为音乐登录状态，请允许访问钥匙串")}
        }
        items=entries
    }
    func clear()throws{
        cancel()
        if !ephemeral {
            let status=SecItemDelete(query as CFDictionary)
            guard status==errSecSuccess || status==errSecItemNotFound else{throw Problem("钥匙串清除失败，请重试退出")}
        }
        items=[:]
    }
    func serve(_ method:String,_ p:Fields)throws->Fields{
        var entries=staging ?? items
        if method=="host.session.list"{return ["keys":Array(entries.keys)]}
        let denied=Problem("会话请求无效")
        guard let key=p["key"] as? String,!key.isEmpty,key.count<256 else{throw denied}
        let revision=entries[key]?.revision ?? 0
        if method=="host.session.get" {return ["value":entries[key]?.value ?? "","revision":revision,"exists":entries[key] != nil]}
        guard !token.isEmpty,p["writeToken"] as? String==token,staging != nil else{throw denied}
        let expected=p["ifRevision"] as? Int ?? 0
        if method=="host.session.delete",expected==0 || expected==revision{staging?[key]=nil;return [:]}
        guard method=="host.session.set",expected==revision,let v=p["value"] as? String,
              let raw=Data(base64Encoded:v),!raw.isEmpty,raw.count<=1048576 else{throw denied}
        entries[key]=Slot(value:v,revision:revision+1)
        guard entries.count<=64,entries.values.reduce(0,{$0+(Data(base64Encoded:$1.value)?.count ?? 0)})<=8388608 else{throw denied}
        staging=entries
        return ["revision":revision+1]
    }
}
