import SwiftUI
import AppKit
import ImageIO

func adaptive(_ day:UInt32,_ night:UInt32)->Color{
    Color(nsColor:NSColor(name:nil){appearance in
        let n=appearance.bestMatch(from:[.aqua,.darkAqua]) == .darkAqua ? night:day
        return NSColor(srgbRed:CGFloat(n>>16)/255,green:CGFloat((n>>8)&255)/255,blue:CGFloat(n&255)/255,alpha:1)
    })
}

let accentInk=adaptive(0xd9452c,0xff6b52)
let accentSoft=adaptive(0xfdece8,0x361d19)
let hairline=Color.primary.opacity(0.08)
let subtleBorder=Color.primary.opacity(0.06)
let mainBG=adaptive(0xfaf9f7,0x141416)
let cardBG=adaptive(0xffffff,0x1e1e22)
let cardHoverBG=adaptive(0xf4f2ee,0x27272c)
let sidebarBG=adaptive(0xf2f1ed,0x1a1a1d)
let selectedBG=adaptive(0xe6e3dc,0x2c2c31)
let primaryInk=adaptive(0x1c1c1e,0xf5f5f7)
let secondaryInk=adaptive(0x6e6e73,0x98989f)
let recordLabel=Color(red:0.90,green:0.29,blue:0.18)

struct Vinyl:View {
    var size:CGFloat=35
    var spinning:Bool=false
    var body:some View{
        ZStack{
            Circle().fill(AngularGradient(colors:[Color(white:0.06),Color(white:0.24),Color(white:0.08),Color(white:0.05),Color(white:0.28),Color(white:0.10),Color(white:0.06)],center:.center))
            ForEach(0..<10){i in
                Circle().stroke(Color.white.opacity(i%3==0 ? 0.16:0.07),lineWidth:0.5).padding(size*(0.05+0.024*CGFloat(i)))
            }
            Circle().fill(LinearGradient(colors:[recordLabel,accentInk],startPoint:.topLeading,endPoint:.bottomTrailing)).padding(size*0.30)
            Circle().fill(Color.white.opacity(0.92)).padding(size*0.44)
        }.frame(width:size,height:size).shadow(color:.black.opacity(0.18),radius:size*0.08,y:size*0.04)
    }
}

struct Badge:View{
    let s:Service
    var size:CGFloat=28
    var body:some View{
        ZStack{
            RoundedRectangle(cornerRadius:size*0.26,style:.continuous)
                .fill(LinearGradient(colors:[s.tint.opacity(0.92),s.tint],startPoint:.topLeading,endPoint:.bottomTrailing))
            Image(systemName:s.symbol)
                .font(.system(size:size*0.50,weight:.semibold))
                .foregroundStyle(.white)
        }.frame(width:size,height:size)
            .shadow(color:s.tint.opacity(0.24),radius:4,y:2)
    }
}

struct SourcePill:View{
    let s:Service
    var body:some View{
        HStack(spacing:5){
            Image(systemName:s.symbol).font(.system(size:10,weight:.semibold)).foregroundStyle(s.tint)
            Text(s.short).font(.system(size:11,weight:.medium)).foregroundStyle(primaryInk.opacity(0.82)).lineLimit(1)
        }
        .padding(.horizontal,8).padding(.vertical,4)
        .background(s.tint.opacity(0.10),in:Capsule())
    }
}

final class CoverCache:@unchecked Sendable {
    static let shared = CoverCache()
    private let mem = NSCache<NSString, NSImage>()
    private let lock = NSLock()
    private var inflight = [String: Task<NSImage?, Never>]()

    private init() {
        mem.countLimit = 320
        mem.totalCostLimit = 40 * 1024 * 1024
    }

    func normalizedURL(_ raw: String, pixelSize: Int) -> URL? {
        var s = raw.replacingOccurrences(of: "http://", with: "https://")
        guard !s.isEmpty else { return nil }
        if pixelSize <= 220 {
            if s.contains("music.126.net") {
                if let q = s.range(of: "?param=") { s = String(s[..<q.lowerBound]) + "?param=160y160" }
                else if !s.contains("?") { s += "?param=160y160" }
            } else if s.contains("y.gtimg.cn") {
                s = s.replacingOccurrences(of: "T002R800x800M000", with: "T002R150x150M000")
                    .replacingOccurrences(of: "T002R500x500M000", with: "T002R150x150M000")
                    .replacingOccurrences(of: "T002R300x300M000", with: "T002R150x150M000")
            }
        }
        return URL(string: s)
    }

    func cached(_ raw: String, pixelSize: Int) -> NSImage? {
        let key = "\(pixelSize)|\(raw)" as NSString
        return mem.object(forKey: key)
    }

    func load(_ raw: String, pixelSize: Int) async -> NSImage? {
        let keyStr = "\(pixelSize)|\(raw)"
        let key = keyStr as NSString
        if let hit = mem.object(forKey: key) { return hit }
        guard let url = normalizedURL(raw, pixelSize: pixelSize) else { return nil }

        let task: Task<NSImage?, Never> = {
            lock.lock()
            defer { lock.unlock() }
            if let existing = inflight[keyStr] { return existing }
            let t = Task.detached(priority: .utility) { () -> NSImage? in
                guard let (data, _) = try? await URLSession.shared.data(from: url), !data.isEmpty else { return nil }
                return Self.downsample(data: data, maxPixelSize: pixelSize)
            }
            inflight[keyStr] = t
            return t
        }()

        let img = await task.value
        lock.lock()
        inflight.removeValue(forKey: keyStr)
        lock.unlock()

        if let img {
            let cost = max(1, pixelSize * pixelSize * 4)
            mem.setObject(img, forKey: key, cost: cost)
        }
        return img
    }

    func clear() {
        mem.removeAllObjects()
    }

    private static func downsample(data: Data, maxPixelSize: Int) -> NSImage? {
        let opts: [CFString: Any] = [kCGImageSourceShouldCache: false]
        guard let src = CGImageSourceCreateWithData(data as CFData, opts as CFDictionary) else {
            return NSImage(data: data)
        }
        let thumbOpts: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: max(64, maxPixelSize)
        ]
        if let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, thumbOpts as CFDictionary) {
            return NSImage(cgImage: cg, size: NSSize(width: cg.width, height: cg.height))
        }
        return NSImage(data: data)
    }
}

struct Cover:View, Equatable {
    var url:String?
    var radius:CGFloat=8
    var pixelSize:Int=200

    static func ==(lhs:Self,rhs:Self)->Bool {
        lhs.url == rhs.url && lhs.radius == rhs.radius && lhs.pixelSize == rhs.pixelSize
    }

    @State private var loaded:NSImage?
    @State private var loadedURL:String?

    var body:some View{
        let immediate:NSImage? = {
            if let u = url, !u.isEmpty {
                if loadedURL == u, let img = loaded { return img }
                return CoverCache.shared.cached(u, pixelSize: pixelSize)
            }
            return nil
        }()
        Color.clear.aspectRatio(1,contentMode:.fit).overlay{
            if let img = immediate {
                Image(nsImage:img).resizable().scaledToFill()
            }else{
                ZStack{
                    LinearGradient(colors:[selectedBG,sidebarBG],startPoint:.topLeading,endPoint:.bottomTrailing)
                    Image(systemName:"music.note").font(.title3).foregroundStyle(.tertiary)
                }
            }
        }
        .clipShape(RoundedRectangle(cornerRadius:radius,style:.continuous))
        .overlay(RoundedRectangle(cornerRadius:radius,style:.continuous).stroke(subtleBorder,lineWidth:0.8))
        .task(id:url) {
            guard let u = url, !u.isEmpty else { loaded = nil; loadedURL = nil; return }
            if let hit = CoverCache.shared.cached(u, pixelSize: pixelSize) {
                loaded = hit; loadedURL = u; return
            }
            if let img = await CoverCache.shared.load(u, pixelSize: pixelSize) {
                loaded = img; loadedURL = u
            }
        }
    }
}

struct IconButton:View{
    var symbol:String
    var text:String
    var on:Bool=false
    var size:CGFloat=15
    var action:()->Void
    @State private var hover=false
    init(_ symbol:String,_ text:String,_ on:Bool=false,size:CGFloat=15,_ action:@escaping ()->Void){
        self.symbol=symbol;self.text=text;self.on=on;self.size=size;self.action=action
    }
    var body:some View{
        Button(action:action){
            Image(systemName:symbol)
                .font(.system(size:size,weight:.medium))
                .frame(width:32,height:32)
                .foregroundStyle(on ? accentInk : primaryInk.opacity(hover ? 1.0:0.78))
                .background(hover ? Color.primary.opacity(0.07) : (on ? accentInk.opacity(0.10):Color.clear),in:RoundedRectangle(cornerRadius:8,style:.continuous))
                .contentShape(Rectangle())
        }.buttonStyle(.plain).help(text).accessibilityLabel(text).onHover{hover=$0}.animation(.easeOut(duration:0.12),value:hover)
    }
}

struct ActionStyle:ButtonStyle {
    var strong=false
    func makeBody(configuration:Configuration)->some View{
        configuration.label
            .font(.system(size:13,weight:.semibold))
            .padding(.horizontal,15).frame(height:32)
            .foregroundStyle(strong ? Color.white:primaryInk)
            .background(
                strong
                    ? AnyShapeStyle(LinearGradient(colors:[accentInk,recordLabel],startPoint:.topLeading,endPoint:.bottomTrailing))
                    : AnyShapeStyle(cardBG),
                in:Capsule()
            )
            .overlay(Capsule().stroke(strong ? Color.clear:hairline,lineWidth:1))
            .shadow(color:strong ? accentInk.opacity(0.25):.black.opacity(0.04),radius:strong ? 6:3,y:strong ? 3:1)
            .scaleEffect(configuration.isPressed ? 0.97:1)
            .opacity(configuration.isPressed ? 0.85:1)
            .animation(.easeOut(duration:0.12),value:configuration.isPressed)
    }
}

struct TextTab:View{
    var title:String
    var selected:Bool
    var action:()->Void
    @State private var over=false
    var body:some View{
        Button(action:action){
            Text(title)
                .font(.system(size:13,weight:selected ? .semibold:.medium))
                .foregroundStyle(selected ? Color.white : (over ? primaryInk:secondaryInk))
                .padding(.horizontal,14).frame(height:30)
                .background(selected ? primaryInk : (over ? Color.primary.opacity(0.06):Color.clear),in:Capsule())
                .contentShape(Capsule())
        }.buttonStyle(.plain).onHover{over=$0}.animation(.easeOut(duration:0.14),value:selected).animation(.easeOut(duration:0.12),value:over)
    }
}
