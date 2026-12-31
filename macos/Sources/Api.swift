import Foundation
import CryptoKit

enum ApiError: LocalizedError {
    case server(String)
    case network

    var errorDescription: String? {
        switch self {
        case .server(let m): return m
        case .network: return "线路连接失败，请稍后重试"
        }
    }
}

private struct Envelope<T: Decodable>: Decodable {
    let result: Bool?
    let msg: String?
    let data: T?
}

/// 暮见（接口对应原 com.solvarinmedia.ts）后端客户端：统一签名、多线路自动择优
final class Api {
    static let shared = Api()

    // 请求公共参数（与客户端一致）
    // appKey 不随源码分发：构建时由 build.sh 从仓库外的本地密钥文件注入 Info.plist（键 MujianAppKey）
    private let appKey: String = (Bundle.main.object(forInfoDictionaryKey: "MujianAppKey") as? String) ?? ""
    private let common: [String: String] = [
        "appId": "d6d520ea90904f1ba680ed6c9c9f9007",
        "bundlerId": "com.solvarinmedia.ts",
        "cus1tom": "cus3tom",
        "deviceInfo": "sdk_gphone64_arm64",
        "osInfo": "16",
        "otherParam": "1",
        "source": "1001_default",
        "udid": "617da52e-ae01-4fd0-bf44-939fa1e8a416",
        "version": "1.4.2",
    ]
    private let versionCode = 1110
    private let patchNumber = 0

    private let pool: [String] = [
        "https://yz260605.w24zlkhh.com",
        "https://yz260605.jpknq5ju.com",
        "https://yz260324.1g428310.com",
        "https://yz260605.bmnjl395.com",
        "https://yz260324.z2g1uoqy.com",
        "https://yz260324.c628uthq.com",
        "https://yz260324.nv153kfl.com",
        "https://cfvip.eiq9rzoe.com",
        "https://yz1006.trdxeo.com",
        "https://yz1006.cynrgu.com",
        "https://yz1006.jnwaph.com",
        "https://yz1018.qe7ecs6kj.com",
        "https://yz1018.jvih2xiud.com",
        "https://yz0320.ovdck4lv.com",
    ]

    private let lock = NSLock()
    private var goodHost: String?
    private let session: URLSession

    private init() {
        let cfg = URLSessionConfiguration.default
        cfg.timeoutIntervalForRequest = 18
        cfg.timeoutIntervalForResource = 30
        cfg.requestCachePolicy = .reloadIgnoringLocalCacheData
        // 关键：服务端 gzip 压缩路径极慢（常 >20s 甚至超时），显式要求不压缩，响应约 3 秒返回
        cfg.httpAdditionalHeaders = ["Accept-Encoding": "identity"]
        session = URLSession(configuration: cfg)
        let ud = UserDefaults.standard
        if let h = ud.string(forKey: "mujian.goodHost") {
            goodHost = h
        } else if let legacy = ud.string(forKey: "yqk2.goodHost") {
            // 2.1.0 更名前遗留的线路记忆，迁移后删除旧键
            ud.set(legacy, forKey: "mujian.goodHost")
            ud.removeObject(forKey: "yqk2.goodHost")
            goodHost = legacy
        }
    }

    // MARK: 签名

    private static func str(_ v: Any) -> String {
        if let s = v as? String { return s }
        if let i = v as? Int { return String(i) }
        if let d = v as? Double { return String(d) }
        return "\(v)"
    }

    private func sign(_ params: [String: Any]) -> String {
        let items = params
            .filter { $0.key != "sign" && !Api.str($0.value).isEmpty }
            .map { ($0.key, Api.str($0.value)) }
            .sorted { $0.0 < $1.0 }
        let joined = items.map { "\($0.0)=\($0.1)" }.joined(separator: "&") + "&appKey=" + appKey
        let digest = Insecure.MD5.hash(data: Data(joined.utf8))
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    // MARK: 底层请求

    private func remember(_ host: String) {
        lock.lock(); goodHost = host; lock.unlock()
        UserDefaults.standard.set(host, forKey: "mujian.goodHost")
    }

    private func currentGood() -> String? {
        lock.lock(); defer { lock.unlock() }; return goodHost
    }

    /// 服务端把并发 / 重复的同一请求判为「请求非法: 重复请求」
    private static func isDuplicateMsg(_ m: String) -> Bool {
        m.contains("重复请求") || m.contains("请求非法")
    }

    /// 单轮对冲：每次尝试各自生成 requestId 并重新签名，只采纳信封 result == true 的响应
    private func attemptPost(path: String, params: [String: Any]) async -> (data: Data?, msg: String) {
        // 候选线路：上次可用优先，其余按池顺序补足 5 条；全部并发（对冲请求），取最先成功者
        var candidates: [String] = []
        if let g = currentGood() { candidates.append(g) }
        for h in pool where candidates.count < 5 && !candidates.contains(h) { candidates.append(h) }
        let list = candidates
        let base: [String: Any] = params
        let winner: (host: String, data: Data, ok: Bool, msg: String)? = await withTaskGroup(of: (host: String, data: Data, ok: Bool, msg: String)?.self) { group in
            for h in list {
                group.addTask { [session] in
                    guard let url = URL(string: h + path) else { return nil }
                    var body: [String: Any] = self.common
                    body["versionCode"] = self.versionCode
                    body["patchNumber"] = self.patchNumber
                    body["requestId"] = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
                    for (k, v) in base { body[k] = v }
                    body["sign"] = self.sign(body)
                    guard let payload = try? JSONSerialization.data(withJSONObject: body, options: [.withoutEscapingSlashes]) else { return nil }
                    var req = URLRequest(url: url)
                    req.httpMethod = "POST"
                    req.timeoutInterval = 18
                    req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "content-type")
                    req.setValue("Dart/3.1 (dart:io)", forHTTPHeaderField: "User-Agent")
                    req.setValue("identity", forHTTPHeaderField: "Accept-Encoding")
                    req.httpBody = payload
                    do {
                        let (d, r) = try await session.data(for: req)
                        guard let http = r as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { return (h, Data(), false, "") }
                        guard let obj = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else {
                            return (h, d, false, "返回数据异常")
                        }
                        if (obj["result"] as? Bool) == true {
                            return (h, d, true, "")
                        }
                        let m = (obj["msg"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                        return (h, d, false, m)
                    } catch {
                        return nil
                    }
                }
            }
            var lastMsg = ""
            for await r in group {
                guard let r else { continue }
                if r.ok {
                    group.cancelAll()
                    return r
                }
                // 业务失败（含「重复请求」）不能当成最终结果，继续等其他线路
                if !r.msg.isEmpty {
                    if !Api.isDuplicateMsg(r.msg) { lastMsg = r.msg }
                    else if lastMsg.isEmpty { lastMsg = r.msg }
                }
            }
            return lastMsg.isEmpty ? nil : (host: "", data: Data(), ok: false, msg: lastMsg)
        }
        if let w = winner {
            if w.ok {
                remember(w.host)
                return (w.data, "")
            }
            return (nil, w.msg)
        }
        return (nil, "")
    }

    private func rawPost(path: String, params: [String: Any]) async throws -> Data {
        var lastMsg = ""
        for attempt in 0..<3 {
            let r = await attemptPost(path: path, params: params)
            if let d = r.data { return d }
            lastMsg = r.msg
            if Api.isDuplicateMsg(lastMsg) {
                // 全部线路都回了「重复请求 / 请求非法」：换新 requestId 稍后自动再试
                if attempt < 2 {
                    try? await Task.sleep(nanoseconds: 260_000_000)
                    continue
                }
                throw ApiError.server("服务繁忙，请稍后重试")
            }
            if lastMsg.isEmpty { throw ApiError.network }
            throw ApiError.server(lastMsg)
        }
        throw ApiError.server("服务繁忙，请稍后重试")
    }

    private func post<T: Decodable>(_ path: String, _ params: [String: Any] = [:], as type: T.Type = T.self) async throws -> T {
        let data = try await rawPost(path: path, params: params)
        let env: Envelope<T>
        do { env = try JSONDecoder().decode(Envelope<T>.self, from: data) }
        catch { throw ApiError.server("返回数据异常") }
        if env.result == true, let d = env.data { return d }
        if env.result == true, T.self == PlayResult.self || T.self == [ResolutionOption].self {
            // 这些接口 data 可能为 null，交给调用方处理
            if let d = env.data { return d }
        }
        let msg = (env.msg ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        throw ApiError.server(msg.isEmpty ? "服务暂不可用" : msg)
    }

    // MARK: 短剧内容全局隐藏（所有版本共用规则：名称含「短剧」的频道 / 分类 / 专题，或 flags 含「短剧」的影片一律过滤）

    static func isShortDrama(_ text: String?) -> Bool {
        (text ?? "").contains("短剧")
    }
    static func isShortDramaVod(_ v: Vod) -> Bool { isShortDrama(v.flags) }
    static func dropShortVods(_ list: [Vod]) -> [Vod] { list.filter { !isShortDramaVod($0) } }
    private static func cleanPaged(_ p: Paged) -> Paged {
        let items = p.items ?? []
        let kept = dropShortVods(items)
        let hasNext = (p.hasNext ?? false) && !(items.count > 0 && kept.isEmpty)
        return Paged(hasNext: hasNext, nextVal: p.nextVal, items: kept)
    }

    // MARK: 业务接口

    func homeHeader() async throws -> HomeHeader {
        let h: HomeHeader = try await post("/v2/api/home/header")
        return HomeHeader(
            hotKeywordList: (h.hotKeywordList ?? []).filter { !Api.isShortDrama($0) },
            channeList: (h.channeList ?? []).filter { !Api.isShortDrama($0.channelName) }
        )
    }

    func firstScreen() async throws -> FirstScreen {
        let f: FirstScreen = try await post("/v2/api/home/firstScreen")
        return FirstScreen(hotVodList: Api.dropShortVods(f.hotVodList ?? []))
    }

    func homeBody() async throws -> HomeBody {
        let b: HomeBody = try await post("/v2/api/home/body")
        let topics: [Topic] = (b.vodTopicList ?? []).compactMap { t in
            if Api.isShortDrama(t.topicName) { return nil }
            let vods = Api.dropShortVods(t.vodList ?? [])
            if (t.vodList ?? []).isEmpty || !vods.isEmpty {
                return Topic(vodTopicId: t.vodTopicId, topicName: t.topicName, intro: t.intro, coverImg: t.coverImg, vodList: vods)
            }
            return nil
        }
        return HomeBody(vodTopicList: topics)
    }

    func childList(channelId: Int) async throws -> ChildList {
        let c: ChildList = try await post("/v2/api/channel/childListView", ["channelId": channelId])
        return ChildList(childChannelList: (c.childChannelList ?? []).filter { !Api.isShortDrama($0.channelName) })
    }

    func searchFilter(channelId: String = "") async throws -> FilterData {
        let d: FilterData = try await post("/v1/api/search/getSearchFilter", ["channelId": channelId])
        let groups: [FilterGroup] = (d.filterList ?? []).compactMap { g in
            let vals = (g.filterValueList ?? []).filter { !Api.isShortDrama($0.name) }
            if (g.filterValueList ?? []).isEmpty || !vals.isEmpty {
                return FilterGroup(filterName: g.filterName, filterValueList: vals)
            }
            return nil
        }
        return FilterData(filterList: groups, sortList: d.sortList)
    }

    func searchInit() async throws -> SearchInit {
        let d: SearchInit = try await post("/v1/api/search/init")
        return SearchInit(
            hotKeyword: Api.isShortDrama(d.hotKeyword) ? "" : d.hotKeyword,
            guessKeywordList: (d.guessKeywordList ?? []).filter { !Api.isShortDrama($0) },
            hotChannelList: (d.hotChannelList ?? []).filter { !Api.isShortDrama($0.channelName) }
        )
    }

    func search(keyword: String, pageNo: Int, pageSize: Int = 21) async throws -> Paged {
        let p: Paged = try await post("/v1/api/search/search", ["keyword": keyword, "pageNo": pageNo, "pageSize": pageSize])
        return Api.cleanPaged(p)
    }

    /// 条件筛选 / 频道列表 / 首页频道页共用：queryNow
    func queryNow(conditions: [QueryCondition], sortType: String, nextVal: String = "", count: Int = 21) async throws -> Paged {
        var q = ""
        if !conditions.isEmpty {
            let data = try JSONEncoder().encode(conditions)
            q = String(data: data, encoding: .utf8) ?? "[]"
        }
        // 空串字段照常放进 body（与客户端一致），签名时自动跳过空值
        let p: [String: Any] = [
            "nextCount": count,
            "nextVal": nextVal,
            "queryValueJson": q,
            "sortType": sortType,
        ]
        let r: Paged = try await post("/v1/api/search/queryNow", p)
        return Api.cleanPaged(r)
    }

    func vodDetail(vodId: Int) async throws -> VodDetail {
        try await post("/v2/api/vodInfo/index", ["vodId": vodId])
    }

    /// 分集可用清晰度（参数名是 vodEpId）
    func epDetail(vodEpId: Int) async throws -> [ResolutionOption] {
        try await post("/v2/api/vodInfo/epDetail", ["vodEpId": vodEpId])
    }

    /// 取播放直链（参数名是 epId + vodResolution）
    func playUrl(epId: Int, resolution: Int) async throws -> PlayResult {
        try await post("/v2/api/vodInfo/playUrl", ["epId": epId, "vodResolution": resolution])
    }

    func guessYouLike(vodId: Int, nextVal: String = "", count: Int = 12) async throws -> Paged {
        let p: [String: Any] = ["vodId": vodId, "nextCount": count, "nextVal": nextVal]
        let r: Paged = try await post("/v2/api/vodInfo/guessYouLike", p)
        return Api.cleanPaged(r)
    }
}
