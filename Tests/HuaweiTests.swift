import Foundation

@MainActor func validateHuaweiHost()throws{
    func status(_ version:String,_ digest:String?)->SourcePackage.Status{
        SourcePackage.compare(.init(assets:[.init(name:"huawei-"+version+"-darwin-arm64.zip",digest:digest)]))
    }
    precondition(status(SourcePackage.version,"sha256:"+SourcePackage.zipHash) == .latest)
    precondition(status("1.1.0",nil) == .newer("1.1.0"))
    precondition(status("1.0.0","sha256:"+String(repeating:"a",count:64)) == .revised)
    precondition(status("1.0.0",nil) == .unknown)
    precondition(status("1.1.0-beta",nil) == .unknown)
    precondition(SourcePackage.compare(.init(assets:[])) == .unknown)
    let path=try SourcePackage.location()
    precondition(path.path.hasSuffix(".app/Contents/MacOS/huawei-source"))
    try SourcePackage.validate(path)
    print("PASS bundled location, digest, release comparisons")
    var frames=PluginFrames()
    let small=try PluginFrames.frame(["jsonrpc":"2.0","id":"p:1","result":["title":"华为音乐"]])
    var decoded=[Fields]()
    for byte in small{decoded += try frames.read(Data([byte]))}
    precondition(decoded.count==1)
    let pair=try frames.read(small+small)
    precondition(pair.count==2)
    var invalid=PluginFrames()
    precondition((try? invalid.read(Data("Content-Length: 16777217\r\n\r\n".utf8)))==nil)
    let test=SourceVault(true)
    let token=test.start()
    let p:Fields=["key":"test","ifRevision":0,"writeToken":token,"value":Data("example".utf8).base64EncodedString()]
    _=try test.serve("host.session.set",p)
    precondition((try? test.serve("host.session.set",p))==nil)
    test.cancel()
    precondition((try? test.serve("host.session.set",p))==nil)
    let canceled=try test.serve("host.session.get",p)
    precondition(canceled["exists"] as? Bool==false)
    var fresh=p;fresh["writeToken"]=test.start()
    _=try test.serve("host.session.set",fresh)
    try test.commit()
    let saved=try test.serve("host.session.get",p)
    precondition(saved["exists"] as? Bool==true)
    try test.clear()
    let empty=try test.serve("host.session.get",p)
    precondition(empty["exists"] as? Bool==false)
    let example="https://mock.dbankcdn.cn/test"
    precondition((try? HuaweiSource.playable(["url":example,"access":"preview"]))==nil)
    precondition((try? HuaweiSource.playable(["url":example,"access":"full"]))?.url==example)
    precondition(HuaweiSource.resource("https://dbankcdn.cn.invalid/")==nil)
    precondition(HuaweiSource.resource("https://localhost:8443/")==nil)
    print("PASS frames, cancellation, write isolation, persistence simulation, logout, restricted URL, preview")
}
