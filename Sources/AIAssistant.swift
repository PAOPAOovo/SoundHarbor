import Foundation

struct AIConfig:Sendable, Equatable {
    var enabled:Bool
    var baseURL:String
    var apiKey:String
    var model:String

    var isReady:Bool {
        guard enabled else { return false }
        let u = baseURL.trimmingCharacters(in:.whitespacesAndNewlines)
        let m = model.trimmingCharacters(in:.whitespacesAndNewlines)
        return !u.isEmpty && !m.isEmpty && (u.hasPrefix("http://") || u.hasPrefix("https://"))
    }

    var endpointURL:URL? {
        var s = baseURL.trimmingCharacters(in:.whitespacesAndNewlines)
        while s.hasSuffix("/") { s.removeLast() }
        if s.hasSuffix("/chat/completions") { return URL(string:s) }
        return URL(string:s + "/chat/completions")
    }
}

enum AIAssistant {
    private static func stripCodeFences(_ raw:String) -> String {
        var s = raw.trimmingCharacters(in:.whitespacesAndNewlines)
        if s.hasPrefix("```") {
            if let nl = s.firstIndex(of:"\n") {
                s = String(s[s.index(after:nl)...])
            }
            if let end = s.range(of:"```", options:.backwards) {
                s = String(s[..<end.lowerBound])
            }
        }
        return s.trimmingCharacters(in:.whitespacesAndNewlines)
    }

    private static func chat(system:String, user:String, config:AIConfig, timeout:TimeInterval = 12) async throws -> String {
        guard config.isReady, let url = config.endpointURL else {
            throw Problem("AI 接口地址或模型名称无效")
        }
        var req = URLRequest(url:url, cachePolicy:.reloadIgnoringLocalCacheData, timeoutInterval:timeout)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField:"Content-Type")
        let key = config.apiKey.trimmingCharacters(in:.whitespacesAndNewlines)
        if !key.isEmpty {
            req.setValue("Bearer \(key)", forHTTPHeaderField:"Authorization")
        }
        let body:[String:Any] = [
            "model": config.model.trimmingCharacters(in:.whitespacesAndNewlines),
            "temperature": 0.2,
            "max_tokens": 220,
            "messages": [
                ["role": "system", "content": system],
                ["role": "user", "content": user]
            ]
        ]
        req.httpBody = try JSONSerialization.data(withJSONObject:body)
        let (data, resp) = try await URLSession.shared.data(for:req)
        guard let http = resp as? HTTPURLResponse else { throw Problem("AI 服务无响应") }
        guard (200...299).contains(http.statusCode) else {
            let msg = (try? JSONSerialization.jsonObject(with:data) as? [String:Any])
                .flatMap { ($0["error"] as? [String:Any])?["message"] as? String }
            throw Problem(msg ?? "AI 接口返回状态码 \(http.statusCode)")
        }
        guard let obj = try JSONSerialization.jsonObject(with:data) as? [String:Any],
              let choices = obj["choices"] as? [[String:Any]],
              let first = choices.first,
              let message = first["message"] as? [String:Any],
              let content = message["content"] as? String else {
            throw Problem("AI 返回格式无法解析")
        }
        return stripCodeFences(content)
    }

    static func testConnection(config:AIConfig) async -> (ok:Bool, message:String) {
        var testCfg = config
        testCfg.enabled = true
        guard testCfg.isReady else { return (false, "请填写有效的 API 地址（http/https）和模型名称") }
        do {
            let reply = try await chat(
                system: "只回复 OK 两个字母。",
                user: "ping",
                config: testCfg,
                timeout: 10
            )
            return (true, "连接成功（\(reply.prefix(16))）")
        } catch {
            return (false, error.localizedDescription)
        }
    }

    /// Parses messy Bilibili titles (e.g. "P3 003. 稻香-周杰伦" or "【4K无损】某首神曲") into clean (title, artist).
    static func parseBiliTrack(title:String, album:String?, config:AIConfig) async -> (title:String, artist:String?)? {
        guard config.isReady else { return nil }
        let sys = """
        你是一个音乐元数据提取器。请从B站视频/分P标题中提取真实歌曲名和原唱歌手名。
        忽略 UP 主名、分P编号（如P3、003）、音质词（无损、4K、Hi-Res、歌词版、纯享、MV、合集）。
        严格只输出 JSON：{"title":"歌名","artist":"歌手"}；如果确实看不出歌名，返回 {"title":"","artist":""}。
        """
        let usr = "标题：\(title)\n合集/专辑：\(album ?? "")"
        guard let raw = try? await chat(system:sys, user:usr, config:config, timeout:8),
              let data = raw.data(using:.utf8),
              let obj = try? JSONSerialization.jsonObject(with:data) as? [String:Any] else {
            return nil
        }
        let parsedTitle = (obj["title"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
        let parsedArtist = (obj["artist"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
        guard !parsedTitle.isEmpty else { return nil }
        return (parsedTitle, parsedArtist.isEmpty ? nil : parsedArtist)
    }

    /// Turns a user's natural-language mood prompt + taste profile into targeted cross-platform search queries.
    static func recommendMoodQueries(note:String, topArtists:[String], presetTitle:String, config:AIConfig) async -> (label:String, queries:[String])? {
        guard config.isReady else { return nil }
        let sys = """
        你是一个懂华语与欧美音乐的私人 DJ。请根据用户今天的心情/场景和常听歌手，生成 4 个适合在音乐平台搜索的简短关键词（每个 2-6 个词，可以是具体歌曲、风格或场景词，不要解释）。
        严格只输出 JSON：{"label":"4到8字心情标题","queries":["关键词1","关键词2","关键词3","关键词4"]}。
        """
        let usr = "心情/场景：\(note.isEmpty ? presetTitle : note)\n常听歌手：\(topArtists.isEmpty ? "暂无" : topArtists.joined(separator:"、"))"
        guard let raw = try? await chat(system:sys, user:usr, config:config, timeout:10),
              let data = raw.data(using:.utf8),
              let obj = try? JSONSerialization.jsonObject(with:data) as? [String:Any],
              let qs = obj["queries"] as? [String] else {
            return nil
        }
        let cleanQs = qs.map { $0.trimmingCharacters(in:.whitespacesAndNewlines) }.filter { !$0.isEmpty }
        guard !cleanQs.isEmpty else { return nil }
        let label = (obj["label"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
        return (label.isEmpty ? presetTitle : label, Array(cleanQs.prefix(4)))
    }
}
