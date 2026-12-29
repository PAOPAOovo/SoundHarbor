import Foundation
import SwiftUI
import Security
import MusicKit
import CoreImage.CIFilterBuiltins

enum Service: String,Codable,CaseIterable,Identifiable {
    case huawei, netease, qq, kugou, kuwo, bilibili, apple
    var id:String {rawValue}
    var name:String {
        switch self {
        case .huawei:return "华为音乐"
        case .netease:return "网易云音乐"
        case .qq:return "QQ 音乐"
        case .kugou:return "酷狗音乐"
        case .kuwo:return "酷我音乐"
        case .bilibili:return "哔哩哔哩"
        case .apple:return "Apple Music"
        }
    }
    var short:String {
        switch self {
        case .netease:return "网易云"
        case .kugou:return "酷狗"
        case .kuwo:return "酷我"
        case .bilibili:return "B站"
        default:return name
        }
    }
    var tint:Color {
        switch self {
        case .huawei:return Color(red:0.79,green:0.05,blue:0.16)
        case .netease:return Color(red:0.89,green:0.22,blue:0.24)
        case .qq:return Color(red:0,green:0.61,blue:0.4)
        case .kugou:return Color(red:0.07,green:0.49,blue:0.96)
        case .kuwo:return Color(red:0.93,green:0.65,blue:0.05)
        case .bilibili:return Color(red:0.98,green:0.44,blue:0.60)
        case .apple:return .pink
        }
    }
    var symbol:String {
        switch self {
        case .huawei:return "waveform"
        case .netease:return "waveform.circle.fill"
        case .qq:return "music.note"
        case .kugou:return "k.circle.fill"
        case .kuwo:return "headphones"
        case .bilibili:return "play.tv.fill"
        case .apple:return "apple.logo"
        }
    }
    var qr:Bool {self == .netease || self == .qq || self == .kugou || self == .bilibili}
    var hasDaily:Bool {self == .netease || self == .qq || self == .kugou}
    var hasMine:Bool {self == .netease || self == .qq || self == .kugou || self == .bilibili || self == .huawei}
    static let active:[Service] = [.netease,.qq,.kugou,.kuwo,.bilibili,.apple]
}
struct Track:Codable,Identifiable,Hashable {
    var id:String, source:Service,title:String,artist:String
    var album:String?,cover:String?,duration:Double?,vip:Bool?,region:String?
    var key:String {"\(source.rawValue)/\(id)"}
}
struct Mix:Codable,Identifiable {
    var id:String,source:Service,name:String,cover:String?
    var key:String {"\(source.rawValue)/\(id)"}
}
struct Artist:Codable,Identifiable,Hashable {
    var id:String,source:Service,name:String
    var avatar:String?,alias:String?,songCount:Int?,albumCount:Int?
    var key:String {"\(source.rawValue)/\(id)"}
}
struct LyricWord:Codable,Hashable {
    var start:Double, duration:Double, text:String
}
struct LyricLine:Codable,Identifiable,Hashable {
    var time:Double, text:String, translation:String?
    var words:[LyricWord]?
    var id:String {"\(time)|\(text)"}
}
enum LyricFontStyle:String,CaseIterable,Identifiable {
    case system, songti, kaiti
    var id:String {rawValue}
    var title:String {
        switch self {
        case .system: "默认"
        case .songti: "宋体"
        case .kaiti: "楷体"
        }
    }
    func nsFont(size:CGFloat, bold:Bool) -> NSFont {
        switch self {
        case .kaiti:
            return NSFont(name: bold ? "STKaitiSC-Bold" : "STKaitiSC-Regular", size: size)
                ?? NSFont(name: "STKaiti", size: size)
                ?? .systemFont(ofSize: size, weight: bold ? .semibold : .regular)
        case .songti:
            return NSFont(name: bold ? "STSongti-SC-Bold" : "STSongti-SC-Regular", size: size)
                ?? NSFont(name: "STSong", size: size)
                ?? .systemFont(ofSize: size, weight: bold ? .semibold : .regular)
        case .system:
            return .systemFont(ofSize: size, weight: bold ? .semibold : .regular)
        }
    }
}
struct Profile:Codable {var nickname:String;var vipType:Int?}
struct Reply:Decodable {
    var id:Int?,error:String?,status:String?,profile:Profile?,expired:Bool?
    var qrText:String?,image:String?,vault:String?
    var tracks:[Track]?,playlists:[Mix]?,artists:[Artist]?,lyrics:[LyricLine]?,cookies:[String:String]?,url:String?,level:String?,more:Bool?,cursor:String?
    var qr:NSImage? {
        if let image,let d=Data(base64Encoded:image){return NSImage(data:d)}
        guard let qrText,!qrText.isEmpty else{return nil}
        let filter=CIFilter.qrCodeGenerator()
        filter.message=Data(qrText.utf8)
        guard let output=filter.outputImage?.transformed(by:CGAffineTransform(scaleX:9,y:9)),
              let cg=CIContext().createCGImage(output, from:output.extent) else{return nil}
        return NSImage(cgImage:cg,size:.zero)
    }
}
struct Problem:LocalizedError {
    let message:String
    init(_ m:String){message=m}
    var errorDescription:String?{message}
}

enum Vault {
    private static var fileURL:URL {
        let base=FileManager.default.urls(for:.applicationSupportDirectory,in:.userDomainMask).first
            ?? URL(fileURLWithPath:NSHomeDirectory()).appendingPathComponent("Library/Application Support")
        let dir=base.appendingPathComponent("SoundHarbor",isDirectory:true)
        try? FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        return dir.appendingPathComponent("sessions-v1.dat")
    }
    static func read()throws->String {
        let url=fileURL
        guard FileManager.default.fileExists(atPath:url.path) else{return ""}
        guard let data=try? Data(contentsOf:url) else{return ""}
        return data.base64EncodedString()
    }
    static func save(_ v:String)->Bool {
        guard let data=Data(base64Encoded:v),let value=try? JSONSerialization.jsonObject(with:data) as? [String:Any],let accounts=value["sessions"] as? [String:Any] else{return false}
        let url=fileURL
        if accounts.isEmpty {
            try? FileManager.default.removeItem(at:url)
            return true
        }
        do {
            try data.write(to:url,options:.atomic)
            try? FileManager.default.setAttributes([.posixPermissions:0o600],ofItemAtPath:url.path)
            return true
        } catch {
            return false
        }
    }
}

@MainActor final class Catalog {
    let huawei=HuaweiSource()
    private let input=Pipe(),output=Pipe(),process=Process()
    private var pending=[Int:CheckedContinuation<Reply,Error>]()
    private var serial=0
    private var startError:String?
    private var buffer=Data()
    var notice:((String)->Void)?
    #if QA
    let check = CommandLine.arguments.contains("--smoke")
    #else
    let check = false
    #endif
    init(){
        do{
            let state=check ? "" : try Vault.read()
            guard let app=Bundle.main.executableURL,let script=Bundle.main.url(forResource:"catalog",withExtension:"cjs") else{throw Problem("安装包不完整")}
            process.executableURL=app.deletingLastPathComponent().appendingPathComponent("catalog-host")
            process.arguments=[script.path]
            process.environment=["LANG":"zh_CN.UTF-8","PATH":"/usr/bin:/bin"]
            process.standardInput=input
            process.standardOutput=output
            process.standardError=FileHandle.nullDevice
            try process.run()
            let reader=output.fileHandleForReading
            Task.detached{[weak self] in
                while true {
                    let d=reader.availableData
                    if d.isEmpty {await self?.lost();break}
                    await self?.receive(d)
                }
            }
            try write(["id":0,"op":"initialize","arg":state])
        }catch{startError=error.localizedDescription}
    }
    func stop(){huawei.stop();try? input.fileHandleForWriting.close(); if process.isRunning {process.terminate()}}
    private func lost(){
        startError="平台连接已断开，请重新打开声屿"
        for k in Array(pending.keys){pending.removeValue(forKey:k)?.resume(throwing:Problem(startError!))}
    }
    private func write(_ msg:[String:Any])throws{
        guard process.isRunning else{throw Problem("音乐服务未启动")}
        var d=try JSONSerialization.data(withJSONObject:msg)
        d.append(10)
        try input.fileHandleForWriting.write(contentsOf:d)
    }
    private func receive(_ d:Data){
        buffer.append(d)
        while let i=buffer.firstIndex(of:10){
            let line=Data(buffer[..<i])
            buffer.removeSubrange(...i)
            guard let res=try? JSONDecoder().decode(Reply.self,from:line) else{
                if let obj=try? JSONSerialization.jsonObject(with:line) as? [String:Any],let id=obj["id"] as? Int{
                    pending.removeValue(forKey:id)?.resume(throwing:Problem("无法读取平台返回的数据"))
                }
                continue
            }
            if let vault=res.vault,!check,!Vault.save(vault){
                notice?("钥匙串保存失败，登录或退出状态可能无法保留")
            }
            if let id=res.id,let waiter=pending.removeValue(forKey:id){
                if let msg=res.error{waiter.resume(throwing:Problem(msg))}else{waiter.resume(returning:res)}
            }
        }
    }
    func request(_ s:Service,_ op:String,_ arg:String="",offset:Int=0,quality:String="exhigh",cursor:String="",track:Track?=nil)async throws->Reply{
        if s == .huawei{return try await huawei.request(op,arg,offset:offset,cursor:cursor,quality:quality,track:track)}
        if s == .apple {return try await AppleCatalog.query(op,arg)}
        if let startError{throw Problem(startError)}
        serial+=1
        let id=serial
        return try await withCheckedThrowingContinuation { c in
            pending[id]=c
            do{try write(["id":id,"source":s.rawValue,"op":op,"arg":arg,"offset":offset,"quality":quality])}
            catch{pending.removeValue(forKey:id)?.resume(throwing:error)}
            Task{[weak self] in
                try? await Task.sleep(for:.seconds(25))
                self?.pending.removeValue(forKey:id)?.resume(throwing:Problem("连接超时，请稍后重试"))
            }
        }
    }
}

@MainActor enum AppleCatalog {
    // Enabled in a provisioned MusicKit build only.
    static let enabled=Bundle.main.object(forInfoDictionaryKey:"HarborMusicKit") as? Bool == true
    static var authorized:Bool {enabled && MusicAuthorization.currentStatus == .authorized}
    static var songs=[String:Song]()
    static func login() async throws {
        guard enabled else{throw Problem("当前本地签名未启用 MusicKit，暂时仅支持查找曲目")}
        guard await MusicAuthorization.request() == .authorized else{throw Problem("请在系统设置中允许访问媒体与 Apple Music")}
        guard try await MusicSubscription.current.canPlayCatalogContent else{throw Problem("当前 Apple Music 账号没有可用的流媒体订阅")}
    }
    static func prepare(_ id:String)async throws ->Song{
        guard authorized else{throw Problem("此版本尚未获得 MusicKit 播放权限")}
        if let song=songs[id]{return song}
        let req=MusicCatalogResourceRequest<Song>(matching:\.id,equalTo:MusicItemID(id))
        guard let item=try await req.response().items.first else {throw Problem("该曲目在当前 Apple Music 地区不可用")}
        return item
    }
    struct Store:Decodable {
        struct Record:Decodable {var trackId:Int?,trackName:String?,artistName:String?,collectionName:String?,artworkUrl100:String?,trackTimeMillis:Double?}
        var results:[Record]
    }
    struct Chart:Decodable {
        struct Row:Decodable{var id:String,name:String,artistName:String,artworkUrl100:String?}
        struct Feed:Decodable{var results:[Row]}
        var feed:Feed
    }
    static func data(_ url:URL) async throws ->Data {
        let (d,r)=try await URLSession.shared.data(for:URLRequest(url:url,timeoutInterval:14))
        guard (r as? HTTPURLResponse)?.statusCode==200 else{throw Problem("Apple 目录暂时无法连接")}
        return d
    }
    static func query(_ op:String,_ text:String)async throws ->Reply {
        if op=="home" {
            let d=try await data(URL(string:"https://rss.marketingtools.apple.com/api/v2/cn/music/most-played/25/songs.json")!)
            let rows=try JSONDecoder().decode(Chart.self,from:d).feed.results
            return Reply(tracks:rows.map{Track(id:$0.id,source:.apple,title:$0.name,artist:$0.artistName,cover:$0.artworkUrl100,region:"中国榜单")})
        }
        guard op=="search" else{throw Problem("尚未支持此操作")}
        if authorized {
            var req=MusicCatalogSearchRequest(term:text,types:[Song.self])
            req.limit=25
            let items=try await req.response().songs
            return Reply(tracks:items.map {item in
                songs[item.id.rawValue]=item
                return Track(id:item.id.rawValue,source:.apple,title:item.title,artist:item.artistName,album:item.albumTitle,cover:item.artwork?.url(width:200,height:200)?.absoluteString,duration:item.duration)
            })
        }
        var url=URLComponents(string:"https://itunes.apple.com/search")!
        url.queryItems=["term":text,"country":"HK","media":"music","entity":"song","limit":"30"].map{URLQueryItem(name:$0.key,value:$0.value)}
        let d=try await data(url.url!)
        return Reply(tracks:try JSONDecoder().decode(Store.self,from:d).results.compactMap{r in
            guard let id=r.trackId,let title=r.trackName else{return nil}
            return Track(id:String(id),source:.apple,title:title,artist:r.artistName ?? "",album:r.collectionName,cover:r.artworkUrl100,duration:r.trackTimeMillis.map{$0/1000},region:"香港目录")
        })
    }
}
