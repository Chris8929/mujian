import SwiftUI

// MARK: - 侧栏版：右侧「边看边找」面板（播放时始终可见）

@MainActor
final class SidebarSearchModel: ObservableObject {
    @Published var field: String = ""
    @Published var keyword: String = ""
    @Published var results: [Vod] = []
    @Published var loading = false
    @Published var loadingMore = false
    @Published var error: String? = nil
    @Published var hasNext = false

    private var pageNo = 0
    private var task: Task<Void, Never>?

    func submit(_ raw: String) {
        let kw = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !kw.isEmpty else { clear(); return }
        field = kw
        keyword = kw
        task?.cancel()
        task = Task { await fetch(reset: true) }
    }

    func clear() {
        task?.cancel()
        field = ""
        keyword = ""
        results = []
        error = nil
        loading = false
        loadingMore = false
        hasNext = false
    }

    func loadMore() {
        guard hasNext, !loading, !loadingMore else { return }
        task = Task { await fetch(reset: false) }
    }

    private func fetch(reset: Bool) async {
        if reset {
            loading = true
            error = nil
            results = []
            pageNo = 1
        } else {
            loadingMore = true
        }
        do {
            let p = try await Api.shared.search(keyword: keyword, pageNo: pageNo)
            if Task.isCancelled { return }
            let new = p.items ?? []
            if reset {
                results = new
            } else {
                let existing = Set(results.map { $0.vodId })
                results.append(contentsOf: new.filter { !existing.contains($0.vodId) })
            }
            hasNext = p.hasNext ?? false
            pageNo += 1
            error = nil
        } catch {
            if !Task.isCancelled { self.error = error.localizedDescription }
        }
        loading = false
        loadingMore = false
    }
}

struct BrowseSidebarView: View {
    @EnvironmentObject var app: AppState
    @StateObject private var search = SidebarSearchModel()
    @State private var channelId: Int? = nil
    @State private var selected: Vod? = nil

    var body: some View {
        VStack(spacing: 0) {
            if let v = selected {
                SidebarDetailView(vod: v) { selected = nil }
                    .id(v.vodId)
            } else {
                header
                Rectangle().fill(Theme.stroke).frame(height: 1)
                content
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.bgSoft)
        .onAppear {
            // 调试/截图钩子：直接打开某部影片的侧栏详情
            if selected == nil, let s = ProcessInfo.processInfo.environment["MUJIAN_SIDEBAR_VOD"], let id = Int(s) {
                selected = Vod(vodId: id, vodName: "加载中…", coverImg: nil)
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 7) {
                Image(systemName: "rectangle.stack.badge.play")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(Theme.accent)
                Text("边看边找")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(Theme.textPrimary)
                Spacer()
                Text("点影片看详情，播放即换片")
                    .font(.system(size: 10.5))
                    .foregroundStyle(Theme.textTertiary)
            }
            HStack(spacing: 7) {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(Theme.textTertiary)
                TextField("搜影片、演员…", text: $search.field)
                    .textFieldStyle(.plain)
                    .font(.system(size: 12.5))
                    .foregroundStyle(Theme.textPrimary)
                    .onSubmit { search.submit(search.field) }
                    .onChange(of: search.field) { v in
                        if v.isEmpty && !search.keyword.isEmpty { search.clear() }
                    }
                if !search.field.isEmpty {
                    Button {
                        search.clear()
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
    private var content: some View {
        if !search.keyword.isEmpty {
            searchContent
        } else {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    sideChip("推荐", selected: channelId == nil) {
                        channelId = nil
                        search.clear()
                    }
                    ForEach(app.channels) { ch in
                        sideChip(ch.channelName, selected: channelId == ch.channelId) {
                            channelId = ch.channelId
                            search.clear()
                        }
                    }
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 9)
            }
            Rectangle().fill(Theme.stroke).frame(height: 1)
            if let cid = channelId {
                SidebarChannelGrid(model: app.channelModel(for: cid))
                    .id(cid)
            } else {
                hotContent
            }
        }
    }

    private func sideChip(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 12, weight: selected ? .semibold : .regular))
                .foregroundStyle(selected ? Color(hex: 0x1A1205) : Theme.textSecondary)
                .lineLimit(1)
                .padding(.horizontal, 11)
                .padding(.vertical, 5)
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

    // MARK: 推荐（热门）

    private var hotContent: some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 12) {
                Text("热门推荐")
                    .font(.system(size: 12.5, weight: .semibold))
                    .foregroundStyle(Theme.textSecondary)
                if app.hotVods.isEmpty {
                    if app.homeLoading {
                        HStack(spacing: 8) {
                            ProgressView().controlSize(.small)
                            Text("正在加载推荐…").font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
                        }
                        .padding(.vertical, 30)
                    } else {
                        Text("暂无推荐内容，试试搜索或切换到其他分类")
                            .font(.system(size: 12))
                            .foregroundStyle(Theme.textSecondary)
                            .padding(.vertical, 24)
                    }
                } else {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 98, maximum: 122), spacing: 12, alignment: .top)],
                              alignment: .leading, spacing: 16) {
                        ForEach(app.hotVods) { v in
                            VodCard(vod: v, width: 104, showMeta: false) { selected = v }
                        }
                    }
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 12)
            .padding(.bottom, 20)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    // MARK: 搜索结果

    private var searchContent: some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 6) {
                    Text("“\(search.keyword)”的结果")
                        .font(.system(size: 12.5, weight: .semibold))
                        .foregroundStyle(Theme.textSecondary)
                        .lineLimit(1)
                    Spacer()
                    if !search.results.isEmpty {
                        Text("\(search.results.count) 部")
                            .font(.system(size: 11))
                            .foregroundStyle(Theme.textTertiary)
                    }
                }
                if search.loading && search.results.isEmpty {
                    HStack(spacing: 8) {
                        ProgressView().controlSize(.small)
                        Text("正在搜索…").font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
                    }
                    .padding(.vertical, 30)
                } else if let err = search.error, search.results.isEmpty {
                    RetryView(message: err) { search.submit(search.keyword) }
                } else if search.results.isEmpty {
                    Text("没有找到相关影片，换个关键词试试")
                        .font(.system(size: 12))
                        .foregroundStyle(Theme.textSecondary)
                        .padding(.vertical, 24)
                } else {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 98, maximum: 122), spacing: 12, alignment: .top)],
                              alignment: .leading, spacing: 16) {
                        ForEach(search.results) { v in
                            VodCard(vod: v, width: 104, showMeta: false) { selected = v }
                        }
                    }
                    if search.hasNext {
                        HStack {
                            Spacer()
                            if search.loadingMore {
                                ProgressView().controlSize(.small)
                            } else {
                                Button("加载更多") { search.loadMore() }
                                    .buttonStyle(GhostButtonStyle(height: 28, horizontal: 14))
                            }
                            Spacer()
                        }
                        .padding(.top, 4)
                    } else {
                        Text("已经到底啦")
                            .font(.system(size: 11.5))
                            .foregroundStyle(Theme.textTertiary)
                            .frame(maxWidth: .infinity)
                            .padding(.top, 4)
                    }
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 12)
            .padding(.bottom, 20)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

// MARK: - 侧栏版：频道分类列表（复用 ChannelModel，无限滚动）

private let sidebarSorts: [(Int, String)] = [(1, "最新"), (2, "人气"), (3, "评分"), (4, "热搜")]

struct SidebarChannelGrid: View {
    @ObservedObject var model: ChannelModel
    @EnvironmentObject var app: AppState
    @State private var selected: Vod? = nil

    var body: some View {
        if let v = selected {
            SidebarDetailView(vod: v) { selected = nil }
                .id(v.vodId)
        } else {
            ScrollView(showsIndicators: false) {
                VStack(alignment: .leading, spacing: 10) {
                    if !model.childs.isEmpty {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 6) {
                                miniChip("全部", selected: model.selectedChild == nil) { model.selectChild(nil) }
                                ForEach(model.childs) { c in
                                    miniChip(c.channelName, selected: model.selectedChild == c.channelId) {
                                        model.selectChild(c.channelId)
                                    }
                                }
                            }
                        }
                    }
                    HStack(spacing: 6) {
                        ForEach(sidebarSorts, id: \.0) { s in
                            miniChip(s.1, selected: model.sortType == s.0) { model.selectSort(s.0) }
                        }
                    }
                    grid
                }
                .padding(.horizontal, 14)
                .padding(.top, 10)
                .padding(.bottom, 20)
            }
            .task { await model.ensureLoaded() }
        }
    }

    private func miniChip(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 11.5, weight: selected ? .semibold : .regular))
                .foregroundStyle(selected ? Color(hex: 0x1A1205) : Theme.textSecondary)
                .lineLimit(1)
                .padding(.horizontal, 9)
                .padding(.vertical, 4)
                .background(
                    Group {
                        if selected { Capsule().fill(Theme.accentGradient) }
                        else { Capsule().fill(Theme.surface) }
                    }
                )
                .overlay(Capsule().stroke(selected ? Color.clear : Theme.stroke, lineWidth: 1))
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder
    private var grid: some View {
        if model.loading && model.items.isEmpty {
            HStack(spacing: 8) {
                ProgressView().controlSize(.small)
                Text("正在加载…").font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
            }
            .padding(.vertical, 30)
        } else if let err = model.error, model.items.isEmpty {
            RetryView(message: err) { model.reload() }
        } else if model.items.isEmpty {
            Text("这个分类暂时没有内容")
                .font(.system(size: 12))
                .foregroundStyle(Theme.textSecondary)
                .padding(.vertical, 24)
        } else {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 98, maximum: 122), spacing: 12, alignment: .top)],
                      alignment: .leading, spacing: 16) {
                ForEach(model.items) { v in
                    VodCard(vod: v, width: 104, showMeta: false) { selected = v }
                        .onAppear { model.loadMoreIfNeeded(current: v) }
                }
            }
            .padding(.top, 2)
            HStack {
                Spacer()
                if model.loadingMore {
                    ProgressView().controlSize(.small)
                } else if model.error != nil {
                    Button("加载失败，点击重试") { model.reload() }
                        .buttonStyle(.plain)
                        .font(.system(size: 11.5))
                        .foregroundStyle(Theme.accent)
                } else if !model.hasNext {
                    Text("已经到底啦").font(.system(size: 11.5)).foregroundStyle(Theme.textTertiary)
                }
                Spacer()
            }
            .padding(.vertical, 16)
        }
    }
}

// MARK: - 侧栏版：影片详情（紧凑单栏，不遮挡左侧播放）

struct SidebarDetailView: View {
    let vod: Vod
    let onBack: () -> Void
    @EnvironmentObject var app: AppState

    @State private var detail: VodDetail? = nil
    @State private var loading = true
    @State private var error: String? = nil
    @State private var lineIndex = 0
    @State private var epIndex = 0
    @State private var didLoad = false

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Button { onBack() } label: {
                    HStack(spacing: 4) {
                        Image(systemName: "chevron.left").font(.system(size: 10, weight: .bold))
                        Text("返回列表")
                    }
                }
                .buttonStyle(GhostButtonStyle(height: 28, horizontal: 11))
                Spacer()
                Text("换片")
                    .font(.system(size: 11.5))
                    .foregroundStyle(Theme.textTertiary)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 10)
            Rectangle().fill(Theme.stroke).frame(height: 1)

            if let d = detail {
                content(d)
            } else if loading {
                VStack(spacing: 10) {
                    ProgressView().controlSize(.small)
                    Text("正在加载影片信息…").font(.system(size: 12)).foregroundStyle(Theme.textSecondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                VStack(spacing: 8) {
                    RetryView(message: error ?? "加载失败") {
                        Task { await load() }
                    }
                    Button("返回列表") { onBack() }
                        .buttonStyle(GhostButtonStyle())
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .task {
            guard !didLoad else { return }
            didLoad = true
            await load()
        }
    }

    private func load() async {
        loading = true
        error = nil
        do {
            let d = try await Api.shared.vodDetail(vodId: vod.vodId)
            detail = d
            lineIndex = 0
            epIndex = 0
            loading = false
        } catch {
            self.error = error.localizedDescription
            loading = false
        }
    }

    private func content(_ d: VodDetail) -> some View {
        let lines = d.playerList ?? []
        let line: PlayerLine? = lines.indices.contains(lineIndex) ? lines[lineIndex] : nil
        let eps = line?.epList ?? []

        return ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(alignment: .top, spacing: 12) {
                    PosterImage(url: (d.coverImg.flatMap { URL(string: $0) }) ?? vod.coverURL, radius: 8)
                        .frame(width: 92)
                        .shadow(color: .black.opacity(0.45), radius: 8, y: 4)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(d.vodName)
                            .font(.system(size: 17, weight: .bold))
                            .foregroundStyle(Theme.textPrimary)
                            .lineLimit(2)
                        HStack(spacing: 6) {
                            if let s = d.score, let v = Double(s), v > 0 {
                                Text(String(format: "%.1f", v))
                                    .font(.system(size: 16, weight: .heavy, design: .rounded))
                                    .foregroundStyle(Theme.accent)
                            }
                            if let y = d.year, !y.isEmpty, y != "0" { Pill(text: y, color: Theme.mint) }
                            if let a = d.areaName, !a.isEmpty { Pill(text: a, color: Theme.violet) }
                        }
                        if let r = d.updateRemark, !r.isEmpty {
                            Text(r).font(.system(size: 11.5)).foregroundStyle(Theme.textSecondary).lineLimit(1)
                        }
                        Button {
                            app.toggleFavorite(vodModel(d))
                        } label: {
                            HStack(spacing: 5) {
                                Image(systemName: app.isFavorite(vod.vodId) ? "heart.fill" : "heart")
                                    .font(.system(size: 11))
                                    .foregroundStyle(app.isFavorite(vod.vodId) ? Theme.rose : Theme.textPrimary)
                                Text(app.isFavorite(vod.vodId) ? "已收藏" : "收藏")
                            }
                        }
                        .buttonStyle(GhostButtonStyle(height: 27, horizontal: 10))
                    }
                    Spacer(minLength: 0)
                }

                let intro = d.cleanIntro
                if !intro.isEmpty {
                    Text(intro)
                        .font(.system(size: 12))
                        .foregroundStyle(Theme.textSecondary)
                        .lineSpacing(3)
                        .lineLimit(4)
                }

                Rectangle().fill(Theme.stroke).frame(height: 1)

                if lines.isEmpty {
                    Text("暂时没有可用播放源，请稍后再试")
                        .font(.system(size: 12))
                        .foregroundStyle(Theme.textSecondary)
                } else if line != nil {
                    if lines.count > 1 {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("线路")
                                .font(.system(size: 11.5, weight: .semibold))
                                .foregroundStyle(Theme.textTertiary)
                            FlowLayout(spacing: 6, lineSpacing: 6) {
                                ForEach(Array(lines.enumerated()), id: \.offset) { i, l in
                                    Chip(text: lineTitle(l), selected: i == lineIndex) {
                                        lineIndex = i
                                        epIndex = 0
                                    }
                                }
                            }
                        }
                    }
                    VStack(alignment: .leading, spacing: 8) {
                        Text(eps.count > 1 ? "选集 · 共 \(eps.count) 集" : "播放")
                            .font(.system(size: 11.5, weight: .semibold))
                            .foregroundStyle(Theme.textTertiary)
                        if eps.count <= 1 {
                            Button {
                                play(d, lines: lines, ep: 0)
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: "play.fill").font(.system(size: 11, weight: .bold))
                                    Text("立即播放").font(.system(size: 13, weight: .semibold))
                                }
                            }
                            .buttonStyle(PrimaryButtonStyle(height: 36, horizontal: 18))
                        } else {
                            FlowLayout(spacing: 6, lineSpacing: 6) {
                                ForEach(Array(eps.enumerated()), id: \.offset) { i, ep in
                                    Button {
                                        epIndex = i
                                        play(d, lines: lines, ep: i)
                                    } label: {
                                        Text(epLabel(ep, index: i))
                                            .font(.system(size: 11.5, weight: i == epIndex ? .semibold : .regular))
                                            .foregroundStyle(i == epIndex ? Color(hex: 0x1A1205) : Theme.textPrimary)
                                            .lineLimit(1)
                                            .padding(.horizontal, 9)
                                            .frame(minWidth: 46, minHeight: 27)
                                            .background(
                                                RoundedRectangle(cornerRadius: 7, style: .continuous)
                                                    .fill(i == epIndex ? AnyShapeStyle(Theme.accentGradient) : AnyShapeStyle(Theme.surface))
                                            )
                                            .overlay(RoundedRectangle(cornerRadius: 7, style: .continuous)
                                                .stroke(i == epIndex ? Color.clear : Theme.stroke, lineWidth: 1))
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                            Button {
                                play(d, lines: lines, ep: epIndex)
                            } label: {
                                HStack(spacing: 6) {
                                    Image(systemName: "play.fill").font(.system(size: 11, weight: .bold))
                                    Text("播放 \(eps.indices.contains(epIndex) ? epLabel(eps[epIndex], index: epIndex) : "正片")")
                                        .font(.system(size: 13, weight: .semibold))
                                        .lineLimit(1)
                                }
                            }
                            .buttonStyle(PrimaryButtonStyle(height: 36, horizontal: 16))
                            Text("点击选集或播放按钮，左侧画面立即切换；本片继续在左侧播放。")
                                .font(.system(size: 11))
                                .foregroundStyle(Theme.textTertiary)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
                Color.clear.frame(height: 6)
            }
            .padding(14)
        }
    }

    private func vodModel(_ d: VodDetail) -> Vod {
        Vod(vodId: d.vodId, vodName: d.vodName, coverImg: d.coverImg)
    }

    private func play(_ d: VodDetail, lines: [PlayerLine], ep: Int) {
        guard lines.indices.contains(lineIndex) else { return }
        let eps = lines[lineIndex].epList ?? []
        let safeEp = eps.isEmpty ? 0 : min(max(ep, 0), eps.count - 1)
        app.startPlay(vod: vodModel(d), lines: lines, lineIndex: lineIndex, epIndex: safeEp)
        onBack()
    }

    private func lineTitle(_ l: PlayerLine) -> String {
        let n = l.totalEpCount ?? (l.epList?.count ?? 0)
        return n > 1 ? "\(l.playerName) · \(n)集" : l.playerName
    }

    private func epLabel(_ ep: Episode, index: Int) -> String {
        let name = ep.epName ?? ""
        return name.isEmpty ? "第\(index + 1)集" : name
    }
}
