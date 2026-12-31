import SwiftUI
import AVKit
import AVFoundation
import Combine

// MARK: - 播放模型

@MainActor
final class PlayerModel: ObservableObject {
    let player = AVPlayer()
    let vod: Vod
    let lines: [PlayerLine]

    @Published var lineIndex: Int
    @Published var epIndex: Int
    @Published var resolving = true
    @Published var error: String?
    @Published var playing = false
    @Published var waiting = false
    /// 播放进度（秒）与总时长（秒），小窗自制进度条用
    @Published var currentTime: Double = 0
    @Published var duration: Double = 0

    private var statusObs: AnyCancellable?
    private var timeObs: Any?
    private var task: Task<Void, Never>?

    init(session: PlaySession) {
        vod = session.vod
        lines = session.lines
        lineIndex = session.lineIndex
        epIndex = session.epIndex
        player.automaticallyWaitsToMinimizeStalling = true
    }

    var line: PlayerLine? { lines.indices.contains(lineIndex) ? lines[lineIndex] : nil }
    var eps: [Episode] { line?.epList ?? [] }
    var ep: Episode? { eps.indices.contains(epIndex) ? eps[epIndex] : nil }

    var epTitle: String {
        guard let ep else { return "正片" }
        return ep.epName ?? "正片"
    }

    func start() {
        statusObs = player.publisher(for: \.timeControlStatus)
            .receive(on: RunLoop.main)
            .sink { [weak self] st in
                self?.playing = (st == .playing)
                self?.waiting = (st == .waitingToPlayAtSpecifiedRate)
            }
        timeObs = player.addPeriodicTimeObserver(
            forInterval: CMTime(seconds: 0.25, preferredTimescale: 600), queue: .main
        ) { [weak self] t in
            guard let self else { return }
            let ct = t.seconds
            if ct.isFinite { self.currentTime = max(0, ct) }
            if let d = self.player.currentItem?.duration.seconds, d.isFinite, d > 0 {
                self.duration = d
            }
        }
        resolveAndPlay()
    }

    func stop() {
        task?.cancel()
        statusObs?.cancel()
        statusObs = nil
        if let o = timeObs { player.removeTimeObserver(o) }
        timeObs = nil
        player.pause()
        player.replaceCurrentItem(with: nil)
        currentTime = 0
        duration = 0
    }

    /// 按比例跳转（0…1），小窗进度条点击 / 拖动时调用
    func seek(toFraction f: Double) {
        guard duration > 0, duration.isFinite else { return }
        let clamped = min(max(f, 0), 1)
        let target = clamped * duration
        currentTime = target
        player.seek(to: CMTime(seconds: target, preferredTimescale: 600),
                    toleranceBefore: .zero, toleranceAfter: .zero)
    }

    func selectLine(_ i: Int) {
        guard i != lineIndex, lines.indices.contains(i) else { return }
        lineIndex = i
        let count = lines[i].epList?.count ?? 0
        epIndex = count > 0 ? min(epIndex, count - 1) : 0
        resolveAndPlay()
    }

    func selectEp(_ j: Int) {
        guard j != epIndex, eps.indices.contains(j) else { return }
        epIndex = j
        resolveAndPlay()
    }

    func retry() {
        resolveAndPlay()
    }

    /// 解析播放地址：epDetail 取可用清晰度 → playUrl 换直链；失败退回线路自带 checkM3u8
    func resolveAndPlay() {
        task?.cancel()
        resolving = true
        error = nil
        guard let ep else {
            resolving = false
            error = "这条线路暂时没有可播放的剧集"
            return
        }
        task = Task { [weak self] in
            guard let self else { return }
            var resList: [Int] = [3]
            if let opts = try? await Api.shared.epDetail(vodEpId: ep.epId) {
                let usable = opts.filter { $0.canPlay ?? true }
                let def = usable.first(where: { $0.defaultSelect == true }) ?? usable.first
                if let def {
                    resList = [def.vodResolution] + usable.map { $0.vodResolution }
                }
            }
            if Task.isCancelled { return }

            var tried = Set<Int>()
            var urlStr: String?
            for r in resList where !tried.contains(r) {
                tried.insert(r)
                if Task.isCancelled { return }
                if let res = try? await Api.shared.playUrl(epId: ep.epId, resolution: r),
                   let u = res.playUrl, !u.isEmpty {
                    urlStr = u
                    break
                }
            }
            if Task.isCancelled { return }
            if urlStr == nil, let fallback = self.line?.checkM3u8, !fallback.isEmpty {
                urlStr = fallback
            }
            guard let s = urlStr, let rawURL = URL(string: s) else {
                self.error = "暂时无法获取播放地址，请切换线路或稍后重试"
                self.resolving = false
                return
            }
            // 主列表同时给出 H.264 与 HEVC(TS) 两路，系统解码器只能解出 HEVC 那路的音频，故先自行挑选 H.264 一路
            let finalURL = await HlsPicker.preferH264(from: rawURL)
            if Task.isCancelled { return }
            self.resolving = false
            self.play(finalURL)
        }
    }

    private func play(_ url: URL) {
        let asset = AVURLAsset(url: url, options: [
            "AVURLAssetHTTPHeaderFieldsKey": ["User-Agent": "Dart/3.1 (dart:io)"]
        ])
        let item = AVPlayerItem(asset: asset)
        currentTime = 0
        duration = 0
        player.replaceCurrentItem(with: item)
        player.play()
    }
}

// MARK: - HLS 主列表挑选（避开 macOS 无法解码的 HEVC-in-TS 一路）

enum HlsPicker {
    /// 若地址是 HLS 主列表（含 EXT-X-STREAM-INF），挑出首选一路的地址；已是媒体列表或拉取失败则原样返回
    static func preferH264(from url: URL) async -> URL {
        guard let text = await fetchText(url) else { return url }
        return pick(fromMaster: text, base: url) ?? url
    }

    private static func fetchText(_ url: URL) async -> String? {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.timeoutIntervalForRequest = 8
        cfg.timeoutIntervalForResource = 12
        cfg.requestCachePolicy = .reloadIgnoringLocalCacheData
        let session = URLSession(configuration: cfg)
        defer { session.finishTasksAndInvalidate() }
        var req = URLRequest(url: url)
        req.timeoutInterval = 8
        req.setValue("Dart/3.1 (dart:io)", forHTTPHeaderField: "User-Agent")
        guard let (data, resp) = try? await session.data(for: req),
              let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode),
              let text = String(data: data, encoding: .utf8) else { return nil }
        return text
    }

    static func pick(fromMaster text: String, base: URL) -> URL? {
        guard text.contains("#EXT-X-STREAM-INF") else { return nil }
        let lines = text.split(whereSeparator: \.isNewline).map { String($0).trimmingCharacters(in: .whitespaces) }

        struct Variant { let url: URL; let bandwidth: Int; let height: Int; let codecs: String }
        var variants: [Variant] = []
        var i = 0
        while i < lines.count {
            let line = lines[i]
            if line.hasPrefix("#EXT-X-STREAM-INF:") {
                let a = attrs(line)
                let bw = Int(a["BANDWIDTH"] ?? "") ?? 0
                let codecs = (a["CODECS"] ?? "").lowercased()
                var height = 0
                if let res = a["RESOLUTION"]?.lowercased(), let h = res.split(separator: "x").last, let v = Int(h) { height = v }
                var j = i + 1
                while j < lines.count, lines[j].isEmpty || lines[j].hasPrefix("#") { j += 1 }
                if j < lines.count, let u = URL(string: lines[j], relativeTo: base)?.absoluteURL {
                    variants.append(Variant(url: u, bandwidth: bw, height: height, codecs: codecs))
                }
                i = j
            }
            i += 1
        }
        guard !variants.isEmpty else { return nil }
        // 排除 HEVC / 杜比视界（macOS AVFoundation 对 TS 封装的这几类只解得出音频）
        let isHEVC: (Variant) -> Bool = { v in
            ["hvc1", "hev1", "dvh1", "dvhe", "dva1", "dvav"].contains { v.codecs.contains($0) }
        }
        let avc = variants.filter { !isHEVC($0) }
        let pool = avc.isEmpty ? variants : avc
        // 先看分辨率，再看码率
        return pool.max { ($0.height, $0.bandwidth) < ($1.height, $1.bandwidth) }?.url
    }

    private static func attrs(_ line: String) -> [String: String] {
        guard let colon = line.firstIndex(of: ":") else { return [:] }
        var parts: [String] = []
        var cur = ""
        var inQuote = false
        for ch in line[line.index(after: colon)...] {
            if ch == "\"" { inQuote.toggle(); cur.append(ch) }
            else if ch == "," && !inQuote { parts.append(cur); cur = "" }
            else { cur.append(ch) }
        }
        if !cur.isEmpty { parts.append(cur) }
        var out: [String: String] = [:]
        for p in parts {
            guard let eq = p.firstIndex(of: "=") else { continue }
            let k = p[..<eq].trimmingCharacters(in: .whitespaces).uppercased()
            var v = String(p[p.index(after: eq)...]).trimmingCharacters(in: .whitespaces)
            if v.count >= 2, v.hasPrefix("\""), v.hasSuffix("\"") { v = String(v.dropFirst().dropLast()) }
            out[k] = v
        }
        return out
    }
}

// MARK: - 系统播放器视图（原生控制条）

struct PlayerSurface: NSViewRepresentable {
    let player: AVPlayer
    var controls: AVPlayerViewControlsStyle = .floating
    func makeNSView(context: Context) -> AVPlayerView {
        let v = AVPlayerView()
        v.player = player
        v.controlsStyle = controls
        v.videoGravity = .resizeAspect
        v.showsFullScreenToggleButton = true
        return v
    }
    func updateNSView(_ v: AVPlayerView, context: Context) {
        if v.player !== player { v.player = player }
        if v.controlsStyle != controls { v.controlsStyle = controls }
    }
}

// MARK: - 播放浮层

struct PlayerView: View {
    let session: PlaySession
    @EnvironmentObject var app: AppState
    @StateObject private var model: PlayerModel
    @State private var showPanel = true
    /// 进入窗口内最大化前的选集面板展开状态，退出最大化时恢复
    @State private var panelBeforeTheater = true
    @State private var dragBase: CGPoint? = nil
    /// 小窗进度条拖动中的临时比例（nil = 跟随实际播放进度）
    @State private var seekDrag: Double? = nil

    init(session: PlaySession) {
        self.session = session
        _model = StateObject(wrappedValue: PlayerModel(session: session))
    }

    var body: some View {
        Group {
            if AppInfo.isSidebar {
                dockedLayout
            } else if app.playerMini {
                miniLayout
            } else {
                fullLayout
            }
        }
        .onAppear {
            model.start()
            // 以最大化状态进入（调试钩子 / 恢复）时，底部「数据源 · 剧集」默认收起
            if AppInfo.isSidebar, app.theater { panelBeforeTheater = showPanel; showPanel = false }
        }
        .onDisappear { model.stop() }
        .onChange(of: app.theater) { on in
            // 客户端内最大化：自动收起底部「数据源 · 剧集」面板，让画面铺满；退出时恢复原状态
            guard AppInfo.isSidebar else { return }
            if on {
                panelBeforeTheater = showPanel
                withAnimation(.easeInOut(duration: 0.16)) { showPanel = false }
            } else {
                withAnimation(.easeInOut(duration: 0.16)) { showPanel = panelBeforeTheater }
            }
        }
        .onExitCommand {
            if AppInfo.isSidebar, app.theater { withAnimation(.easeInOut(duration: 0.16)) { app.theater = false } }
        }
    }

    // MARK: 全屏 / 停靠（侧栏版）

    private var fullLayout: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            playerColumn
        }
    }

    private var dockedLayout: some View {
        ZStack {
            Color.black
            playerColumn
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var playerColumn: some View {
        VStack(spacing: 0) {
            topBar
            videoSurface
            if showPanel { bottomPanel }
        }
    }

    private var videoSurface: some View {
        ZStack {
            PlayerSurface(player: model.player)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            if model.resolving {
                overlayBox {
                    ProgressView().controlSize(.small).tint(.white)
                    Text("正在解析播放地址…").font(.system(size: 13)).foregroundStyle(.white.opacity(0.85))
                }
            } else if let err = model.error {
                overlayBox {
                    Image(systemName: "exclamationmark.triangle")
                        .font(.system(size: 26, weight: .light))
                        .foregroundStyle(Theme.accent)
                    Text(err)
                        .font(.system(size: 13))
                        .foregroundStyle(.white.opacity(0.85))
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: 380)
                    HStack(spacing: 10) {
                        Button("重试") { model.retry() }.buttonStyle(PrimaryButtonStyle(height: 34, horizontal: 20))
                        Button("换条线路") { switchToNextLine() }.buttonStyle(GhostButtonStyle(height: 34, horizontal: 16))
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    // MARK: 小窗（小窗版）

    private func miniSize(in bound: CGSize) -> CGSize {
        let w = min(max(bound.width * 0.34, 320), 460)
        return CGSize(width: w, height: w * 9.0 / 16.0 + 34)
    }

    private func clampedMiniOrigin(_ p: CGPoint, in bound: CGSize, size: CGSize) -> CGPoint {
        let m: CGFloat = 10
        let maxX = max(m, bound.width - size.width - m)
        let maxY = max(m, bound.height - size.height - m)
        return CGPoint(x: min(max(p.x, m), maxX), y: min(max(p.y, m), maxY))
    }

    private func defaultMiniOrigin(in bound: CGSize, size: CGSize) -> CGPoint {
        CGPoint(x: bound.width - size.width - 24, y: bound.height - size.height - 24)
    }

    private var miniLayout: some View {
        GeometryReader { geo in
            let size = miniSize(in: geo.size)
            let origin = clampedMiniOrigin(app.miniOrigin ?? defaultMiniOrigin(in: geo.size, size: size),
                                           in: geo.size, size: size)
            miniCard(width: size.width,
                     windowDrag: DragGesture(minimumDistance: 5)
                        .onChanged { value in
                            let base = dragBase ?? origin
                            if dragBase == nil { dragBase = origin }
                            app.miniOrigin = clampedMiniOrigin(
                                CGPoint(x: base.x + value.translation.width, y: base.y + value.translation.height),
                                in: geo.size, size: size)
                        }
                        .onEnded { _ in dragBase = nil })
                .frame(width: size.width, height: size.height)
                .offset(x: origin.x, y: origin.y)
                .frame(width: geo.size.width, height: geo.size.height, alignment: .topLeading)
        }
    }

    private func miniCard<G: Gesture>(width: CGFloat, windowDrag: G) -> some View {
        VStack(spacing: 0) {
            ZStack {
                // 小窗不用 AVPlayerView 原生悬浮控制条（在小尺寸下会占掉近半画面），改用下方紧凑控制条
                PlayerSurface(player: model.player, controls: .none)
                    .frame(width: width, height: width * 9.0 / 16.0)
                if model.resolving {
                    Color.black.opacity(0.4)
                    HStack(spacing: 6) {
                        ProgressView().controlSize(.mini).tint(.white)
                        Text("解析中…").font(.system(size: 11.5)).foregroundStyle(.white.opacity(0.88))
                    }
                } else if let err = model.error {
                    Color.black.opacity(0.6)
                    VStack(spacing: 6) {
                        Text(err)
                            .font(.system(size: 11))
                            .foregroundStyle(.white.opacity(0.88))
                            .lineLimit(2)
                            .multilineTextAlignment(.center)
                        Button("重试") { model.retry() }
                            .buttonStyle(PrimaryButtonStyle(height: 26, horizontal: 14))
                    }
                    .padding(.horizontal, 16)
                } else {
                    // 点击画面切换播放 / 暂停，不弹出大控制条
                    Color.clear
                        .contentShape(Rectangle())
                        .onTapGesture { togglePlayPause() }
                        .help(model.playing ? "点击暂停" : "点击播放")
                }
            }
            .frame(width: width, height: width * 9.0 / 16.0)
            .contentShape(Rectangle())
            .simultaneousGesture(windowDrag)
            .overlay(alignment: .bottom) {
                if !model.resolving && model.error == nil && model.duration > 0 {
                    miniSeekBar(width: width)
                }
            }
            .clipped()
            miniControlBar
                .simultaneousGesture(windowDrag)
        }
        .frame(width: width)
        .background(Theme.bgSoft)
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.strokeHi, lineWidth: 1))
        .shadow(color: .black.opacity(0.55), radius: 22, y: 10)
    }

    /// 小窗底部细进度条：高 3pt 视觉，命中区 18pt；可点击跳转、可按住拖动，拖动时上方显示时间气泡
    private func miniSeekBar(width: CGFloat) -> some View {
        let dur = model.duration
        let frac: Double = seekDrag ?? (dur > 0 ? min(max(model.currentTime / dur, 0), 1) : 0)
        return ZStack(alignment: .bottomLeading) {
            LinearGradient(colors: [.clear, .black.opacity(0.6)], startPoint: .top, endPoint: .bottom)
                .frame(width: width, height: 22)
                .allowsHitTesting(false)
            ZStack(alignment: .leading) {
                Capsule().fill(Color.white.opacity(0.32)).frame(width: width, height: 3)
                Capsule().fill(Theme.accent).frame(width: max(0, width * CGFloat(frac)), height: 3)
                if seekDrag != nil {
                    Circle().fill(Theme.accent)
                        .frame(width: 9, height: 9)
                        .shadow(color: .black.opacity(0.5), radius: 2, y: 1)
                        .offset(x: max(0, min(width - 9, width * CGFloat(frac) - 4.5)))
                }
            }
            .frame(width: width, height: 3, alignment: .leading)
            .padding(.bottom, 1)
            if let d = seekDrag, dur > 0 {
                Text("\(fmtTime(d * dur)) / \(fmtTime(dur))")
                    .font(.system(size: 10.5, weight: .semibold, design: .rounded))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 7).padding(.vertical, 3)
                    .background(Capsule().fill(Color.black.opacity(0.76)))
                    .frame(width: width, alignment: .center)
                    .padding(.bottom, 12)
                    .allowsHitTesting(false)
            }
        }
        .frame(width: width, height: 22)
        .contentShape(Rectangle())
        .gesture(
            DragGesture(minimumDistance: 0)
                .onChanged { v in
                    let f = min(max(Double(v.location.x / width), 0), 1)
                    seekDrag = f
                    model.seek(toFraction: f)
                }
                .onEnded { v in
                    let f = min(max(Double(v.location.x / width), 0), 1)
                    model.seek(toFraction: f)
                    seekDrag = nil
                }
        )
        .help("点击或拖动跳转进度")
    }

    private func fmtTime(_ sec: Double) -> String {
        let t = max(0, Int(sec))
        if t >= 3600 { return String(format: "%d:%02d:%02d", t / 3600, (t % 3600) / 60, t % 60) }
        return String(format: "%02d:%02d", t / 60, t % 60)
    }

    private func togglePlayPause() {
        if model.player.rate == 0 { model.player.play() } else { model.player.pause() }
    }

    private var miniControlBar: some View {
        HStack(spacing: 6) {
            Image(systemName: "line.3.horizontal")
                .font(.system(size: 9.5, weight: .semibold))
                .foregroundStyle(Theme.textTertiary)
            Button {
                togglePlayPause()
            } label: {
                Image(systemName: model.playing ? "pause.fill" : "play.fill")
                    .font(.system(size: 10.5, weight: .bold))
                    .foregroundStyle(Theme.textPrimary)
                    .frame(width: 22, height: 22)
                    .background(Circle().fill(Theme.surface))
                    .overlay(Circle().stroke(Theme.stroke, lineWidth: 1))
                    .contentShape(Circle())
            }
            .buttonStyle(.plain)
            .help(model.playing ? "暂停" : "播放")
            Text(session.vod.vodName)
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(Theme.textPrimary)
                .lineLimit(1)
            Spacer(minLength: 4)
            if model.waiting && !model.resolving && model.error == nil {
                ProgressView().controlSize(.mini)
            }
            Button {
                withAnimation(.easeInOut(duration: 0.16)) { app.playerMini = false }
            } label: {
                Image(systemName: "pip.exit")
                    .font(.system(size: 11.5, weight: .semibold))
                    .foregroundStyle(Theme.textPrimary)
                    .frame(width: 24, height: 24)
                    .background(Circle().fill(Theme.surface))
                    .overlay(Circle().stroke(Theme.stroke, lineWidth: 1))
                    .contentShape(Circle())
            }
            .buttonStyle(.plain)
            .help("放大回全屏")
            Button {
                app.player = nil
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 10.5, weight: .bold))
                    .foregroundStyle(Theme.textPrimary)
                    .frame(width: 24, height: 24)
                    .background(Circle().fill(Theme.surface))
                    .overlay(Circle().stroke(Theme.stroke, lineWidth: 1))
                    .contentShape(Circle())
            }
            .buttonStyle(.plain)
            .help("关闭播放")
        }
        .padding(.horizontal, 10)
        .frame(height: 34)
        .background(Theme.bgSoft)
    }

    private func switchToNextLine() {
        guard model.lines.count > 1 else { return }
        model.selectLine((model.lineIndex + 1) % model.lines.count)
    }

    private var topBar: some View {
        HStack(spacing: 12) {
            Button {
                app.player = nil
            } label: {
                HStack(spacing: 5) {
                    Image(systemName: "chevron.left").font(.system(size: 11, weight: .bold))
                    Text("返回")
                }
            }
            .buttonStyle(GhostButtonStyle(height: 30, horizontal: 12))

            VStack(alignment: .leading, spacing: 1) {
                Text(session.vod.vodName)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(1)
                Text("\(model.line?.playerName ?? "") · \(model.epTitle)")
                    .font(.system(size: 11.5))
                    .foregroundStyle(Theme.textTertiary)
                    .lineLimit(1)
            }
            Spacer()
            if model.waiting && !model.resolving && model.error == nil {
                ProgressView().controlSize(.small)
            }
            Button {
                app.alwaysOnTop.toggle()
            } label: {
                HStack(spacing: 5) {
                    Image(systemName: app.alwaysOnTop ? "pin.fill" : "pin")
                    Text(app.alwaysOnTop ? "已置顶" : "置顶")
                }
            }
            .buttonStyle(GhostButtonStyle(height: 30, horizontal: 12))
            .help(app.alwaysOnTop ? "取消窗口置顶" : "窗口置顶，始终显示在其他窗口之上（⇧⌘T）")
            if AppInfo.isSidebar {
                Button {
                    withAnimation(.easeInOut(duration: 0.16)) { app.theater.toggle() }
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: app.theater ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right")
                        Text(app.theater ? "还原分栏" : "最大化")
                    }
                }
                .buttonStyle(GhostButtonStyle(height: 30, horizontal: 12))
                .help(app.theater ? "还原左侧导航、「边看边找」与选集" : "在客户端窗口内最大化播放，收起左侧导航、「边看边找」与底部数据源 / 剧集（Esc 退出）")
            } else {
                Button {
                    withAnimation(.easeInOut(duration: 0.16)) { app.playerMini = true }
                } label: {
                    HStack(spacing: 5) {
                        Image(systemName: "pip.enter")
                        Text("小窗")
                    }
                }
                .buttonStyle(GhostButtonStyle(height: 30, horizontal: 12))
                .help("缩成小窗，边播边逛其他影片")
            }
            Button {
                withAnimation(.easeInOut(duration: 0.16)) { showPanel.toggle() }
            } label: {
                HStack(spacing: 5) {
                    Image(systemName: "list.bullet")
                    Text(showPanel ? "收起选集" : "选集")
                }
            }
            .buttonStyle(GhostButtonStyle(height: 30, horizontal: 12))
        }
        .padding(.horizontal, 16)
        .frame(height: 48)
        .background(Theme.bgSoft)
    }

    private var bottomPanel: some View {
        VStack(alignment: .leading, spacing: 10) {
            // 线路与选集改为自动换行（选集超高后纵向滚动），窗口窄或集数多时不会被裁在右边、普通滚轮也能翻到
            if model.lines.count > 1 {
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(Array(model.lines.enumerated()), id: \.offset) { i, l in
                        Chip(text: lineTitle(l), selected: i == model.lineIndex) {
                            model.selectLine(i)
                        }
                    }
                }
            }
            if model.eps.count > 1 {
                FlowScroll(spacing: 8, lineSpacing: 8, maxHeight: 128) {
                    ForEach(Array(model.eps.enumerated()), id: \.offset) { j, ep in
                        Button { model.selectEp(j) } label: {
                            Text(ep.epName?.isEmpty == false ? ep.epName! : "第\(j + 1)集")
                                .font(.system(size: 12.5, weight: j == model.epIndex ? .semibold : .regular))
                                .foregroundStyle(j == model.epIndex ? Color(hex: 0x1A1205) : Theme.textPrimary)
                                .lineLimit(1)
                                .padding(.horizontal, 12)
                                .frame(minWidth: 58, minHeight: 30)
                                .background(
                                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                                        .fill(j == model.epIndex ? AnyShapeStyle(Theme.accentGradient) : AnyShapeStyle(Theme.surface))
                                )
                                .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(j == model.epIndex ? Color.clear : Theme.stroke, lineWidth: 1))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.bgSoft)
        .overlay(alignment: .top) { Rectangle().fill(Theme.stroke).frame(height: 1) }
    }

    private func lineTitle(_ l: PlayerLine) -> String {
        let n = l.totalEpCount ?? (l.epList?.count ?? 0)
        return n > 1 ? "\(l.playerName) · \(n)集" : l.playerName
    }

    private func overlayBox<C: View>(@ViewBuilder _ content: () -> C) -> some View {
        VStack(spacing: 12) { content() }
            .padding(.horizontal, 28)
            .padding(.vertical, 22)
            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.black.opacity(0.72)))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Color.white.opacity(0.1), lineWidth: 1))
    }
}
