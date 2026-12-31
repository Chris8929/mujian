import SwiftUI
import AppKit
import AVKit

// MARK: - 电视直播：频道筛选

enum TvFilters {
    static let fav = "__fav__"
    static let recent = "__recent__"

    static var categories: [String] { [""] + [fav, recent] + TvCatalog.groupOrder }

    static func list(cat: String, query: String, fav favIds: [String], recent recentIds: [String]) -> [TvChannel] {
        var base: [TvChannel]
        if cat == fav {
            base = favIds.compactMap { TvCatalog.channel(id: $0) }
        } else if cat == recent {
            base = recentIds.compactMap { TvCatalog.channel(id: $0) }
        } else if cat.isEmpty {
            base = TvCatalog.channels
        } else {
            base = TvCatalog.channels.filter { $0.group == cat }
        }
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return base }
        return base.filter { $0.name.localizedCaseInsensitiveContains(q) || $0.group.localizedCaseInsensitiveContains(q) }
    }

    static func title(_ key: String, favCount: Int, recentCount: Int) -> String {
        switch key {
        case "": return "全部"
        case fav: return favCount > 0 ? "★ 收藏 (\(favCount))" : "★ 收藏"
        case recent: return recentCount > 0 ? "◷ 最近 (\(recentCount))" : "◷ 最近"
        default: return key
        }
    }
}

// MARK: - 台标（打包在 Resources/tvlogo/tvNN.png，离线可用）

struct TvLogoView: View {
    let logo: String
    var width: CGFloat = 64
    @State private var image: NSImage? = nil

    var body: some View {
        Group {
            if let image {
                Image(nsImage: image)
                    .resizable()
                    .interpolation(.high)
                    .aspectRatio(contentMode: .fit)
            } else {
                Image(systemName: "tv")
                    .font(.system(size: width * 0.32, weight: .medium))
                    .foregroundStyle(Theme.textTertiary)
            }
        }
        .frame(width: width, height: width * 0.6)
        .task(id: logo) {
            guard !logo.isEmpty else { image = nil; return }
            let url = Bundle.main.url(forResource: logo, withExtension: "png", subdirectory: "tvlogo")
                ?? Bundle.main.url(forResource: logo, withExtension: "png")
            if let url, let img = NSImage(contentsOf: url) {
                image = img
            } else {
                image = nil
            }
        }
    }
}

// MARK: - 分类标签条

private struct TvChip: View {
    let text: String
    var selected: Bool = false
    var small: Bool = true
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(text)
                .font(.system(size: small ? 12 : 12.5, weight: selected ? .semibold : .regular))
                .foregroundStyle(selected ? Color(hex: 0x1A1205) : Theme.textSecondary)
                .lineLimit(1)
                .padding(.horizontal, small ? 11 : 13)
                .padding(.vertical, small ? 5 : 6)
                .background(
                    Group {
                        if selected { Capsule().fill(Theme.accentGradient) }
                        else { Capsule().fill(Theme.surfaceHi) }
                    }
                )
                .overlay(Capsule().stroke(selected ? Color.clear : Theme.stroke, lineWidth: 1))
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
    }
}

private struct TvCategoryBar: View {
    @Binding var cat: String
    let favCount: Int
    let recentCount: Int
    var small: Bool = true

    var body: some View {
        FlowLayout(spacing: 6, lineSpacing: 6) {
            ForEach(TvFilters.categories, id: \.self) { key in
                TvChip(text: TvFilters.title(key, favCount: favCount, recentCount: recentCount),
                       selected: cat == key, small: small) {
                    cat = key
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - 频道卡片（电视首页网格）

struct TvChannelCard: View {
    let channel: TvChannel
    var isCurrent: Bool = false
    var isFav: Bool = false
    var onTap: () -> Void
    var onFav: (() -> Void)? = nil
    @State private var hover = false

    var body: some View {
        Button(action: onTap) {
            VStack(alignment: .leading, spacing: 8) {
                ZStack {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .fill(Color(hex: 0x15171C))
                    TvLogoView(logo: channel.logo, width: 86)
                    VStack {
                        HStack {
                            if isCurrent { Pill(text: "播放中", color: Theme.mint) }
                            Spacer()
                            if isFav && !isCurrent {
                                Image(systemName: "star.fill")
                                    .font(.system(size: 10))
                                    .foregroundStyle(Theme.accent)
                            }
                        }
                        Spacer()
                    }
                    .padding(8)
                }
                .frame(height: 92)
                .overlay(
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .stroke(isCurrent ? Theme.accent : (hover ? Theme.accent.opacity(0.7) : Theme.stroke),
                                lineWidth: isCurrent ? 1.5 : 1)
                )
                .shadow(color: .black.opacity(hover ? 0.45 : 0), radius: 10, y: 5)

                Text(channel.name)
                    .font(.system(size: 13.5, weight: .semibold))
                    .foregroundStyle(hover ? Theme.accent : Theme.textPrimary)
                    .lineLimit(1)
                Text("\(channel.group) · \(channel.urls.count) 路备线")
                    .font(.system(size: 11))
                    .foregroundStyle(Theme.textTertiary)
                    .lineLimit(1)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .scaleEffect(hover ? 1.02 : 1)
        .animation(.easeOut(duration: 0.14), value: hover)
        .onHover { hover = $0 }
        .contextMenu {
            if let onFav {
                Button(isFav ? "取消收藏" : "收藏频道", action: onFav)
            }
        }
    }
}

// MARK: - 电视首页（左侧导航「电视」：频道网格 + 分类 + 搜索）

struct TvHomeView: View {
    @ObservedObject var model: TvModel
    @EnvironmentObject var app: AppState
    @State private var cat: String = ""
    @State private var query: String = ""

    private var items: [TvChannel] {
        TvFilters.list(cat: cat, query: query, fav: model.favoriteIds, recent: model.recentIds)
    }

    var body: some View {
        VStack(spacing: 0) {
            header
            Rectangle().fill(Theme.stroke).frame(height: 1)
            ScrollView(showsIndicators: false) {
                VStack(alignment: .leading, spacing: 14) {
                    TvCategoryBar(cat: $cat, favCount: model.favoriteIds.count, recentCount: model.recentIds.count, small: false)
                    grid
                    Color.clear.frame(height: 8)
                }
                .padding(.horizontal, 24)
                .padding(.top, 14)
                .padding(.bottom, 20)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.bg)
    }

    private var header: some View {
        HStack(spacing: 12) {
            Image(systemName: "tv.fill")
                .font(.system(size: 18, weight: .semibold))
                .foregroundStyle(Theme.accent)
            VStack(alignment: .leading, spacing: 1) {
                Text("电视直播")
                    .font(.system(size: 19, weight: .bold))
                    .foregroundStyle(Theme.textPrimary)
                Text("央卫视高清 · \(TvCatalog.channels.count) 个频道 · \(TvCatalog.groupOrder.count) 个分类")
                    .font(.system(size: 12))
                    .foregroundStyle(Theme.textTertiary)
            }
            Spacer(minLength: 12)
            searchBox
        }
        .padding(.horizontal, 24)
        .padding(.vertical, 14)
        .background(Theme.bg.opacity(0.98))
    }

    private var searchBox: some View {
        HStack(spacing: 7) {
            Image(systemName: "magnifyingglass")
                .font(.system(size: 12, weight: .medium))
                .foregroundStyle(Theme.textTertiary)
            TextField("搜索频道，如 CCTV5、湖南卫视", text: $query)
                .textFieldStyle(.plain)
                .font(.system(size: 12.5))
                .foregroundStyle(Theme.textPrimary)
            if !query.isEmpty {
                Button {
                    query = ""
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .font(.system(size: 12))
                        .foregroundStyle(Theme.textTertiary)
                }
                .buttonStyle(.plain)
                .help("清空搜索")
            }
        }
        .padding(.horizontal, 11)
        .frame(width: 250, height: 34)
        .background(Capsule().fill(Theme.surfaceHi))
        .overlay(Capsule().stroke(Theme.stroke, lineWidth: 1))
    }

    @ViewBuilder
    private var grid: some View {
        if items.isEmpty {
            emptyState
        } else {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 176, maximum: 240), spacing: 16, alignment: .top)],
                      alignment: .leading, spacing: 18) {
                ForEach(items) { ch in
                    TvChannelCard(channel: ch,
                                  isCurrent: model.channel?.id == ch.id,
                                  isFav: model.isFav(ch.id),
                                  onTap: { app.playTv(ch) },
                                  onFav: { model.toggleFav(ch.id) })
                }
            }
            .padding(.top, 2)
        }
    }

    @ViewBuilder
    private var emptyState: some View {
        if !query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            EmptyStateView(icon: "magnifyingglass", title: "没有找到相关频道", message: "换个关键词试试，例如 CCTV、卫视")
        } else if cat == TvFilters.fav {
            EmptyStateView(icon: "star", title: "还没有收藏频道", message: "播放频道后点右上角「收藏」，常看的台会出现在这里")
        } else if cat == TvFilters.recent {
            EmptyStateView(icon: "clock", title: "还没有观看记录", message: "看过的频道会按最近观看顺序出现在这里")
        } else {
            EmptyStateView(icon: "tv", title: "暂无频道", message: "稍后再试试")
        }
    }
}

// MARK: - 电视播放器（侧栏版左侧固定播放，右侧换台）

struct TvPlayerView: View {
    @ObservedObject var model: TvModel
    @EnvironmentObject var app: AppState

    var body: some View {
        ZStack {
            Color.black
            if let ch = model.channel {
                VStack(spacing: 0) {
                    topBar(ch)
                    videoSurface(ch)
                    // 客户端内最大化时收起底部备线 / 数据源面板，画面铺满窗口
                    if !app.theater { bottomPanel(ch) }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onExitCommand {
            if app.theater { withAnimation(.easeInOut(duration: 0.16)) { app.theater = false } }
        }
    }

    private func topBar(_ ch: TvChannel) -> some View {
        HStack(spacing: 10) {
            Button {
                model.stop()
            } label: {
                HStack(spacing: 5) {
                    Image(systemName: "chevron.left").font(.system(size: 11, weight: .bold))
                    Text("返回")
                }
            }
            .buttonStyle(GhostButtonStyle(height: 30, horizontal: 12))
            .help("返回频道列表")

            VStack(alignment: .leading, spacing: 1) {
                Text(ch.name)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(1)
                Text("\(ch.group) · 备线 \(model.urlIndex + 1)/\(ch.urls.count)" + (model.playing ? " · 直播中" : ""))
                    .font(.system(size: 11.5))
                    .foregroundStyle(Theme.textTertiary)
                    .lineLimit(1)
            }
            Spacer(minLength: 6)

            if let note = model.switchNote {
                Pill(text: note, color: Theme.accent)
                    .transition(.opacity)
            }
            if model.loading || model.waiting {
                HStack(spacing: 6) {
                    ProgressView().controlSize(.small)
                    Text(model.loading ? "连接中…" : "缓冲中…")
                        .font(.system(size: 11.5))
                        .foregroundStyle(Theme.textTertiary)
                        .lineLimit(1)
                }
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
            Button {
                withAnimation(.easeInOut(duration: 0.16)) { app.theater.toggle() }
            } label: {
                HStack(spacing: 5) {
                    Image(systemName: app.theater ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right")
                    Text(app.theater ? "还原" : "最大化")
                }
            }
            .buttonStyle(GhostButtonStyle(height: 30, horizontal: 12))
            .help(app.theater ? "还原左侧导航、「换台」与底部数据源" : "在客户端窗口内最大化观看，收起左侧导航、「换台」与底部数据源（Esc 退出）")
            iconButton(model.isFav(ch.id) ? "star.fill" : "star",
                       tint: model.isFav(ch.id) ? Theme.accent : Theme.textPrimary,
                       help: model.isFav(ch.id) ? "取消收藏" : "收藏频道") {
                model.toggleFav(ch.id)
            }
            iconButton("backward.end.fill", help: "上一台") { model.prev() }
            iconButton("forward.end.fill", help: "下一台") { model.next() }
        }
        .padding(.horizontal, 14)
        .frame(height: 48)
        .background(Theme.bgSoft)
    }

    private func iconButton(_ symbol: String, tint: Color = Theme.textPrimary, help: String,
                            action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 11.5, weight: .semibold))
                .foregroundStyle(tint)
                .frame(width: 28, height: 28)
                .background(Circle().fill(Theme.surface))
                .overlay(Circle().stroke(Theme.stroke, lineWidth: 1))
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .help(help)
    }

    private func videoSurface(_ ch: TvChannel) -> some View {
        ZStack {
            PlayerSurface(player: model.player, controls: .floating)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            if let err = model.error {
                VStack(spacing: 12) {
                    Image(systemName: "exclamationmark.triangle")
                        .font(.system(size: 26, weight: .light))
                        .foregroundStyle(Theme.accent)
                    Text(err)
                        .font(.system(size: 13))
                        .foregroundStyle(.white.opacity(0.88))
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: 360)
                    HStack(spacing: 10) {
                        Button("重试") { model.retry() }
                            .buttonStyle(PrimaryButtonStyle(height: 34, horizontal: 20))
                        if model.canSwitchLine {
                            Button("换条备线") { model.selectLine((model.urlIndex + 1) % model.urls.count) }
                                .buttonStyle(GhostButtonStyle(height: 34, horizontal: 16))
                        }
                    }
                }
                .padding(.horizontal, 28)
                .padding(.vertical, 22)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.black.opacity(0.72)))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Color.white.opacity(0.1), lineWidth: 1))
            } else if model.loading && !model.playing {
                VStack(spacing: 12) {
                    ProgressView().controlSize(.small).tint(.white)
                    Text("正在连接 \(ch.name)…")
                        .font(.system(size: 13))
                        .foregroundStyle(.white.opacity(0.85))
                    Text("备线 \(model.urlIndex + 1)/\(ch.urls.count)")
                        .font(.system(size: 11.5))
                        .foregroundStyle(.white.opacity(0.55))
                }
                .padding(.horizontal, 28)
                .padding(.vertical, 22)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.black.opacity(0.72)))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Color.white.opacity(0.1), lineWidth: 1))
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func bottomPanel(_ ch: TvChannel) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            if ch.urls.count > 1 {
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(Array(ch.urls.enumerated()), id: \.offset) { i, _ in
                        Chip(text: i == 0 ? "备线 \(i + 1) · 主线路" : "备线 \(i + 1)",
                             selected: i == model.urlIndex) {
                            model.selectLine(i)
                        }
                    }
                }
            }
            HStack(spacing: 8) {
                Image(systemName: "tv")
                    .font(.system(size: 10.5, weight: .semibold))
                    .foregroundStyle(Theme.textTertiary)
                Text(app.theater ? "内置源 · 央卫视高清；按 Esc 或点「还原」恢复侧栏与换台" : "内置源 · 央卫视高清；右侧「换台」可随时切台")
                    .font(.system(size: 11.5))
                    .foregroundStyle(Theme.textTertiary)
                Spacer(minLength: 4)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.bgSoft)
        .overlay(alignment: .top) { Rectangle().fill(Theme.stroke).frame(height: 1) }
    }
}

// MARK: - 右侧「换台」面板（372pt，播放时始终可见）

struct TvSwitchPanel: View {
    @ObservedObject var model: TvModel
    @State private var cat: String = ""
    @State private var query: String = ""

    private var items: [TvChannel] {
        TvFilters.list(cat: cat, query: query, fav: model.favoriteIds, recent: model.recentIds)
    }

    var body: some View {
        VStack(spacing: 0) {
            header
            Rectangle().fill(Theme.stroke).frame(height: 1)
            ScrollViewReader { proxy in
                ScrollView(showsIndicators: false) {
                    VStack(alignment: .leading, spacing: 10) {
                        TvCategoryBar(cat: $cat, favCount: model.favoriteIds.count,
                                      recentCount: model.recentIds.count, small: true)
                        list
                    }
                    .padding(.horizontal, 14)
                    .padding(.top, 10)
                    .padding(.bottom, 16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .onAppear {
                    if let id = model.channel?.id {
                        DispatchQueue.main.async { proxy.scrollTo(id, anchor: .center) }
                    }
                }
            }
            Rectangle().fill(Theme.stroke).frame(height: 1)
            Text("点频道立即换台 · 共 \(TvCatalog.channels.count) 个频道")
                .font(.system(size: 10.5))
                .foregroundStyle(Theme.textTertiary)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 9)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.bgSoft)
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 7) {
                Image(systemName: "tv")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(Theme.accent)
                Text("换台")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(Theme.textPrimary)
                Spacer()
                if let ch = model.channel {
                    Text("正在播放 · \(ch.name)")
                        .font(.system(size: 10.5))
                        .foregroundStyle(Theme.mint)
                        .lineLimit(1)
                }
            }
            HStack(spacing: 7) {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(Theme.textTertiary)
                TextField("搜索频道…", text: $query)
                    .textFieldStyle(.plain)
                    .font(.system(size: 12.5))
                    .foregroundStyle(Theme.textPrimary)
                if !query.isEmpty {
                    Button {
                        query = ""
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .font(.system(size: 12))
                            .foregroundStyle(Theme.textTertiary)
                    }
                    .buttonStyle(.plain)
                    .help("清空搜索")
                }
            }
            .padding(.horizontal, 10)
            .frame(height: 32)
            .background(Capsule().fill(Theme.surfaceHi))
            .overlay(Capsule().stroke(Theme.stroke, lineWidth: 1))
        }
        .padding(.horizontal, 14)
        .padding(.top, 12)
        .padding(.bottom, 10)
    }

    @ViewBuilder
    private var list: some View {
        if items.isEmpty {
            VStack(spacing: 8) {
                Image(systemName: "tv")
                    .font(.system(size: 24, weight: .light))
                    .foregroundStyle(Theme.textTertiary)
                Text(emptyText)
                    .font(.system(size: 12))
                    .foregroundStyle(Theme.textSecondary)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 36)
        } else {
            LazyVStack(spacing: 6) {
                ForEach(items) { ch in
                    row(ch).id(ch.id)
                }
            }
        }
    }

    private var emptyText: String {
        if !query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return "没有找到相关频道" }
        if cat == TvFilters.fav { return "还没有收藏频道" }
        if cat == TvFilters.recent { return "还没有观看记录" }
        return "暂无频道"
    }

    private func row(_ ch: TvChannel) -> some View {
        let current = model.channel?.id == ch.id
        return Button {
            model.play(ch)
        } label: {
            HStack(spacing: 10) {
                TvLogoView(logo: ch.logo, width: 46)
                VStack(alignment: .leading, spacing: 2) {
                    Text(ch.name)
                        .font(.system(size: 13, weight: current ? .bold : .medium))
                        .foregroundStyle(current ? Theme.accent : Theme.textPrimary)
                        .lineLimit(1)
                    Text(current ? "正在播放" : "\(ch.group) · \(ch.urls.count) 路备线")
                        .font(.system(size: 10.5))
                        .foregroundStyle(current ? Theme.mint : Theme.textTertiary)
                        .lineLimit(1)
                }
                Spacer(minLength: 4)
                if current {
                    Image(systemName: "waveform")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Theme.mint)
                } else if model.isFav(ch.id) {
                    Image(systemName: "star.fill")
                        .font(.system(size: 10))
                        .foregroundStyle(Theme.accent)
                }
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 7)
            .background(
                RoundedRectangle(cornerRadius: 10, style: .continuous)
                    .fill(current ? Theme.surfaceHi : Theme.surface)
                    .opacity(current ? 1 : 0.72)
            )
            .overlay(
                RoundedRectangle(cornerRadius: 10, style: .continuous)
                    .stroke(current ? Theme.accent.opacity(0.75) : Theme.stroke, lineWidth: 1)
            )
            .contentShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}
