import Foundation

// MARK: - 容错解码工具

extension KeyedDecodingContainer {
    /// 兼容 String / Int / Double / Bool 的字符串字段
    func flexString(_ key: Key) -> String? {
        if let s = try? decodeIfPresent(String.self, forKey: key) { return s }
        if let i = try? decodeIfPresent(Int.self, forKey: key) { return String(i) }
        if let d = try? decodeIfPresent(Double.self, forKey: key) { return String(d) }
        if let b = try? decodeIfPresent(Bool.self, forKey: key) { return b ? "1" : "0" }
        return nil
    }
}

// MARK: - 基础模型

struct VodIcon: Codable, Hashable {
    let iconType: Int?
    let iconText: String?
}

/// 影片条目（列表 / 卡片 / 搜索结果通用）
struct Vod: Codable, Hashable, Identifiable {
    let vodId: Int
    let vodName: String
    let coverImg: String?
    let score: String?
    let iconList: [VodIcon]?
    let remark: String?
    let intro: String?
    let flags: String?
    let watchingCountDesc: String?

    var id: Int { vodId }
    var coverURL: URL? { coverImg.flatMap { URL(string: $0) } }
    var scoreValue: Double? { score.flatMap { Double($0) } }

    /// "2026 / 动作片 / 美国" 拆成三段
    var flagParts: [String] {
        (flags ?? "").split(separator: "/").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    }
    var metaLine: String {
        let p = flagParts
        if p.count >= 2 { return "\(p[0]) · \(p[1])" }
        return flags ?? ""
    }
    var cornerLabel: String? {
        if let r = remark, !r.isEmpty { return r }
        return iconList?.first?.iconText
    }

    enum CodingKeys: String, CodingKey {
        case vodId, vodName, coverImg, score, iconList, remark, intro, flags, watchingCountDesc
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        vodId = Int(c.flexString(.vodId) ?? "0") ?? 0
        vodName = (try? c.decodeIfPresent(String.self, forKey: .vodName)) ?? ""
        coverImg = try? c.decodeIfPresent(String.self, forKey: .coverImg)
        score = c.flexString(.score)
        iconList = try? c.decodeIfPresent([VodIcon].self, forKey: .iconList)
        remark = try? c.decodeIfPresent(String.self, forKey: .remark)
        intro = try? c.decodeIfPresent(String.self, forKey: .intro)
        flags = try? c.decodeIfPresent(String.self, forKey: .flags)
        watchingCountDesc = try? c.decodeIfPresent(String.self, forKey: .watchingCountDesc)
    }

    init(vodId: Int, vodName: String, coverImg: String?, score: String? = nil, iconList: [VodIcon]? = nil,
         remark: String? = nil, intro: String? = nil, flags: String? = nil, watchingCountDesc: String? = nil) {
        self.vodId = vodId; self.vodName = vodName; self.coverImg = coverImg; self.score = score
        self.iconList = iconList; self.remark = remark; self.intro = intro; self.flags = flags
        self.watchingCountDesc = watchingCountDesc
    }
}

struct Channel: Codable, Hashable, Identifiable {
    let channelId: Int
    let channelName: String
    let logo: String?
    let viewType: Int?
    let targetUrl: String?
    var id: Int { channelId }
}

struct HomeHeader: Codable {
    let hotKeywordList: [String]?
    let channeList: [Channel]?
}

struct FirstScreen: Codable {
    let hotVodList: [Vod]?
}

struct Topic: Codable, Hashable, Identifiable {
    let vodTopicId: Int
    let topicName: String
    let intro: String?
    let coverImg: String?
    let vodList: [Vod]?
    var id: Int { vodTopicId }
}

struct HomeBody: Codable {
    let vodTopicList: [Topic]?
}

struct Paged: Codable {
    let hasNext: Bool?
    let nextVal: String?
    let items: [Vod]?
}

struct ChildChannel: Codable, Hashable, Identifiable {
    let channelId: Int
    let channelName: String
    var id: Int { channelId }
}

struct ChildList: Codable {
    let childChannelList: [ChildChannel]?
}

struct FilterValue: Codable, Hashable, Identifiable {
    let id: String
    let name: String
}

struct FilterGroup: Codable, Hashable {
    let filterName: String
    let filterValueList: [FilterValue]?
}

struct SortOption: Codable, Hashable {
    let sortType: Int?
    let sortName: String?
    let hasDefault: Bool?
}

struct FilterData: Codable {
    let filterList: [FilterGroup]?
    let sortList: [SortOption]?
}

struct HotChannel: Codable, Hashable {
    let channelId: Int?
    let channelName: String?
}

struct SearchInit: Codable {
    let hotKeyword: String?
    let guessKeywordList: [String]?
    let hotChannelList: [HotChannel]?
}

// MARK: - 详情

struct Episode: Codable, Hashable, Identifiable {
    let epId: Int
    let epName: String?
    var id: Int { epId }
}

struct PlayerLine: Codable, Hashable, Identifiable {
    let vodPlayerKind: Int
    let playerName: String
    let totalEpCount: Int?
    let remark: String?
    let epList: [Episode]?
    let checkM3u8: String?
    var id: Int { vodPlayerKind }
}

struct Worker: Codable, Hashable {
    let vodWorkerName: String?
}

struct VodDetail: Codable {
    let vodId: Int
    let vodName: String
    let coverImg: String?
    let score: String?
    let year: String?
    let areaName: String?
    let intro: String?
    let commentCount: Int?
    let updateRemark: String?
    let playerList: [PlayerLine]?
    let tagList: [String]?
    let directorList: [Worker]?
    let actorList: [Worker]?

    enum CodingKeys: String, CodingKey {
        case vodId, vodName, coverImg, score, year, areaName, intro, commentCount, updateRemark
        case playerList, tagList, directorList, actorList
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        vodId = Int(c.flexString(.vodId) ?? "0") ?? 0
        vodName = (try? c.decodeIfPresent(String.self, forKey: .vodName)) ?? ""
        coverImg = try? c.decodeIfPresent(String.self, forKey: .coverImg)
        score = c.flexString(.score)
        year = c.flexString(.year)
        areaName = try? c.decodeIfPresent(String.self, forKey: .areaName)
        intro = try? c.decodeIfPresent(String.self, forKey: .intro)
        commentCount = try? c.decodeIfPresent(Int.self, forKey: .commentCount)
        updateRemark = try? c.decodeIfPresent(String.self, forKey: .updateRemark)
        playerList = try? c.decodeIfPresent([PlayerLine].self, forKey: .playerList)
        tagList = try? c.decodeIfPresent([String].self, forKey: .tagList)
        directorList = try? c.decodeIfPresent([Worker].self, forKey: .directorList)
        actorList = try? c.decodeIfPresent([Worker].self, forKey: .actorList)
    }

    /// 清理简介里的 HTML 残留（&nbsp; 等）
    var cleanIntro: String {
        var s = intro ?? ""
        s = s.replacingOccurrences(of: "&nbsp;", with: " ")
        s = s.replacingOccurrences(of: "nbsp;", with: " ").trimmingCharacters(in: .whitespaces)
        s = s.replacingOccurrences(of: "&amp;", with: "&")
        s = s.replacingOccurrences(of: "&quot;", with: "\"")
        return s.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

struct ResolutionOption: Codable, Hashable, Identifiable {
    let vodResolution: Int
    let showName: String?
    let canPlay: Bool?
    let defaultSelect: Bool?
    var id: Int { vodResolution }
}

struct PlayResult: Codable {
    let playUrl: String?
    let popMsg: String?
    let popOperateCode: Int?
}

// MARK: - 请求参数模型（用于筛选/频道/搜索）

struct QueryCondition: Codable {
    let filerName: String
    let filerValue: String
}
