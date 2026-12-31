import SwiftUI
import AVFoundation
import Combine

// MARK: - 电视直播播放模型（macOS 侧栏 TV 版）

@MainActor
final class TvModel: ObservableObject {
    let player = AVPlayer()

    /// 当前频道；nil 表示在频道列表页（未播放）
    @Published private(set) var channel: TvChannel? = nil
    /// 当前播放的备线下标（0 = 主线路）
    @Published private(set) var urlIndex: Int = 0
    @Published private(set) var loading = false
    @Published private(set) var playing = false
    @Published private(set) var waiting = false
    @Published private(set) var error: String? = nil
    @Published private(set) var favoriteIds: [String] = []
    @Published private(set) var recentIds: [String] = []
    /// 自动切换备线时的短暂提示
    @Published private(set) var switchNote: String? = nil

    private var triedUrls: Set<Int> = []
    private var statusObs: AnyCancellable?      // timeControlStatus
    private var itemStatusObs: AnyCancellable?  // 当前 item 的 status
    private var watchdog: Task<Void, Never>?    // 连接超时看门狗
    private var noteTask: Task<Void, Never>?

    /// 每个频道上次播放成功的备线下标（避免每次都先等坏掉的主线路超时）
    private var goodLines: [String: Int] = [:]

    private let favKey = "mujian.tv.fav"
    private let recentKey = "mujian.tv.recent"
    private let goodKey = "mujian.tv.goodLine"
    private let debugOn = ProcessInfo.processInfo.environment["MUJIAN_TV_DEBUG"] == "1"
    /// 起播 / 换线看门狗：主线路建立连接一般 5–12s，给到 22s 再判失败切备线
    private let lineTimeout: UInt64 = 22_000_000_000

    init() {
        player.automaticallyWaitsToMinimizeStalling = true
        favoriteIds = AppInfo.defaults.stringArray(forKey: favKey) ?? []
        recentIds = AppInfo.defaults.stringArray(forKey: recentKey) ?? []
        if let d = AppInfo.defaults.dictionary(forKey: goodKey) as? [String: Int] {
            goodLines = d
        }
    }

    var urls: [String] { channel?.urls ?? [] }
    var currentURL: String? { urls.indices.contains(urlIndex) ? urls[urlIndex] : nil }
    var canSwitchLine: Bool { urls.count > 1 }

    private func dbg(_ s: String) {
        guard debugOn else { return }
        FileHandle.standardError.write(Data(("[tv] " + s + "\n").utf8))
    }

    // MARK: 收藏 / 最近

    func isFav(_ id: String) -> Bool { favoriteIds.contains(id) }

    func toggleFav(_ id: String) {
        if let i = favoriteIds.firstIndex(of: id) {
            favoriteIds.remove(at: i)
        } else {
            favoriteIds.insert(id, at: 0)
        }
        AppInfo.defaults.set(favoriteIds, forKey: favKey)
    }

    private func pushRecent(_ id: String) {
        recentIds.removeAll { $0 == id }
        recentIds.insert(id, at: 0)
        if recentIds.count > 12 { recentIds = Array(recentIds.prefix(12)) }
        AppInfo.defaults.set(recentIds, forKey: recentKey)
    }

    /// 调试钩子：预置收藏，便于截图验证收藏分页（仅 MUJIAN_TV_FAV 环境变量存在时生效）
    func seedFavorites(_ ids: [String]) {
        for id in ids where TvCatalog.channel(id: id) != nil && !favoriteIds.contains(id) {
            favoriteIds.append(id)
        }
        AppInfo.defaults.set(favoriteIds, forKey: favKey)
    }

    // MARK: 播放控制

    func play(_ ch: TvChannel, line startIndex: Int = -1) {
        cancelObservers()
        channel = ch
        recentIds.removeAll { $0 == ch.id }
        recentIds.insert(ch.id, at: 0)
        if recentIds.count > 12 { recentIds = Array(recentIds.prefix(12)) }
        AppInfo.defaults.set(recentIds, forKey: recentKey)

        error = nil
        switchNote = nil
        playing = false
        waiting = false
        triedUrls = []
        guard !ch.urls.isEmpty else {
            loading = false
            error = "该频道暂无可用播放地址"
            dbg("play \(ch.id) no urls")
            return
        }
        let preferred = startIndex >= 0 ? startIndex : (goodLines[ch.id] ?? 0)
        let idx = min(max(preferred, 0), ch.urls.count - 1)
        urlIndex = idx
        triedUrls.insert(idx)
        loading = true
        dbg("play \(ch.id) line \(idx + 1)/\(ch.urls.count)")
        loadItem(ch.urls[idx], channelId: ch.id)
    }

    func retry() {
        guard let ch = channel else { return }
        play(ch, line: 0)
    }

    func selectLine(_ i: Int) {
        guard let ch = channel, ch.urls.indices.contains(i) else { return }
        cancelObservers()
        error = nil
        switchNote = nil
        playing = false
        waiting = false
        loading = true
        urlIndex = i
        triedUrls.insert(i)
        dbg("select line \(ch.id) line \(i + 1)/\(ch.urls.count)")
        loadItem(ch.urls[i], channelId: ch.id)
    }

    func next() {
        guard let ch = channel, let n = TvCatalog.neighbor(of: ch.id, step: 1) else { return }
        play(n)
    }

    func prev() {
        guard let ch = channel, let n = TvCatalog.neighbor(of: ch.id, step: -1) else { return }
        play(n)
    }

    func togglePlayPause() {
        if player.rate == 0 { player.play() } else { player.pause() }
    }

    func stop() {
        cancelObservers()
        noteTask?.cancel()
        noteTask = nil
        switchNote = nil
        player.pause()
        player.replaceCurrentItem(with: nil)
        channel = nil
        urlIndex = 0
        loading = false
        playing = false
        waiting = false
        error = nil
        triedUrls = []
        dbg("stop")
    }

    // MARK: 内部

    private func cancelObservers() {
        watchdog?.cancel()
        watchdog = nil
        statusObs?.cancel()
        statusObs = nil
        itemStatusObs?.cancel()
        itemStatusObs = nil
    }

    private func showNote(_ text: String) {
        switchNote = text
        noteTask?.cancel()
        noteTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 3_000_000_000)
            if Task.isCancelled { return }
            self?.switchNote = nil
        }
    }

    private func loadItem(_ urlString: String, channelId: String) {
        guard let url = URL(string: urlString) else { handleFailure("地址无效"); return }
        let asset = AVURLAsset(url: url, options: [
            "AVURLAssetHTTPHeaderFieldsKey": [
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"
            ]
        ])
        let item = AVPlayerItem(asset: asset)
        item.preferredForwardBufferDuration = 0

        itemStatusObs?.cancel()
        itemStatusObs = item.publisher(for: \.status)
            .receive(on: RunLoop.main)
            .sink { [weak self] st in
                guard let self, self.channel?.id == channelId else { return }
                if st == .failed {
                    let reason = item.error?.localizedDescription ?? "线路无法连接"
                    self.dbg("item failed: \(reason)")
                    self.handleFailure(reason)
                }
            }

        statusObs?.cancel()
        statusObs = player.publisher(for: \.timeControlStatus)
            .receive(on: RunLoop.main)
            .sink { [weak self] st in
                guard let self, self.channel?.id == channelId else { return }
                self.waiting = (st == .waitingToPlayAtSpecifiedRate)
                self.playing = (st == .playing)
                if st == .playing {
                    self.loading = false
                    self.error = nil
                    self.triedUrls = [self.urlIndex]
                    self.disarmWatchdog()
                    if self.goodLines[channelId] != self.urlIndex {
                        self.goodLines[channelId] = self.urlIndex
                        AppInfo.defaults.set(self.goodLines, forKey: self.goodKey)
                    }
                    self.dbg("playing \(channelId) line \(self.urlIndex + 1)/\(self.urls.count) url=\(self.currentURL ?? "")")
                } else if st == .waitingToPlayAtSpecifiedRate {
                    // 起播等待或中途缓冲：给一次看门狗，超时则切备线
                    self.armWatchdog()
                }
            }

        player.replaceCurrentItem(with: item)
        player.play()
        armWatchdog()
    }

    private func armWatchdog() {
        watchdog?.cancel()
        watchdog = Task { [weak self] in
            try? await Task.sleep(nanoseconds: lineTimeout)
            if Task.isCancelled { return }
            guard let self, self.channel != nil, self.error == nil, !self.playing else { return }
            self.dbg("watchdog timeout")
            self.handleFailure("连接超时")
        }
    }

    private func disarmWatchdog() {
        watchdog?.cancel()
        watchdog = nil
    }

    /// 当前线路失败：依次自动尝试其余未试过的备线；全部失败才进入错误态
    private func handleFailure(_ reason: String) {
        guard channel != nil else { return }
        if error != nil { return }
        let count = urls.count
        if count > 1 {
            for step in 1..<count {
                let idx = (urlIndex + step) % count
                if !triedUrls.contains(idx) {
                    triedUrls.insert(idx)
                    urlIndex = idx
                    loading = true
                    waiting = false
                    playing = false
                    error = nil
                    disarmWatchdog()
                    showNote("线路不可用，已自动切换备线 \(idx + 1)/\(count)")
                    dbg("fallback -> line \(idx + 1)/\(count)")
                    loadItem(urls[idx], channelId: channel?.id ?? "")
                    return
                }
            }
        }
        cancelObservers()
        loading = false
        waiting = false
        playing = false
        error = "该频道所有线路暂时无法播放（\(reason)）"
        dbg("error \(channel?.id ?? "") : \(error ?? "")")
    }
}
