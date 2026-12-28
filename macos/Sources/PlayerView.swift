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

    private var statusObs: AnyCancellable?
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
        resolveAndPlay()
    }

    func stop() {
        task?.cancel()
        statusObs?.cancel()
        statusObs = nil
        player.pause()
        player.replaceCurrentItem(with: nil)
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
    func makeNSView(context: Context) -> AVPlayerView {
        let v = AVPlayerView()
        v.player = player
        v.controlsStyle = .floating
        v.videoGravity = .resizeAspect
        v.showsFullScreenToggleButton = true
        return v
    }
    func updateNSView(_ v: AVPlayerView, context: Context) {
        if v.player !== player { v.player = player }
    }
}

// MARK: - 播放浮层

struct PlayerView: View {
    let session: PlaySession
    @EnvironmentObject var app: AppState
    @StateObject private var model: PlayerModel
    @State private var showPanel = true

    init(session: PlaySession) {
        self.session = session
        _model = StateObject(wrappedValue: PlayerModel(session: session))
    }

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            VStack(spacing: 0) {
                topBar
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
                if showPanel { bottomPanel }
            }
        }
        .onAppear { model.start() }
        .onDisappear { model.stop() }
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
            if model.lines.count > 1 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(Array(model.lines.enumerated()), id: \.offset) { i, l in
                            Chip(text: lineTitle(l), selected: i == model.lineIndex) {
                                model.selectLine(i)
                            }
                        }
                    }
                    .padding(.vertical, 1)
                }
            }
            if model.eps.count > 1 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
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
                    .padding(.vertical, 1)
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
