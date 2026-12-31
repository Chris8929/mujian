import SwiftUI
import AppKit
import CryptoKit

// MARK: - 图片加载（内存缓存 + 磁盘缓存 300MB + 重试）

final class ImageCache {
    static let shared = ImageCache()
    private let cache = NSCache<NSURL, NSImage>()
    private var inflight: [URL: Task<NSImage?, Never>] = [:]
    private let lock = NSLock()
    private let session: URLSession

    // 磁盘缓存：Application Support/Mujian/imgcache（300MB 上限，按 mtime 从旧到新淘汰）
    private let diskQueue = DispatchQueue(label: "app.mujian.imagecache.disk", qos: .utility)
    private let diskDir: URL
    private let maxDiskBytes: Int64 = 300 * 1024 * 1024
    private let trimToBytes: Int64 = 240 * 1024 * 1024
    private let maxEntryBytes: Int = 30 * 1024 * 1024
    private var totalDiskBytes: Int64 = -1

    private init() {
        cache.countLimit = 800
        let cfg = URLSessionConfiguration.default
        cfg.timeoutIntervalForRequest = 20
        cfg.timeoutIntervalForResource = 40
        session = URLSession(configuration: cfg)
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: NSHomeDirectory()).appendingPathComponent("Library/Application Support")
        diskDir = base.appendingPathComponent("Mujian/imgcache", isDirectory: true)
        try? FileManager.default.createDirectory(at: diskDir, withIntermediateDirectories: true)
        diskQueue.async { [weak self] in self?.rescanAndTrimLocked() }
    }

    func cached(_ url: URL) -> NSImage? { cache.object(forKey: url as NSURL) }

    func image(for url: URL) async -> NSImage? {
        if let c = cached(url) { return c }
        // 1) 先读磁盘缓存（命中不再联网）
        if let img = await readFromDisk(url) {
            cache.setObject(img, forKey: url as NSURL)
            return img
        }
        // 2) 未命中：同一 URL 合并下载，成功后落盘
        lock.lock()
        var task = inflight[url]
        if task == nil {
            task = Task {
                for attempt in 0..<2 {
                    if Task.isCancelled { return nil }
                    var req = URLRequest(url: url)
                    req.timeoutInterval = 20
                    req.setValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15", forHTTPHeaderField: "User-Agent")
                    if let (data, resp) = try? await self.session.data(for: req),
                       let http = resp as? HTTPURLResponse, http.statusCode < 400,
                       !data.isEmpty, data.count <= 30 * 1024 * 1024,
                       let img = NSImage(data: data) {
                        self.writeToDisk(url, data: data)
                        return img
                    }
                    try? await Task.sleep(nanoseconds: UInt64(220_000_000 * (attempt + 1)))
                }
                return nil
            }
            inflight[url] = task
        }
        let running = task!
        lock.unlock()
        let img = await running.value
        lock.lock()
        if let img { cache.setObject(img, forKey: url as NSURL) }
        inflight[url] = nil
        lock.unlock()
        return img
    }

    // MARK: 磁盘缓存

    private func diskFile(for url: URL) -> URL {
        let s = url.absoluteString
        let digest = Insecure.MD5.hash(data: Data(s.utf8)).map { String(format: "%02x", $0) }.joined()
        let rawExt = url.pathExtension.lowercased()
        let ext = (rawExt.count >= 2 && rawExt.count <= 5 && rawExt.allSatisfy { $0.isLetter || $0.isNumber }) ? rawExt : "img"
        return diskDir.appendingPathComponent(digest + "." + ext)
    }

    private func readFromDisk(_ url: URL) async -> NSImage? {
        let f = diskFile(for: url)
        return await withCheckedContinuation { (cont: CheckedContinuation<NSImage?, Never>) in
            diskQueue.async {
                let fm = FileManager.default
                guard let attrs = try? fm.attributesOfItem(atPath: f.path),
                      let size = attrs[.size] as? NSNumber, size.intValue > 0,
                      let data = try? Data(contentsOf: f),
                      let img = NSImage(data: data) else {
                    cont.resume(returning: nil)
                    return
                }
                try? fm.setAttributes([.modificationDate: Date()], ofItemAtPath: f.path)
                cont.resume(returning: img)
            }
        }
    }

    private func writeToDisk(_ url: URL, data: Data) {
        guard !data.isEmpty, data.count <= maxEntryBytes else { return }
        diskQueue.async { [weak self] in
            guard let self = self else { return }
            let fm = FileManager.default
            if !fm.fileExists(atPath: self.diskDir.path) {
                try? fm.createDirectory(at: self.diskDir, withIntermediateDirectories: true)
            }
            let f = self.diskFile(for: url)
            let tmp = self.diskDir.appendingPathComponent(f.lastPathComponent + "." + UUID().uuidString + ".tmp")
            do {
                try data.write(to: tmp)
                if fm.fileExists(atPath: f.path) { try? fm.removeItem(at: f) }
                try fm.moveItem(at: tmp, to: f)
            } catch {
                try? fm.removeItem(at: tmp)
                return
            }
            if self.totalDiskBytes < 0 { self.rescanLocked() }
            self.totalDiskBytes += Int64(data.count)
            if self.totalDiskBytes > self.maxDiskBytes { self.trimLocked() }
        }
    }

    private func rescanLocked() {
        let fm = FileManager.default
        var sum: Int64 = 0
        if let names = try? fm.contentsOfDirectory(atPath: diskDir.path) {
            for n in names {
                let p = diskDir.appendingPathComponent(n)
                if n.hasSuffix(".tmp") { try? fm.removeItem(at: p); continue }
                if let attrs = try? fm.attributesOfItem(atPath: p.path), let size = attrs[.size] as? NSNumber {
                    sum += size.int64Value
                }
            }
        }
        totalDiskBytes = sum
    }

    private func rescanAndTrimLocked() {
        rescanLocked()
        if totalDiskBytes > maxDiskBytes { trimLocked() }
    }

    /// 超限按 mtime 从旧到新删到 trimToBytes 以下（必须在 diskQueue 上调用）
    private func trimLocked() {
        if totalDiskBytes < 0 { rescanLocked() }
        if totalDiskBytes <= maxDiskBytes { return }
        let fm = FileManager.default
        guard let names = try? fm.contentsOfDirectory(atPath: diskDir.path) else { return }
        var items: [(URL, Int64, Date)] = []
        for n in names where !n.hasSuffix(".tmp") {
            let p = diskDir.appendingPathComponent(n)
            if let attrs = try? fm.attributesOfItem(atPath: p.path),
               let size = attrs[.size] as? NSNumber,
               let mdate = attrs[.modificationDate] as? Date {
                items.append((p, size.int64Value, mdate))
            }
        }
        items.sort { $0.2 < $1.2 }
        var sum = totalDiskBytes
        for it in items {
            if sum <= trimToBytes { break }
            if (try? fm.removeItem(at: it.0)) != nil { sum -= it.1 }
        }
        totalDiskBytes = sum
    }
}

/// 网络图片：加载中显示占位与进度，失败显示占位图标
struct RemoteImage: View {
    let url: URL?
    @State private var image: NSImage?
    @State private var failed = false

    var body: some View {
        GeometryReader { geo in
            ZStack {
                if let image {
                    Image(nsImage: image)
                        .resizable()
                        .interpolation(.high)
                        .aspectRatio(contentMode: .fill)
                        .frame(width: geo.size.width, height: geo.size.height)
                        .clipped()
                } else if failed {
                    placeholder
                } else {
                    placeholder.overlay(ProgressView().controlSize(.small).tint(Theme.textTertiary))
                }
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .task(id: url) {
            image = nil
            failed = false
            guard let url else { failed = true; return }
            if let c = ImageCache.shared.cached(url) { image = c; return }
            let img = await ImageCache.shared.image(for: url)
            if Task.isCancelled { return }
            if let img { image = img } else { failed = true }
        }
    }

    private var placeholder: some View {
        ZStack {
            Theme.posterPlaceholder
            Image(systemName: "film")
                .font(.system(size: 20, weight: .light))
                .foregroundStyle(Theme.textTertiary)
        }
    }
}

/// 固定 10:14 比例的竖版海报，宽度由父容器决定
struct PosterImage: View {
    let url: URL?
    var radius: CGFloat = 10
    var body: some View {
        Color.clear
            .aspectRatio(10.0 / 14.0, contentMode: .fit)
            .overlay(RemoteImage(url: url))
            .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
    }
}

// MARK: - 基础控件

struct Chip: View {
    let text: String
    var selected: Bool = false
    var action: (() -> Void)? = nil

    var body: some View {
        Group {
            if let action {
                Button(action: action) { label }.buttonStyle(.plain)
            } else {
                label
            }
        }
    }

    private var label: some View {
        Text(text)
            .font(.system(size: 12.5, weight: selected ? .semibold : .regular))
            .foregroundStyle(selected ? Color(hex: 0x1A1205) : Theme.textSecondary)
            .lineLimit(1)
            .padding(.horizontal, 13)
            .padding(.vertical, 6)
            .background(
                Group {
                    if selected { Capsule().fill(Theme.accentGradient) }
                    else { Capsule().fill(Theme.surfaceHi) }
                }
            )
            .overlay(Capsule().stroke(selected ? Color.clear : Theme.stroke, lineWidth: 1))
            .contentShape(Capsule())
    }
}

struct SectionHeader: View {
    let title: String
    var subtitle: String? = nil
    var actionTitle: String? = nil
    var action: (() -> Void)? = nil

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Text(title)
                .font(.system(size: 19, weight: .bold))
                .foregroundStyle(Theme.textPrimary)
            if let subtitle, !subtitle.isEmpty {
                Text(subtitle)
                    .font(.system(size: 12.5))
                    .foregroundStyle(Theme.textTertiary)
                    .lineLimit(1)
            }
            Spacer(minLength: 8)
            if let actionTitle, let action {
                Button(action: action) {
                    HStack(spacing: 3) {
                        Text(actionTitle)
                        Image(systemName: "chevron.right").font(.system(size: 10, weight: .semibold))
                    }
                    .font(.system(size: 12.5))
                    .foregroundStyle(Theme.textSecondary)
                }
                .buttonStyle(.plain)
            }
        }
    }
}

struct EmptyStateView: View {
    let icon: String
    let title: String
    let message: String
    var actionTitle: String? = nil
    var action: (() -> Void)? = nil

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: icon)
                .font(.system(size: 34, weight: .light))
                .foregroundStyle(Theme.textTertiary)
            Text(title)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(Theme.textPrimary)
            if !message.isEmpty {
                Text(message)
                    .font(.system(size: 13))
                    .foregroundStyle(Theme.textSecondary)
                    .multilineTextAlignment(.center)
                    .lineSpacing(3)
                    .frame(maxWidth: 420)
            }
            if let actionTitle, let action {
                Button(action: action) {
                    Text(actionTitle)
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(Color(hex: 0x1A1205))
                        .padding(.horizontal, 18).padding(.vertical, 8)
                        .background(Capsule().fill(Theme.accentGradient))
                }
                .buttonStyle(.plain)
                .padding(.top, 4)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 44)
        .padding(.horizontal, 20)
    }
}

struct PrimaryButtonStyle: ButtonStyle {
    var height: CGFloat = 38
    var horizontal: CGFloat = 22
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 14, weight: .semibold))
            .foregroundStyle(Color(hex: 0x1A1205))
            .padding(.horizontal, horizontal)
            .frame(height: height)
            .background(Capsule().fill(Theme.accentGradient).opacity(configuration.isPressed ? 0.82 : 1))
            .scaleEffect(configuration.isPressed ? 0.985 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

struct GhostButtonStyle: ButtonStyle {
    var height: CGFloat = 34
    var horizontal: CGFloat = 16
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 13, weight: .medium))
            .foregroundStyle(Theme.textPrimary)
            .padding(.horizontal, horizontal)
            .frame(height: height)
            .background(Capsule().fill(configuration.isPressed ? Theme.surfaceHi : Theme.surface))
            .overlay(Capsule().stroke(Theme.strokeHi, lineWidth: 1))
            .scaleEffect(configuration.isPressed ? 0.985 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

// MARK: - 流式布局（筛选条件、选集等自动换行）

struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    var lineSpacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxW = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0, maxX: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(.unspecified)
            if x > 0 && x + s.width > maxW {
                x = 0; y += rowH + lineSpacing; rowH = 0
            }
            x += s.width + spacing
            rowH = max(rowH, s.height)
            maxX = max(maxX, x - spacing)
        }
        return CGSize(width: proposal.width ?? maxX, height: y + rowH)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let maxW = bounds.width
        var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(.unspecified)
            if x > 0 && x + s.width > maxW {
                x = 0; y += rowH + lineSpacing; rowH = 0
            }
            v.place(at: CGPoint(x: bounds.minX + x, y: bounds.minY + y), proposal: ProposedViewSize(s))
            x += s.width + spacing
            rowH = max(rowH, s.height)
        }
    }
}

// MARK: - 自动换行的条件条（超过最大高度后纵向滚动，不依赖横向滚轮）

private struct FlowHeightKey: PreferenceKey {
    static var defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = max(value, nextValue()) }
}

/// 流式换行的标签/选集条：宽度不够时自动折行；超过 maxHeight 后改为纵向滚动（普通鼠标滚轮即可）
struct FlowScroll<Content: View>: View {
    var spacing: CGFloat = 8
    var lineSpacing: CGFloat = 8
    var maxHeight: CGFloat = 132
    @ViewBuilder var content: () -> Content
    @State private var contentHeight: CGFloat = 0

    var body: some View {
        let overflow = contentHeight > maxHeight + 0.5
        ScrollView(.vertical, showsIndicators: overflow) {
            FlowLayout(spacing: spacing, lineSpacing: lineSpacing) { content() }
                .background(
                    GeometryReader { g in
                        Color.clear.preference(key: FlowHeightKey.self, value: g.size.height)
                    }
                )
                .padding(.trailing, overflow ? 6 : 0)
        }
        .frame(height: min(max(contentHeight, 1), maxHeight))
        .onPreferenceChange(FlowHeightKey.self) { h in
            if abs(h - contentHeight) > 0.5 { contentHeight = h }
        }
    }
}

// MARK: - 海报卡片

/// 竖版影片卡片（网格通用）
struct VodCard: View {
    let vod: Vod
    /// nil = 跟随网格列宽自适应；给定值 = 固定宽度
    var width: CGFloat? = 138
    var showMeta: Bool = true
    var onTap: () -> Void
    @State private var hovering = false

    var body: some View {
        Button(action: onTap) {
            VStack(alignment: .leading, spacing: 7) {
                ZStack(alignment: .topLeading) {
                    PosterImage(url: vod.coverURL)
                    HStack(alignment: .top) {
                        if let corner = vod.cornerLabel, !corner.isEmpty {
                            Text(corner)
                                .font(.system(size: 10, weight: .semibold))
                                .foregroundStyle(.white)
                                .lineLimit(1)
                                .padding(.horizontal, 6).padding(.vertical, 3)
                                .background(Capsule().fill(Color.black.opacity(0.58)))
                        }
                        Spacer(minLength: 0)
                        if let s = vod.scoreValue, s > 0 {
                            Text(String(format: "%.1f", s))
                                .font(.system(size: 11, weight: .heavy, design: .rounded))
                                .foregroundStyle(Theme.accent)
                                .padding(.horizontal, 5).padding(.vertical, 2)
                                .background(Capsule().fill(Color.black.opacity(0.62)))
                        }
                    }
                    .padding(7)
                }
                .frame(width: width)
                .overlay(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .stroke(hovering ? Theme.accent.opacity(0.85) : Color.clear, lineWidth: 1.5)
                )
                .shadow(color: .black.opacity(hovering ? 0.55 : 0), radius: 12, x: 0, y: 6)

                Text(vod.vodName)
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(hovering ? Theme.accent : Theme.textPrimary)
                    .lineLimit(1)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if showMeta, !vod.metaLine.isEmpty {
                    Text(vod.metaLine)
                        .font(.system(size: 11))
                        .foregroundStyle(Theme.textTertiary)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .frame(width: width, alignment: .leading)
        }
        .buttonStyle(.plain)
        .scaleEffect(hovering ? 1.035 : 1)
        .animation(.spring(response: 0.28, dampingFraction: 0.78), value: hovering)
        .onHover { hovering = $0 }
    }
}

/// 居中错误提示（带重试）
struct RetryView: View {
    let message: String
    var retry: () -> Void

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "wifi.exclamationmark")
                .font(.system(size: 30, weight: .light))
                .foregroundStyle(Theme.accent)
            Text(message)
                .font(.system(size: 13))
                .foregroundStyle(Theme.textSecondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 420)
            Button("重试", action: retry)
                .buttonStyle(GhostButtonStyle())
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 40)
    }
}

/// 小标签（绿色/橙色提示文字）
struct Pill: View {
    let text: String
    var color: Color = Theme.accent
    var body: some View {
        Text(text)
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(color)
            .padding(.horizontal, 7).padding(.vertical, 2.5)
            .background(Capsule().fill(color.opacity(0.14)))
            .overlay(Capsule().stroke(color.opacity(0.28), lineWidth: 0.8))
    }
}

// MARK: - 品牌标识（Logo.png 为满版圆角图形，随包分发）

struct BrandMark: View {
    var size: CGFloat = 44
    var body: some View {
        Group {
            if let img = NSImage(named: "Logo") {
                Image(nsImage: img)
                    .resizable()
                    .interpolation(.high)
                    .aspectRatio(contentMode: .fit)
            } else {
                RoundedRectangle(cornerRadius: size * 0.225, style: .continuous)
                    .fill(Theme.accentGradient)
            }
        }
        .frame(width: size, height: size)
    }
}
