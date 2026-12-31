import SwiftUI
import AppKit
import Combine

enum AppSection: String, CaseIterable, Identifiable {
    case home, filter, search, tv, mine
    var id: String { rawValue }
    var title: String {
        switch self {
        case .home: return "首页"
        case .filter: return "筛选"
        case .search: return "搜索"
        case .tv: return "电视"
        case .mine: return "我的"
        }
    }
    var icon: String {
        switch self {
        case .home: return "house.fill"
        case .filter: return "square.grid.2x2.fill"
        case .search: return "magnifyingglass"
        case .tv: return "tv.fill"
        case .mine: return "bookmark.fill"
        }
    }
    /// 左侧导航实际显示的栏目：电视入口仅在侧栏 TV 变体出现，位于「搜索」与「我的」之间
    static var visible: [AppSection] {
        var out: [AppSection] = [.home, .filter, .search]
        if AppInfo.hasTV { out.append(.tv) }
        out.append(.mine)
        return out
    }
}

struct PlaySession: Identifiable {
    let id = UUID()
    let vod: Vod
    let lines: [PlayerLine]
    let lineIndex: Int
    let epIndex: Int
}

// MARK: - 全局状态

@MainActor
final class AppState: ObservableObject {
    enum Phase: Equatable {
        case launching
        case ready
        case failed(String)
    }

    @Published var phase: Phase = .launching
    @Published var section: AppSection = .home

    // 首页数据
    @Published var channels: [Channel] = []
    @Published var hotKeywords: [String] = []
    @Published var hotVods: [Vod] = []
    @Published var topics: [Topic] = []
    @Published var selectedChannel: Int? = nil
    @Published var homeLoading = false

    // 浮层
    @Published var detailVod: Vod?
    @Published var player: PlaySession? {
        didSet {
            if player == nil {
                if playerMini { playerMini = false }
                miniOrigin = nil
                theater = false
            }
        }
    }
    /// 侧栏版：客户端内最大化播放（窗口不变，收起左侧导航与右侧面板，播放画面铺满窗口）
    @Published var theater = false
    /// 窗口置顶：开启后主窗口浮在其他应用窗口之上
    @Published var alwaysOnTop = false {
        didSet { applyWindowLevel() }
    }

    func applyWindowLevel() {
        let lv: NSWindow.Level = alwaysOnTop ? .floating : .normal
        for w in NSApp.windows where !(w is NSPanel) && w.styleMask.contains(.titled) {
            if w.level != lv { w.level = lv }
        }
    }
    /// 小窗版：false = 全屏播放，true = 右下角浮动小窗（同一个播放器实例不断播）
    @Published var playerMini = false
    /// 小窗版：小窗左上角在窗口内的坐标；nil 表示默认右下角
    @Published var miniOrigin: CGPoint? = nil
    @Published var topicSheet: Topic?
    @Published var toast: String?

    // 本地数据（不涉及登录）
    @Published var history: [Vod] = []
    @Published var favorites: [Vod] = []
    @Published var searchHistory: [String] = []

    let filterModel = FilterModel()
    let searchModel = SearchModel()
    /// 电视直播（仅侧栏 TV 变体使用）
    let tv = TvModel()
    /// 镜像 tv.channel：由 AppState 发布，驱动界面在「频道列表」与「播放 + 换台」之间切换
    @Published private(set) var tvChannel: TvChannel? = nil
    private var tvObs: AnyCancellable?
    private var channelModels: [Int: ChannelModel] = [:]

    private var bootstrapped = false
    private var toastTask: Task<Void, Never>?
    private var homeTask: Task<Void, Never>?

    init() {
        tvObs = tv.$channel
            .receive(on: RunLoop.main)
            .sink { [weak self] ch in
                guard let self else { return }
                let hadChannel = self.tvChannel != nil
                self.tvChannel = ch
                // 仅在电视直播真正结束（从有频道变为无频道）时退出窗口内最大化
                if hadChannel && ch == nil { self.theater = false }
            }
    }

    private let historyKey = "mujian.history"
    private let favoritesKey = "mujian.favorites"
    private let searchHistoryKey = "mujian.searchHistory"

    /// 2.1.0 更名「暮见」：把旧前缀的本地数据（历史/收藏/搜索历史）迁到新键，只迁一次
    static func migrateLegacyDefaults() {
        let ud = AppInfo.defaults
        for (old, new) in [("yqk2.history", "mujian.history"),
                           ("yqk2.favorites", "mujian.favorites"),
                           ("yqk2.searchHistory", "mujian.searchHistory"),
                           ("yqk2.goodHost", "mujian.goodHost")] {
            if ud.object(forKey: new) == nil, let v = ud.object(forKey: old) {
                ud.set(v, forKey: new)
            }
            if ud.object(forKey: old) != nil { ud.removeObject(forKey: old) }
        }
    }

    // MARK: 启动

    func bootstrap() async {
        if bootstrapped { return }
        bootstrapped = true
        Self.migrateLegacyDefaults()
        loadLocal()
        await loadHome(initial: true)
    }

    func retryBootstrap() async {
        phase = .launching
        await loadHome(initial: true)
    }

    func reloadHome() async {
        await loadHome(initial: false)
    }

    private func loadHome(initial: Bool) async {
        if initial { phase = .launching }
        var lastError: Error?
        let attempts = initial ? 2 : 1
        for attempt in 0..<attempts {
            do {
                // 第一步：频道栏（体积最小），成功后即可进入主界面
                let hh = try await Api.shared.homeHeader()
                channels = hh.channeList ?? []
                hotKeywords = hh.hotKeywordList ?? []
                if initial {
                    phase = .ready
                    applyDebugHooks()
                }
                homeLoading = true
                // 第二步：热门推荐 + 专题行并行加载，各自失败不互相阻塞
                async let fsTask = try? Api.shared.firstScreen()
                async let bodyTask = try? Api.shared.homeBody()
                let (ff, bb) = await (fsTask, bodyTask)
                if let ff { hotVods = ff.hotVodList ?? [] }
                if let bb { topics = (bb.vodTopicList ?? []).filter { !($0.vodList ?? []).isEmpty } }
                if initial, ProcessInfo.processInfo.environment["MUJIAN_TOPIC"] != nil, topicSheet == nil, let t = topics.first {
                    topicSheet = t
                }
                if ff == nil && bb == nil && hotVods.isEmpty && topics.isEmpty { throw ApiError.network }
                homeLoading = false
                if ff == nil || bb == nil {
                    // 补一次：其中一块慢了/失败时后台静默补齐
                    Task { [weak self] in
                        try? await Task.sleep(nanoseconds: 1_500_000_000)
                        guard let self else { return }
                        if self.hotVods.isEmpty, let f = try? await Api.shared.firstScreen() {
                            self.hotVods = f.hotVodList ?? []
                        }
                        if self.topics.isEmpty, let b = try? await Api.shared.homeBody() {
                            self.topics = (b.vodTopicList ?? []).filter { !($0.vodList ?? []).isEmpty }
                        }
                    }
                }
                return
            } catch {
                lastError = error
                homeLoading = false
                if attempt < attempts - 1 {
                    try? await Task.sleep(nanoseconds: 500_000_000)
                }
            }
        }
        if initial {
            phase = .failed(lastError?.localizedDescription ?? "线路连接失败，请稍后重试")
            bootstrapped = false
        } else {
            showToast("首页刷新失败：\(lastError?.localizedDescription ?? "请稍后重试")")
        }
    }

    /// 调试/截图用：通过环境变量指定初始界面状态（正常启动不受影响）
    private func applyDebugHooks() {
        let env = ProcessInfo.processInfo.environment
        if let s = env["MUJIAN_SECTION"], let sec = AppSection(rawValue: s) { section = sec }
        if let c = env["MUJIAN_CHANNEL"], let id = Int(c) { selectedChannel = id }
        if let ids = env["MUJIAN_TV_FAV"], !ids.isEmpty {
            tv.seedFavorites(ids.split(separator: ",").map(String.init))
        }
        if let t = env["MUJIAN_TV_CHANNEL"], !t.isEmpty {
            section = .tv
            if let ch = TvCatalog.channel(named: t) { playTv(ch) }
        }
        if env["MUJIAN_THEATER"] == "1", AppInfo.isSidebar { theater = true }
        if env["MUJIAN_ONTOP"] == "1" { alwaysOnTop = true }
        if let q = env["MUJIAN_QUERY"], !q.isEmpty { searchModel.submit(q) }
        if let v = env["MUJIAN_OPEN_VOD"], let id = Int(v) {
            detailVod = Vod(vodId: id, vodName: "加载中…", coverImg: nil)
        }
        if let v = env["MUJIAN_PLAY"], let id = Int(v) {
            if env["MUJIAN_MINI"] == "1" { playerMini = true }
            Task {
                guard let d = try? await Api.shared.vodDetail(vodId: id) else { return }
                let lines = d.playerList ?? []
                let vod = Vod(vodId: d.vodId, vodName: d.vodName, coverImg: d.coverImg)
                detailVod = vod
                if !lines.isEmpty { startPlay(vod: vod, lines: lines, lineIndex: 0, epIndex: 0) }
            }
        }
    }

    // MARK: 频道页模型

    func channelModel(for channelId: Int) -> ChannelModel {
        if let m = channelModels[channelId] { return m }
        let m = ChannelModel(channelId: channelId)
        channelModels[channelId] = m
        return m
    }

    // MARK: 打开详情 / 播放

    func openDetail(_ vod: Vod) {
        detailVod = vod
    }

    func startPlay(vod: Vod, lines: [PlayerLine], lineIndex: Int, epIndex: Int) {
        guard lines.indices.contains(lineIndex) else { return }
        tv.stop()   // 影视与直播互斥
        addHistory(vod)
        // 开始播放即收起详情，避免全屏「返回」后还要再关一次详情弹层
        detailVod = nil
        // playerMini 保持当前值：全屏点的播放仍全屏；小窗里点另一部影片仍在小窗里续播
        player = PlaySession(vod: vod, lines: lines, lineIndex: lineIndex, epIndex: epIndex)
    }

    /// 开始播放电视直播频道：与影视播放互斥
    func playTv(_ ch: TvChannel) {
        if player != nil { player = nil }
        detailVod = nil
        tv.play(ch)
    }

    func stopTv() { tv.stop() }

    // MARK: 本地历史 / 收藏

    private func loadLocal() {
        let dec = JSONDecoder()
        let ud = AppInfo.defaults
        if let d = ud.data(forKey: historyKey), let v = try? dec.decode([Vod].self, from: d) { history = v }
        if let d = ud.data(forKey: favoritesKey), let v = try? dec.decode([Vod].self, from: d) { favorites = v }
        searchHistory = ud.stringArray(forKey: searchHistoryKey) ?? []
    }

    private func saveHistory() {
        if let d = try? JSONEncoder().encode(history) { AppInfo.defaults.set(d, forKey: historyKey) }
    }

    private func saveFavorites() {
        if let d = try? JSONEncoder().encode(favorites) { AppInfo.defaults.set(d, forKey: favoritesKey) }
    }

    func addHistory(_ vod: Vod) {
        history.removeAll { $0.vodId == vod.vodId }
        history.insert(vod, at: 0)
        if history.count > 120 { history = Array(history.prefix(120)) }
        saveHistory()
    }

    func removeHistory(_ vodId: Int) {
        history.removeAll { $0.vodId == vodId }
        saveHistory()
    }

    func clearHistory() {
        history.removeAll()
        saveHistory()
    }

    func isFavorite(_ vodId: Int) -> Bool { favorites.contains { $0.vodId == vodId } }

    func toggleFavorite(_ vod: Vod) {
        if isFavorite(vod.vodId) {
            favorites.removeAll { $0.vodId == vod.vodId }
            showToast("已取消收藏")
        } else {
            favorites.insert(vod, at: 0)
            showToast("已加入收藏")
        }
        saveFavorites()
    }

    func removeFavorite(_ vodId: Int) {
        favorites.removeAll { $0.vodId == vodId }
        saveFavorites()
    }

    // MARK: 搜索历史

    func addSearchHistory(_ kw: String) {
        let k = kw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !k.isEmpty else { return }
        searchHistory.removeAll { $0 == k }
        searchHistory.insert(k, at: 0)
        if searchHistory.count > 16 { searchHistory = Array(searchHistory.prefix(16)) }
        AppInfo.defaults.set(searchHistory, forKey: searchHistoryKey)
    }

    func removeSearchHistory(_ kw: String) {
        searchHistory.removeAll { $0 == kw }
        AppInfo.defaults.set(searchHistory, forKey: searchHistoryKey)
    }

    func clearSearchHistory() {
        searchHistory.removeAll()
        AppInfo.defaults.set(searchHistory, forKey: searchHistoryKey)
    }

    // MARK: 轻提示

    func showToast(_ text: String) {
        toastTask?.cancel()
        withAnimation(.easeOut(duration: 0.18)) { toast = text }
        toastTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 2_000_000_000)
            if Task.isCancelled { return }
            withAnimation(.easeIn(duration: 0.2)) { self?.toast = nil }
        }
    }
}

// MARK: - 频道页（按频道浏览：子分类 + 排序 + 无限滚动）

@MainActor
final class ChannelModel: ObservableObject {
    let channelId: Int
    @Published var childs: [ChildChannel] = []
    @Published var selectedChild: Int? = nil
    @Published var sortType: Int = 2
    @Published var items: [Vod] = []
    @Published var loading = false
    @Published var loadingMore = false
    @Published var error: String? = nil
    @Published var hasNext = false

    private var nextVal: String = ""
    private var loadTask: Task<Void, Never>?
    private var loaded = false

    init(channelId: Int) { self.channelId = channelId }

    func ensureLoaded() async {
        guard !loaded else { return }
        loaded = true
        loading = true
        error = nil
        do {
            let c = try await Api.shared.childList(channelId: channelId)
            childs = c.childChannelList ?? []
        } catch {
            // 子分类失败不阻塞主列表
            childs = []
        }
        await fetch(reset: true)
    }

    func selectChild(_ id: Int?) {
        guard selectedChild != id else { return }
        selectedChild = id
        reload()
    }

    func selectSort(_ t: Int) {
        guard sortType != t else { return }
        sortType = t
        reload()
    }

    func reload() {
        loadTask?.cancel()
        loadTask = Task { await fetch(reset: true) }
    }

    func loadMoreIfNeeded(current: Vod) {
        guard hasNext, !loadingMore, !loading else { return }
        if let idx = items.firstIndex(where: { $0.vodId == current.vodId }), idx >= items.count - 6 {
            loadTask = Task { await fetch(reset: false) }
        }
    }

    private func fetch(reset: Bool) async {
        if reset {
            loading = true
            error = nil
            nextVal = ""
        } else {
            loadingMore = true
        }
        var conds: [QueryCondition] = [QueryCondition(filerName: "channelId", filerValue: String(channelId))]
        if let c = selectedChild {
            conds.append(QueryCondition(filerName: "childChannelId", filerValue: String(c)))
        }
        do {
            let p = try await Api.shared.queryNow(conditions: conds, sortType: String(sortType), nextVal: reset ? "" : nextVal)
            if Task.isCancelled { return }
            let new = p.items ?? []
            if reset { items = new } else {
                let existing = Set(items.map { $0.vodId })
                items.append(contentsOf: new.filter { !existing.contains($0.vodId) })
            }
            nextVal = p.nextVal ?? ""
            hasNext = (p.hasNext ?? false) && !(p.nextVal ?? "").isEmpty
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error.localizedDescription }
        }
        loading = false
        loadingMore = false
    }
}

// MARK: - 筛选页

@MainActor
final class FilterModel: ObservableObject {
    @Published var groups: [FilterGroup] = []
    @Published var sorts: [SortOption] = []
    @Published var selections: [String: String] = ["channelId": "2"]
    @Published var sortType: String = "2"
    @Published var items: [Vod] = []
    @Published var loading = false
    @Published var loadingMore = false
    @Published var error: String? = nil
    @Published var hasNext = false

    private var nextVal: String = ""
    private var started = false
    private var loadTask: Task<Void, Never>?

    /// 登录/VIP 专属筛选（playPower）已剔除
    var visibleGroups: [FilterGroup] {
        groups.filter { $0.filterName != "playPower" && !($0.filterValueList ?? []).isEmpty }
    }

    func title(for name: String) -> String {
        switch name {
        case "channelId": return "频道"
        case "areaId": return "地区"
        case "year": return "年份"
        case "channelChildTypeId": return "类型"
        default: return name
        }
    }

    func ensureStarted() async {
        guard !started else { return }
        started = true
        await loadFilterOptions()
    }

    func loadFilterOptions() async {
        do {
            let f = try await Api.shared.searchFilter(channelId: selections["channelId"] ?? "")
            groups = f.filterList ?? []
            sorts = f.sortList ?? []
            if let def = sorts.first(where: { $0.hasDefault == true }), sortType == "2" {
                sortType = String(def.sortType ?? 2)
            }
        } catch {
            self.error = error.localizedDescription
        }
        reload()
    }

    func isSelected(_ group: String, _ value: String) -> Bool { selections[group] == value }

    func toggle(_ group: String, _ value: String) {
        if selections[group] == value { selections.removeValue(forKey: group) }
        else { selections[group] = value }
        reload()
    }

    func selectSort(_ t: String) {
        guard sortType != t else { return }
        sortType = t
        reload()
    }

    func reload() {
        loadTask?.cancel()
        loadTask = Task { await fetch(reset: true) }
    }

    var conditions: [QueryCondition] {
        // 固定顺序，便于服务端缓存
        ["channelId", "areaId", "year"].compactMap { name in
            guard let v = selections[name], !v.isEmpty else { return nil }
            return QueryCondition(filerName: name, filerValue: v)
        }
    }

    func loadMoreIfNeeded(current: Vod) {
        guard hasNext, !loadingMore, !loading else { return }
        if let idx = items.firstIndex(where: { $0.vodId == current.vodId }), idx >= items.count - 6 {
            loadTask = Task { await fetch(reset: false) }
        }
    }

    private func fetch(reset: Bool) async {
        if reset {
            loading = true
            nextVal = ""
        } else {
            loadingMore = true
        }
        do {
            let p = try await Api.shared.queryNow(conditions: conditions, sortType: sortType, nextVal: reset ? "" : nextVal)
            if Task.isCancelled { return }
            let new = p.items ?? []
            if reset { items = new } else {
                let existing = Set(items.map { $0.vodId })
                items.append(contentsOf: new.filter { !existing.contains($0.vodId) })
            }
            nextVal = p.nextVal ?? ""
            hasNext = (p.hasNext ?? false) && !(p.nextVal ?? "").isEmpty
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error.localizedDescription }
        }
        loading = false
        loadingMore = false
    }
}

// MARK: - 搜索页

@MainActor
final class SearchModel: ObservableObject {
    @Published var field: String = ""
    @Published var keyword: String = ""
    @Published var initData: SearchInit? = nil
    @Published var results: [Vod] = []
    @Published var loading = false
    @Published var loadingMore = false
    @Published var error: String? = nil
    @Published var hasNext = false
    @Published var searched = false

    private var pageNo = 0
    private var nextVal: String = ""
    private var initLoaded = false
    private var task: Task<Void, Never>?

    var suggestions: [String] {
        var out: [String] = []
        if let g = initData?.guessKeywordList { out.append(contentsOf: g) }
        if let h = initData?.hotKeyword, !h.isEmpty, !out.contains(h) { out.insert(h, at: 0) }
        return out
    }

    func ensureInit() async {
        guard !initLoaded else { return }
        initLoaded = true
        initData = try? await Api.shared.searchInit()
    }

    func submit(_ raw: String) {
        let kw = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !kw.isEmpty else { return }
        field = kw
        keyword = kw
        searched = true
        task?.cancel()
        task = Task { await fetch(reset: true) }
    }

    func clear() {
        task?.cancel()
        field = ""
        keyword = ""
        results = []
        searched = false
        error = nil
        loading = false
    }

    func retry() {
        guard !keyword.isEmpty else { return }
        task = Task { await fetch(reset: true) }
    }

    func loadMoreIfNeeded(current: Vod) {
        guard searched, hasNext, !loadingMore, !loading else { return }
        if let idx = results.firstIndex(where: { $0.vodId == current.vodId }), idx >= results.count - 6 {
            task = Task { await fetch(reset: false) }
        }
    }

    private func fetch(reset: Bool) async {
        if reset {
            loading = true
            error = nil
            pageNo = 1
            results = []
        } else {
            loadingMore = true
        }
        do {
            let p = try await Api.shared.search(keyword: keyword, pageNo: pageNo)
            if Task.isCancelled { return }
            let new = p.items ?? []
            if reset { results = new } else {
                let existing = Set(results.map { $0.vodId })
                results.append(contentsOf: new.filter { !existing.contains($0.vodId) })
            }
            nextVal = p.nextVal ?? ""
            hasNext = (p.hasNext ?? false)
            pageNo += 1
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error.localizedDescription }
        }
        loading = false
        loadingMore = false
    }
}
