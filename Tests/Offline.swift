import Foundation

struct Problem:LocalizedError {
    let message:String
    init(_ m:String){message=m}
    var errorDescription:String?{message}
}
@main struct OfflineTest {
    @MainActor static func main() async throws {
        let bin=try SourcePackage.location()
        try SourcePackage.validate(bin)
        let rpc=PluginRPC()
        let vault=SourceVault(true)
        rpc.handle={method,params in
            if method=="host.log"{return [:]}
            return try vault.serve(method,params)
        }
        try rpc.begin(bin)
        defer{rpc.stop()}
        try await rpc.handshake()
        let status=try await rpc.call("source.auth.status")
        precondition(status["state"] as? String=="signedOut")
        print("PASS standalone offline handshake/guest, no install/cache or sign-in")
    }
}
